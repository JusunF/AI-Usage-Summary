import type {
  BudgetStatus,
  DailySeriesPoint,
  DashboardSummary,
  ModelRollup,
  ParsedCsvResult,
  ProviderConfig,
  ProviderId,
  ProviderRollup,
  TimeframeKey,
  UsageEntry,
  UsageEntryDraft,
} from '../types/usage';
import {
  estimateUsageCostUsd,
  formatShortDate,
  getActiveProviderIds,
  inferProviderFromModel,
  PROVIDER_IDS,
  PROVIDERS,
  resolveProviderMeta,
  slugifyProviderId,
} from './pricing';
import { validateUsageEntryDraft } from './validation';

export function getTimeframeStartDate(timeframe: TimeframeKey, referenceDateIso: string): string | null {
  if (timeframe === 'all') return null;
  const days = timeframe === '7d' ? 6 : timeframe === '30d' ? 29 : 89;
  const [y, m, d] = referenceDateIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - days);
  return formatUtcIsoDate(dt);
}

export function formatUtcIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function filterUsageEntries(
  entries: UsageEntry[],
  options: {
    timeframe: TimeframeKey;
    providerFilter: ProviderId | 'all';
    searchQuery?: string;
    referenceDateIso: string;
  },
): UsageEntry[] {
  const startDate = getTimeframeStartDate(options.timeframe, options.referenceDateIso);
  const query = (options.searchQuery ?? '').trim().toLowerCase();

  return entries
    .filter((entry) => {
      if (startDate && entry.date < startDate) return false;
      if (options.providerFilter !== 'all' && entry.providerId !== options.providerFilter) {
        return false;
      }
      if (query) {
        const providerName = resolveProviderMeta(entry.providerId).name.toLowerCase();
        const haystack = [
          entry.model,
          entry.project,
          entry.notes,
          entry.date,
          providerName,
          entry.providerId,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return b.createdAtMs - a.createdAtMs;
    });
}

export function classifyBudgetStatus(spendUsd: number, budgetUsd: number): BudgetStatus {
  if (!Number.isFinite(budgetUsd) || budgetUsd <= 0) return 'unbounded';
  const pct = (spendUsd / budgetUsd) * 100;
  if (pct >= 100) return 'exceeded';
  if (pct >= 80) return 'warning';
  return 'nominal';
}

export function getBudgetStatusLabel(status: BudgetStatus): string {
  switch (status) {
    case 'exceeded':
      return 'Over budget';
    case 'warning':
      return 'Approaching cap';
    case 'nominal':
      return 'On track';
    default:
      return 'No cap set';
  }
}

export function buildDefaultProviderConfigs(ownerId = 'local'): Record<ProviderId, ProviderConfig> {
  const map = {} as Record<ProviderId, ProviderConfig>;
  for (const id of PROVIDER_IDS) {
    const meta = PROVIDERS[id];
    map[id] = {
      providerId: id,
      ownerId,
      planName: meta.defaultPlan,
      monthlySubscriptionUsd: meta.defaultSubscriptionUsd,
      monthlyBudgetUsd: meta.defaultBudgetUsd,
      billingCycleDay: meta.defaultBillingCycleDay,
      updatedAtMs: 0,
    };
  }
  return map;
}

export function computeProviderRollups(
  entries: UsageEntry[],
  configs: Record<ProviderId, ProviderConfig>,
  includeEmpty = true,
): ProviderRollup[] {
  const activeIds = getActiveProviderIds(configs);
  const totalApiSpend = entries.reduce((sum, e) => sum + e.costUsd, 0);
  const totalSubAll = activeIds.reduce(
    (sum, id) => sum + (configs[id]?.monthlySubscriptionUsd ?? 0),
    0,
  );
  const combinedTotal = totalApiSpend + totalSubAll;

  const rollups: ProviderRollup[] = [];

  for (const providerId of activeIds) {
    const matching = entries.filter((e) => e.providerId === providerId);
    const meta = resolveProviderMeta(providerId, configs);
    const config = configs[providerId] ?? {
      providerId,
      ownerId: 'local',
      planName: meta.defaultPlan,
      monthlySubscriptionUsd: meta.defaultSubscriptionUsd,
      monthlyBudgetUsd: meta.defaultBudgetUsd,
      billingCycleDay: meta.defaultBillingCycleDay,
      updatedAtMs: 0,
    };

    if (!includeEmpty && matching.length === 0 && config.monthlySubscriptionUsd <= 0) {
      continue;
    }

    const apiCostUsd = matching.reduce((sum, e) => sum + e.costUsd, 0);
    const inputTokens = matching.reduce((sum, e) => sum + e.inputTokens, 0);
    const outputTokens = matching.reduce((sum, e) => sum + e.outputTokens, 0);
    const totalTokens = inputTokens + outputTokens;
    const requests = matching.reduce((sum, e) => sum + e.requests, 0);
    const totalSpendUsd = apiCostUsd + config.monthlySubscriptionUsd;
    const budgetUtilizationPct =
      config.monthlyBudgetUsd > 0 ? (totalSpendUsd / config.monthlyBudgetUsd) * 100 : 0;

    // Group by model
    const modelMap = new Map<string, { input: number; output: number; reqs: number; cost: number }>();
    for (const entry of matching) {
      const existing = modelMap.get(entry.model) ?? { input: 0, output: 0, reqs: 0, cost: 0 };
      existing.input += entry.inputTokens;
      existing.output += entry.outputTokens;
      existing.reqs += entry.requests;
      existing.cost += entry.costUsd;
      modelMap.set(entry.model, existing);
    }

    const models: ModelRollup[] = Array.from(modelMap.entries())
      .map(([model, stats]) => ({
        providerId,
        model,
        inputTokens: stats.input,
        outputTokens: stats.output,
        totalTokens: stats.input + stats.output,
        requests: stats.reqs,
        costUsd: stats.cost,
        sharePct: apiCostUsd > 0 ? (stats.cost / apiCostUsd) * 100 : 0,
      }))
      .sort((a, b) => b.costUsd - a.costUsd || b.totalTokens - a.totalTokens);

    rollups.push({
      providerId,
      meta,
      config,
      apiCostUsd,
      subscriptionCostUsd: config.monthlySubscriptionUsd,
      totalSpendUsd,
      inputTokens,
      outputTokens,
      totalTokens,
      requests,
      shareOfApiSpendPct: totalApiSpend > 0 ? (apiCostUsd / totalApiSpend) * 100 : 0,
      shareOfTotalSpendPct: combinedTotal > 0 ? (totalSpendUsd / combinedTotal) * 100 : 0,
      budgetUtilizationPct,
      budgetStatus: classifyBudgetStatus(totalSpendUsd, config.monthlyBudgetUsd),
      models,
    });
  }

  return rollups.sort((a, b) => b.totalSpendUsd - a.totalSpendUsd || b.totalTokens - a.totalTokens);
}

export function computeDashboardSummary(
  entries: UsageEntry[],
  configs: Record<ProviderId, ProviderConfig>,
  overallBudgetUsd: number,
  providerFilter: ProviderId | 'all' = 'all',
): DashboardSummary {
  const totalApiSpendUsd = entries.reduce((sum, e) => sum + e.costUsd, 0);
  const totalInputTokens = entries.reduce((sum, e) => sum + e.inputTokens, 0);
  const totalOutputTokens = entries.reduce((sum, e) => sum + e.outputTokens, 0);
  const totalTokens = totalInputTokens + totalOutputTokens;
  const totalRequests = entries.reduce((sum, e) => sum + e.requests, 0);

  const relevantProviders =
    providerFilter === 'all' ? getActiveProviderIds(configs) : [providerFilter];

  const totalSubscriptionUsd = relevantProviders.reduce(
    (sum, id) => sum + (configs[id]?.monthlySubscriptionUsd ?? 0),
    0,
  );
  const effectiveBudget =
    providerFilter === 'all'
      ? overallBudgetUsd
      : configs[providerFilter]?.monthlyBudgetUsd ?? 0;

  const totalCombinedSpendUsd = totalApiSpendUsd + totalSubscriptionUsd;
  const activeProvidersSet = new Set(entries.map((e) => e.providerId));
  const rollups = computeProviderRollups(entries, configs, false);
  const topProvider = rollups.length > 0 ? rollups[0] : null;
  const averageCostPer1kTokens = totalTokens > 0 ? (totalApiSpendUsd / totalTokens) * 1000 : 0;
  const overallUtilizationPct =
    effectiveBudget > 0 ? (totalCombinedSpendUsd / effectiveBudget) * 100 : 0;

  return {
    totalApiSpendUsd,
    totalSubscriptionUsd,
    totalCombinedSpendUsd,
    totalInputTokens,
    totalOutputTokens,
    totalTokens,
    totalRequests,
    activeProvidersCount: activeProvidersSet.size,
    averageCostPer1kTokens,
    overallBudgetUsd: effectiveBudget,
    overallUtilizationPct,
    overallBudgetStatus: classifyBudgetStatus(totalCombinedSpendUsd, effectiveBudget),
    topProvider,
  };
}

function createZeroProviderMap(): Record<ProviderId, number> {
  return {
    claude: 0,
    gemini: 0,
    chatgpt: 0,
    perplexity: 0,
    deepseek: 0,
    other: 0,
  };
}

export function buildDailyTimeSeries(
  entries: UsageEntry[],
  timeframe: TimeframeKey,
  referenceDateIso: string,
): DailySeriesPoint[] {
  const bucketMap = new Map<string, DailySeriesPoint>();

  const ensureBucket = (date: string): DailySeriesPoint => {
    let bucket = bucketMap.get(date);
    if (!bucket) {
      bucket = {
        date,
        label: formatShortDate(date),
        totalCostUsd: 0,
        totalTokens: 0,
        totalRequests: 0,
        byProviderCost: createZeroProviderMap(),
        byProviderTokens: createZeroProviderMap(),
      };
      bucketMap.set(date, bucket);
    }
    return bucket;
  };

  if (timeframe !== 'all') {
    const startDate = getTimeframeStartDate(timeframe, referenceDateIso);
    if (startDate) {
      const [sy, sm, sd] = startDate.split('-').map(Number);
      const [ey, em, ed] = referenceDateIso.split('-').map(Number);
      const cursor = new Date(Date.UTC(sy, sm - 1, sd));
      const end = new Date(Date.UTC(ey, em - 1, ed));
      while (cursor <= end) {
        ensureBucket(formatUtcIsoDate(cursor));
        cursor.setUTCDate(cursor.getUTCDate() + 1);
      }
    }
  }

  for (const entry of entries) {
    const bucket = ensureBucket(entry.date);
    const tokens = entry.inputTokens + entry.outputTokens;
    bucket.totalCostUsd += entry.costUsd;
    bucket.totalTokens += tokens;
    bucket.totalRequests += entry.requests;
    bucket.byProviderCost[entry.providerId] = (bucket.byProviderCost[entry.providerId] ?? 0) + entry.costUsd;
    bucket.byProviderTokens[entry.providerId] = (bucket.byProviderTokens[entry.providerId] ?? 0) + tokens;
  }

  return Array.from(bucketMap.values()).sort((a, b) => a.date.localeCompare(b.date));
}

function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportUsageToCsv(entries: UsageEntry[]): string {
  const headers = [
    'date',
    'provider',
    'model',
    'project',
    'input_tokens',
    'output_tokens',
    'requests',
    'cost_usd',
    'notes',
  ];
  const rows = entries.map((e) =>
    [
      e.date,
      e.providerId,
      e.model,
      e.project,
      e.inputTokens,
      e.outputTokens,
      e.requests,
      e.costUsd.toFixed(4),
      e.notes,
    ]
      .map(escapeCsvCell)
      .join(','),
  );
  return [headers.join(','), ...rows].join('\n');
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function normalizeProvider(raw: string, model: string): ProviderId {
  const lower = raw.trim().toLowerCase();
  if (lower.includes('claude') || lower.includes('anthropic')) return 'claude';
  if (lower.includes('gemini') || lower.includes('google') || lower.includes('vertex')) return 'gemini';
  if (lower.includes('chatgpt') || lower.includes('openai') || lower.includes('gpt')) return 'chatgpt';
  if (lower.includes('perplexity') || lower.includes('sonar')) return 'perplexity';
  if (lower.includes('deepseek')) return 'deepseek';
  if (lower === 'other') return 'other';
  if (lower.length > 0) return slugifyProviderId(lower);
  return inferProviderFromModel(model);
}

function normalizeDate(raw: string): string {
  const trimmed = raw.trim();
  const isoMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];

  const slashMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    const m = slashMatch[1].padStart(2, '0');
    const d = slashMatch[2].padStart(2, '0');
    return `${slashMatch[3]}-${m}-${d}`;
  }
  return trimmed;
}

function parseNumeric(raw: string | undefined): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/[$,\s]/g, '');
  if (!cleaned) return 0;
  const val = Number(cleaned);
  return Number.isFinite(val) ? val : NaN;
}

