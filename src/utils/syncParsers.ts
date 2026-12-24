import type { ProviderId, UsageEntryDraft } from '../types/usage';
import { estimateUsageCostUsd } from './pricing.ts';

export interface SyncedUsageRecord {
  id: string;
  draft: UsageEntryDraft;
}

export type SyncKeyIssue = 'swapped' | 'wrong_prefix_regular' | 'invalid_format';

export interface SyncStatusResponse {
  openai: boolean;
  anthropic: boolean;
  gemini: boolean;
  openaiKeyFormatValid?: boolean;
  anthropicKeyFormatValid?: boolean;
  openaiKeyIssue?: SyncKeyIssue;
  anthropicKeyIssue?: SyncKeyIssue;
}

export interface SyncPullProviderResult {
  provider: 'openai' | 'anthropic';
  ok: boolean;
  recordsCount: number;
  error?: string;
}

export interface SyncPullResponse {
  syncedAt: string;
  days: number;
  records: SyncedUsageRecord[];
  results: SyncPullProviderResult[];
}

export function makeSyncDocumentId(providerId: ProviderId, date: string, model: string): string {
  const safeModel = model
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'unknown';
  return `sync_${providerId}_${date}_${safeModel}`;
}

function unixToIsoDate(unixSec: number): string {
  return new Date(unixSec * 1000).toISOString().slice(0, 10);
}

function isoToIsoDate(isoString: string): string {
  return isoString.slice(0, 10);
}

/**
 * Parses OpenAI Organization Usage & Cost API buckets into deduplicated
 * daily-per-model usage records. Cost buckets are allocated proportionally
 * to estimated model cost within each day (or directly when only 1 model ran).
 */
export function parseOpenAiUsageBuckets(
  usageBuckets: Array<{
    start_time?: number;
    results?: Array<{
      model?: string | null;
      input_tokens?: number;
      input_cached_tokens?: number;
      output_tokens?: number;
      num_model_requests?: number;
    }>;
  }>,
  costBuckets: Array<{
    start_time?: number;
    results?: Array<{
      amount?: { value?: number; currency?: string };
    }>;
  }>,
): SyncedUsageRecord[] {
  const dailyCostUsd = new Map<string, number>();
  for (const bucket of costBuckets) {
    if (typeof bucket.start_time !== 'number') continue;
    const date = unixToIsoDate(bucket.start_time);
    let sum = dailyCostUsd.get(date) ?? 0;
    for (const r of bucket.results ?? []) {
      const val = Number(r.amount?.value ?? 0);
      if (Number.isFinite(val) && val > 0) sum += val;
    }
    dailyCostUsd.set(date, sum);
  }

  const grouped = new Map<
    string,
    { date: string; model: string; inputTokens: number; outputTokens: number; requests: number }
  >();

  for (const bucket of usageBuckets) {
    if (typeof bucket.start_time !== 'number') continue;
    const date = unixToIsoDate(bucket.start_time);
    for (const r of bucket.results ?? []) {
      const model = (r.model || 'openai-model').trim().slice(0, 80);
      const inputTokens = Math.max(0, Math.round(Number(r.input_tokens ?? 0)));
      const outputTokens = Math.max(0, Math.round(Number(r.output_tokens ?? 0)));
      const requests = Math.max(0, Math.round(Number(r.num_model_requests ?? 0)));
      if (inputTokens === 0 && outputTokens === 0 && requests === 0) continue;

      const key = `${date}::${model}`;
      const existing = grouped.get(key) ?? {
        date,
        model,
        inputTokens: 0,
        outputTokens: 0,
        requests: 0,
      };
      existing.inputTokens += inputTokens;
      existing.outputTokens += outputTokens;
      existing.requests += requests;
      grouped.set(key, existing);
    }
  }

  const byDate = new Map<string, Array<{ date: string; model: string; inputTokens: number; outputTokens: number; requests: number }>>();
  for (const row of grouped.values()) {
    const list = byDate.get(row.date) ?? [];
    list.push(row);
    byDate.set(row.date, list);
  }

  const out: SyncedUsageRecord[] = [];
  for (const [date, rows] of byDate.entries()) {
    const billedTotal = dailyCostUsd.get(date);
    const estimates = rows.map((row) =>
      estimateUsageCostUsd('chatgpt', row.model, row.inputTokens, row.outputTokens),
    );
    const estSum = estimates.reduce((a, b) => a + b, 0);

    rows.forEach((row, idx) => {
      let costUsd = estimates[idx];
      let costOverridden = false;
      if (billedTotal !== undefined && billedTotal > 0) {
        costOverridden = true;
        if (estSum > 0) {
          costUsd = (billedTotal * estimates[idx]) / estSum;
        } else {
          costUsd = billedTotal / rows.length;
        }
      }
      costUsd = Math.round(costUsd * 10000) / 10000;

      out.push({
        id: makeSyncDocumentId('chatgpt', date, row.model),
        draft: {
          providerId: 'chatgpt',
          model: row.model,
          date,
          project: 'OpenAI API Sync',
          inputTokens: row.inputTokens,
          outputTokens: row.outputTokens,
          requests: Math.max(1, row.requests),
          costUsd,
          costOverridden,
          source: 'api_sync',
          notes: 'Synced automatically from OpenAI Usage API',
        },
      });
    });
  }

  return out.sort((a, b) => b.draft.date.localeCompare(a.draft.date));
}

