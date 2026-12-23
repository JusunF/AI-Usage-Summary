import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import {
  parseAnthropicUsageBuckets,
  parseOpenAiUsageBuckets,
  type SyncedUsageRecord,
  type SyncPullProviderResult,
  type SyncPullResponse,
  type SyncStatusResponse,
} from './src/utils/syncParsers.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Read public Firebase projectId for ID token audience/issuer verification
function readFirebaseProjectId(): string {
  try {
    const raw = fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    return parsed.projectId ?? '';
  } catch {
    return process.env.FIREBASE_PROJECT_ID ?? '';
  }
}

const FIREBASE_PROJECT_ID = readFirebaseProjectId();
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const resp = await fetch(GOOGLE_CERTS_URL, { signal: AbortSignal.timeout(8000) });
  if (!resp.ok) {
    throw new Error('Unable to fetch token verification certificates.');
  }
  const cacheControl = resp.headers.get('cache-control') ?? '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedCerts = (await resp.json()) as Record<string, string>;
  certsExpiresAt = now + Math.max(60, maxAgeSec) * 1000;
  return cachedCerts;
}

function base64UrlDecode(segment: string): Buffer {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

async function verifyFirebaseBearerToken(req: Request): Promise<string | null> {
  if (!FIREBASE_PROJECT_ID) return null;
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const header = JSON.parse(base64UrlDecode(parts[0]).toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(base64UrlDecode(parts[1]).toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
    };

    if (header.alg !== 'RS256' || typeof header.kid !== 'string') return null;
    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.aud !== FIREBASE_PROJECT_ID) return null;
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
    if (typeof payload.sub !== 'string' || payload.sub.length === 0 || payload.sub.length > 128) {
      return null;
    }
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
    if (typeof payload.iat !== 'number' || payload.iat > nowSec + 60) return null;

    const certs = await getGooglePublicCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    const sigOk = verifier.verify(cert, base64UrlDecode(parts[2]));
    return sigOk ? payload.sub : null;
  } catch {
    return null;
  }
}

function normalizeApiKey(raw: string | undefined): string {
  let cleaned = (raw ?? '').trim();
  // Strip accidental surrounding quotes from env/secret UIs
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  // Strip accidental "Bearer " prefix
  if (/^bearer\s+/i.test(cleaned)) {
    cleaned = cleaned.replace(/^bearer\s+/i, '').trim();
  }
  return cleaned;
}

function classifyOpenAiKey(key: string): {
  valid: boolean;
  issue?: 'swapped' | 'wrong_prefix_regular' | 'invalid_format';
} {
  if (!key) return { valid: false };
  if (key.startsWith('sk-admin-')) return { valid: true };
  if (key.startsWith('sk-ant-')) return { valid: false, issue: 'swapped' };
  if (key.startsWith('sk-')) return { valid: false, issue: 'wrong_prefix_regular' };
  return { valid: false, issue: 'invalid_format' };
}

function classifyAnthropicKey(key: string): {
  valid: boolean;
  issue?: 'swapped' | 'wrong_prefix_regular' | 'invalid_format';
} {
  if (!key) return { valid: false };
  if (key.startsWith('sk-ant-admin')) return { valid: true };
  if (key.startsWith('sk-admin-') || key.startsWith('sk-proj-')) {
    return { valid: false, issue: 'swapped' };
  }
  if (key.startsWith('sk-ant-')) return { valid: false, issue: 'wrong_prefix_regular' };
  return { valid: false, issue: 'invalid_format' };
}

function readKeyStatus(): SyncStatusResponse {
  const oaKey = normalizeApiKey(process.env.OPENAI_ADMIN_KEY);
  const anKey = normalizeApiKey(process.env.ANTHROPIC_ADMIN_KEY);
  const oaCheck = classifyOpenAiKey(oaKey);
  const anCheck = classifyAnthropicKey(anKey);
  return {
    openai: Boolean(oaKey),
    anthropic: Boolean(anKey),
    gemini: false,
    openaiKeyFormatValid: oaCheck.valid,
    anthropicKeyFormatValid: anCheck.valid,
    ...(oaCheck.issue ? { openaiKeyIssue: oaCheck.issue } : {}),
    ...(anCheck.issue ? { anthropicKeyIssue: anCheck.issue } : {}),
  };
}