export function parseUsageCsv(csvText: string): ParsedCsvResult {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    return {
      entries: [],
      errors: ['Include a header row and at least one data row.'],
      skippedCount: 0,
    };
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]+/g, '_'));
  const findCol = (aliases: string[]) => headers.findIndex((h) => aliases.includes(h));

  const dateCol = findCol(['date', 'day', 'timestamp', 'usage_date']);
  const providerCol = findCol(['provider', 'vendor', 'service', 'provider_id']);
  const modelCol = findCol(['model', 'model_id', 'model_name', 'snapshot']);
  const projectCol = findCol(['project', 'workspace', 'app', 'category', 'tag']);
  const inputCol = findCol(['input_tokens', 'prompt_tokens', 'input', 'context_tokens']);
  const outputCol = findCol(['output_tokens', 'completion_tokens', 'output', 'generated_tokens']);
  const reqCol = findCol(['requests', 'calls', 'num_model_requests', 'count']);
  const costCol = findCol(['cost_usd', 'cost', 'amount_usd', 'spend', 'total_cost']);
  const notesCol = findCol(['notes', 'note', 'description', 'memo']);

  if (dateCol === -1 || modelCol === -1) {
    return {
      entries: [],
      errors: ['CSV must include at least "date" and "model" columns.'],
      skippedCount: 0,
    };
  }

  const entries: UsageEntryDraft[] = [];
  const errors: string[] = [];
  let skippedCount = 0;

  for (let i = 1; i < lines.length; i += 1) {
    const cells = parseCsvLine(lines[i]);
    const rowNum = i + 1;
    const rawDate = cells[dateCol] ?? '';
    const model = (cells[modelCol] ?? '').trim();
    const rawProvider = providerCol >= 0 ? cells[providerCol] ?? '' : '';
    const providerId = normalizeProvider(rawProvider, model);
    const project = (projectCol >= 0 ? cells[projectCol] ?? '' : 'Imported').slice(0, 60);
    const inputTokens = inputCol >= 0 ? parseNumeric(cells[inputCol]) : 0;
    const outputTokens = outputCol >= 0 ? parseNumeric(cells[outputCol]) : 0;
    const requests = reqCol >= 0 ? parseNumeric(cells[reqCol]) || 1 : 1;
    const rawCost = costCol >= 0 ? cells[costCol] ?? '' : '';
    const parsedCost = rawCost.trim() ? parseNumeric(rawCost) : NaN;
    const costOverridden = Number.isFinite(parsedCost);
    const costUsd = costOverridden
      ? parsedCost
      : estimateUsageCostUsd(providerId, model, inputTokens || 0, outputTokens || 0);
    const notes = (notesCol >= 0 ? cells[notesCol] ?? '' : '').slice(0, 280);

    const draft: UsageEntryDraft = {
      providerId,
      model,
      date: normalizeDate(rawDate),
      project,
      inputTokens,
      outputTokens,
      requests,
      costUsd,
      costOverridden,
      source: 'csv_import',
      notes,
    };

    const result = validateUsageEntryDraft(draft);
    if (!result.valid || !result.sanitized) {
      const firstErr = Object.values(result.errors)[0] ?? 'Invalid row.';
      errors.push(`Row ${rowNum}: ${firstErr}`);
      skippedCount += 1;
      continue;
    }

    entries.push(result.sanitized);
  }

  return { entries, errors, skippedCount };
}