/**
 * Parses Anthropic Admin Usage & Cost Report API buckets into deduplicated
 * daily-per-model usage records. Anthropic cost amounts are in decimal USD cents
 * (string) or USD dollars depending on API version.
 */
export function parseAnthropicUsageBuckets(
  usageBuckets: Array<{
    starting_at?: string;
    results?: Array<{
      model?: string | null;
      uncached_input_tokens?: number;
      cache_read_input_tokens?: number;
      cache_creation?: { ephemeral_5m_input_tokens?: number; ephemeral_1h_input_tokens?: number };
      output_tokens?: number;
    }>;
  }>,
  costBuckets: Array<{
    starting_at?: string;
    results?: Array<{
      amount?: string | number;
      currency?: string;
    }>;
  }>,
): SyncedUsageRecord[] {
  // Anthropic cost_report returns `amount` as a decimal string in cents (e.g., "123.45" cents = $1.2345).
  const dailyCostUsd = new Map<string, number>();
  for (const bucket of costBuckets) {
    if (!bucket.starting_at) continue;
    const date = isoToIsoDate(bucket.starting_at);
    let sum = dailyCostUsd.get(date) ?? 0;
    for (const r of bucket.results ?? []) {
      const rawCents = Number(r.amount ?? 0);
      if (Number.isFinite(rawCents) && rawCents > 0) {
        sum += rawCents / 100;
      }
    }
    dailyCostUsd.set(date, sum);
  }

  const grouped = new Map<
    string,
    { date: string; model: string; inputTokens: number; outputTokens: number; requests: number }
  >();

  for (const bucket of usageBuckets) {
    if (!bucket.starting_at) continue;
    const date = isoToIsoDate(bucket.starting_at);
    for (const r of bucket.results ?? []) {
      const model = (r.model || 'claude-model').trim().slice(0, 80);
      const cacheCreate =
        Number(r.cache_creation?.ephemeral_5m_input_tokens ?? 0) +
        Number(r.cache_creation?.ephemeral_1h_input_tokens ?? 0);
      const inputTokens = Math.max(
        0,
        Math.round(
          Number(r.uncached_input_tokens ?? 0) +
            Number(r.cache_read_input_tokens ?? 0) +
            cacheCreate,
        ),
      );
      const outputTokens = Math.max(0, Math.round(Number(r.output_tokens ?? 0)));
      if (inputTokens === 0 && outputTokens === 0) continue;

      const key = `${date}::${model}`;
      const existing = grouped.get(key) ?? {
        date,
        model,
        inputTokens: 0,
        outputTokens: 0,
        requests: 0,
      };
      existing.inputTokens += inputTokens;
      existing.outputTokens += outputTokens;
      existing.requests += 1;
      grouped.set(key, existing);
    }
  }

  const byDate = new Map<string, Array<{ date: string; model: string; inputTokens: number; outputTokens: number; requests: number }>>();
  for (const row of grouped.values()) {
    const list = byDate.get(row.date) ?? [];
    list.push(row);
    byDate.set(row.date, list);
  }

  const out: SyncedUsageRecord[] = [];
  for (const [date, rows] of byDate.entries()) {
    const billedTotal = dailyCostUsd.get(date);
    const estimates = rows.map((row) =>
      estimateUsageCostUsd('claude', row.model, row.inputTokens, row.outputTokens),
    );
    const estSum = estimates.reduce((a, b) => a + b, 0);

    rows.forEach((row, idx) => {
      let costUsd = estimates[idx];
      let costOverridden = false;
      if (billedTotal !== undefined && billedTotal > 0) {
        costOverridden = true;
        if (estSum > 0) {
          costUsd = (billedTotal * estimates[idx]) / estSum;
        } else {
          costUsd = billedTotal / rows.length;
        }
      }
      costUsd = Math.round(costUsd * 10000) / 10000;

      out.push({
        id: makeSyncDocumentId('claude', date, row.model),
        draft: {
          providerId: 'claude',
          model: row.model,
          date,
          project: 'Anthropic API Sync',
          inputTokens: row.inputTokens,
          outputTokens: row.outputTokens,
          requests: Math.max(1, row.requests),
          costUsd,
          costOverridden,
          source: 'api_sync',
          notes: 'Synced automatically from Anthropic Usage API',
        },
      });
    });
  }

  return out.sort((a, b) => b.draft.date.localeCompare(a.draft.date));
}