async function fetchOpenAiSyncRecords(days: number): Promise<SyncedUsageRecord[]> {
  const apiKey = normalizeApiKey(process.env.OPENAI_ADMIN_KEY);
  if (!apiKey) {
    throw new Error('OPENAI_ADMIN_KEY is not configured on the server.');
  }
  if (!apiKey.startsWith('sk-admin-')) {
    throw new Error(
      'OPENAI_ADMIN_KEY does not start with "sk-admin-". Replace it in Secrets with an OpenAI Organization Admin key from platform.openai.com/settings/organization/admin-keys.',
    );
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const startSec = nowSec - days * 86400;

  const fetchPaged = async (pathname: string, extraParams: string[]): Promise<any[]> => {
    const allBuckets: any[] = [];
    let page: string | undefined;
    for (let i = 0; i < 10; i += 1) {
      const url = new URL(pathname, 'https://api.openai.com');
      url.searchParams.set('start_time', String(startSec));
      url.searchParams.set('end_time', String(nowSec));
      url.searchParams.set('bucket_width', '1d');
      url.searchParams.set('limit', '31');
      for (const param of extraParams) {
        const [k, v] = param.split('=');
        url.searchParams.append(k, v);
      }
      if (page) url.searchParams.set('page', page);

      const resp = await fetch(url.toString(), {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(12000),
      });

      if (resp.status === 401 || resp.status === 403) {
        let detail = '';
        try {
          const errBody = (await resp.json()) as { error?: { message?: string } };
          if (typeof errBody.error?.message === 'string') {
            detail = ` (${errBody.error.message.slice(0, 140)})`;
          }
        } catch {
          // ignore body parse failure
        }
        throw new Error(
          `OpenAI rejected the Admin API key — confirm it is an active Organization Admin key (sk-admin-...)${detail}.`,
        );
      }
      if (resp.status === 429) {
        throw new Error('OpenAI rate limit reached. Try syncing again shortly.');
      }
      if (!resp.ok) {
        throw new Error(`OpenAI usage request failed (HTTP ${resp.status}).`);
      }

      const json = (await resp.json()) as { data?: any[]; has_more?: boolean; next_page?: string };
      if (Array.isArray(json.data)) {
        allBuckets.push(...json.data);
      }
      if (!json.has_more || !json.next_page) break;
      page = json.next_page;
    }
    return allBuckets;
  };

  const [usageBuckets, costBuckets] = await Promise.all([
    fetchPaged('/v1/organization/usage/completions', ['group_by=model']),
    fetchPaged('/v1/organization/costs', []).catch(() => [] as any[]),
  ]);

  return parseOpenAiUsageBuckets(usageBuckets, costBuckets);
}

async function fetchAnthropicSyncRecords(days: number): Promise<SyncedUsageRecord[]> {
  const apiKey = normalizeApiKey(process.env.ANTHROPIC_ADMIN_KEY);
  if (!apiKey) {
    throw new Error('ANTHROPIC_ADMIN_KEY is not configured on the server.');
  }
  if (!apiKey.startsWith('sk-ant-admin')) {
    throw new Error(
      'ANTHROPIC_ADMIN_KEY does not start with "sk-ant-admin". Replace it in Secrets with an Anthropic Admin key from platform.claude.com/settings/admin-keys (not a regular sk-ant-api key).',
    );
  }

  const endDate = new Date();
  const startDate = new Date(endDate.getTime() - days * 86400 * 1000);
  const startingAt = startDate.toISOString();
  const endingAt = endDate.toISOString();

  const fetchPaged = async (pathname: string, extraParams: string[]): Promise<any[]> => {
    const allBuckets: any[] = [];
    let page: string | undefined;
    for (let i = 0; i < 10; i += 1) {
      const url = new URL(pathname, 'https://api.anthropic.com');
      url.searchParams.set('starting_at', startingAt);
      url.searchParams.set('ending_at', endingAt);
      url.searchParams.set('bucket_width', '1d');
      for (const param of extraParams) {
        const [k, v] = param.split('=');
        url.searchParams.append(k, v);
      }
      if (page) url.searchParams.set('page', page);

      const resp = await fetch(url.toString(), {
        headers: {
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        signal: AbortSignal.timeout(12000),
      });

      if (resp.status === 401 || resp.status === 403) {
        let detail = '';
        try {
          const errBody = (await resp.json()) as { error?: { message?: string } };
          if (typeof errBody.error?.message === 'string') {
            detail = ` (${errBody.error.message.slice(0, 140)})`;
          }
        } catch {
          // ignore body parse failure
        }
        throw new Error(
          `Anthropic rejected the Admin API key — confirm it is an active Admin key (sk-ant-admin...)${detail}.`,
        );
      }
      if (resp.status === 429) {
        throw new Error('Anthropic rate limit reached. Try syncing again shortly.');
      }
      if (!resp.ok) {
        let detail = '';
        try {
          const errBody = (await resp.json()) as { error?: { message?: string } };
          if (typeof errBody.error?.message === 'string') {
            detail = `: ${errBody.error.message.slice(0, 140)}`;
          }
        } catch {
          // ignore
        }
        throw new Error(`Anthropic usage request failed (HTTP ${resp.status})${detail}`);
      }

      const json = (await resp.json()) as { data?: any[]; has_more?: boolean; next_page?: string };
      if (Array.isArray(json.data)) {
        allBuckets.push(...json.data);
      }
      if (!json.has_more || !json.next_page) break;
      page = json.next_page;
    }
    return allBuckets;
  };

  const [usageBuckets, costBuckets] = await Promise.all([
    fetchPaged('/v1/organizations/usage_report/messages', ['group_by[]=model']),
    fetchPaged('/v1/organizations/cost_report', []).catch(() => [] as any[]),
  ]);

  return parseAnthropicUsageBuckets(usageBuckets, costBuckets);
}

const app = express();
app.use(express.json({ limit: '64kb' }));

app.get('/api/sync/status', (_req: Request, res: Response) => {
  const status: SyncStatusResponse = readKeyStatus();
  res.json(status);
});

app.post('/api/sync/pull', async (req: Request, res: Response) => {
  const uid = await verifyFirebaseBearerToken(req);
  if (!uid) {
    res.status(401).json({ error: 'Please sign in with Google before syncing API usage.' });
    return;
  }

  const body = (req.body ?? {}) as { days?: unknown; providers?: unknown };
  const rawDays = Number(body.days ?? 30);
  const days = Number.isFinite(rawDays) ? Math.max(1, Math.min(90, Math.round(rawDays))) : 30;

  const allowedProviders = new Set(['openai', 'anthropic']);
  const requestedProviders = Array.isArray(body.providers)
    ? (body.providers.filter((p): p is 'openai' | 'anthropic' =>
        typeof p === 'string' && allowedProviders.has(p),
      ))
    : (['openai', 'anthropic'] as Array<'openai' | 'anthropic'>);

  const uniqueProviders = Array.from(new Set(requestedProviders));
  const configuredProviders = uniqueProviders.filter((p) =>
    p === 'openai'
      ? Boolean(normalizeApiKey(process.env.OPENAI_ADMIN_KEY))
      : Boolean(normalizeApiKey(process.env.ANTHROPIC_ADMIN_KEY)),
  );

  if (configuredProviders.length === 0) {
    res.status(400).json({
      error:
        'No admin API keys are configured on the server yet. Add OPENAI_ADMIN_KEY or ANTHROPIC_ADMIN_KEY in Secrets.',
    });
    return;
  }

  const records: SyncedUsageRecord[] = [];
  const results: SyncPullProviderResult[] = [];

  await Promise.all(
    configuredProviders.map(async (provider) => {
      try {
        const fetched =
          provider === 'openai'
            ? await fetchOpenAiSyncRecords(days)
            : await fetchAnthropicSyncRecords(days);
        records.push(...fetched);
        results.push({ provider, ok: true, recordsCount: fetched.length });
      } catch (err) {
        results.push({
          provider,
          ok: false,
          recordsCount: 0,
          error: err instanceof Error ? err.message : `Failed to sync ${provider}.`,
        });
      }
    }),
  );

  const payload: SyncPullResponse = {
    syncedAt: new Date().toISOString(),
    days,
    records,
    results,
  };
  res.json(payload);
});

async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TokenLedger server listening on http://localhost:${PORT}`);
  });
}

void startServer();
