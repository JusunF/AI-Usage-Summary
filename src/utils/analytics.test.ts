import test from 'node:test';
import assert from 'node:assert/strict';
import {
  estimateUsageCostUsd,
  formatTokens,
  getActiveProviderIds,
  getHiddenBuiltInProviderIds,
  inferProviderFromModel,
  slugifyProviderId,
} from './pricing';
import {
  buildDailyTimeSeries,
  buildDefaultProviderConfigs,
  classifyBudgetStatus,
  computeDashboardSummary,
  computeProviderRollups,
  exportUsageToCsv,
  filterUsageEntries,
  parseUsageCsv,
} from './analytics';
import { validateUsageEntryDraft } from './validation';
import type { UsageEntry } from '../types/usage';

const SAMPLE_ENTRIES: UsageEntry[] = [
  {
    id: 'e1',
    ownerId: 'u1',
    providerId: 'claude',
    model: 'claude-sonnet-4-5',
    date: '2026-12-20',
    project: 'Core',
    inputTokens: 1_000_000,
    outputTokens: 100_000,
    requests: 20,
    costUsd: 4.5,
    costOverridden: false,
    source: 'manual',
    notes: 'API refactor',
    createdAtMs: 1000,
    updatedAtMs: 1000,
  },
  {
    id: 'e2',
    ownerId: 'u1',
    providerId: 'gemini',
    model: 'gemini-2.5-flash',
    date: '2026-12-22',
    project: 'Docs',
    inputTokens: 2_000_000,
    outputTokens: 200_000,
    requests: 80,
    costUsd: 1.1,
    costOverridden: false,
    source: 'manual',
    notes: 'Batch summarization',
    createdAtMs: 2000,
    updatedAtMs: 2000,
  },
  {
    id: 'e3',
    ownerId: 'u1',
    providerId: 'chatgpt',
    model: 'gpt-4.1',
    date: '2026-11-10',
    project: 'Specs',
    inputTokens: 500_000,
    outputTokens: 50_000,
    requests: 12,
    costUsd: 1.4,
    costOverridden: false,
    source: 'manual',
    notes: 'Roadmap draft',
    createdAtMs: 500,
    updatedAtMs: 500,
  },
];

test('estimateUsageCostUsd computes exact token pricing', () => {
  // Claude Sonnet 4.5: $3/M input, $15/M output
  assert.equal(estimateUsageCostUsd('claude', 'claude-sonnet-4-5', 1_000_000, 100_000), 4.5);
  // Gemini 2.5 Flash: $0.30/M input, $2.50/M output
  assert.equal(estimateUsageCostUsd('gemini', 'gemini-2.5-flash', 2_000_000, 200_000), 1.1);
  // Unknown model returns 0
  assert.equal(estimateUsageCostUsd('other', 'custom-local', 100_000, 50_000), 0);
});

test('inferProviderFromModel routes model names accurately', () => {
  assert.equal(inferProviderFromModel('claude-opus-4-5'), 'claude');
  assert.equal(inferProviderFromModel('gemini-2.5-pro'), 'gemini');
  assert.equal(inferProviderFromModel('gpt-4o-mini'), 'chatgpt');
  assert.equal(inferProviderFromModel('sonar-pro'), 'perplexity');
  assert.equal(inferProviderFromModel('deepseek-r1'), 'deepseek');
  assert.equal(inferProviderFromModel('llama-3.3'), 'other');
});

test('filterUsageEntries filters by timeframe, provider, and search', () => {
  const sevenDay = filterUsageEntries(SAMPLE_ENTRIES, {
    timeframe: '7d',
    providerFilter: 'all',
    referenceDateIso: '2026-12-22',
  });
  assert.equal(sevenDay.length, 2);
  assert.equal(sevenDay[0].id, 'e2');

  const claudeOnly = filterUsageEntries(SAMPLE_ENTRIES, {
    timeframe: 'all',
    providerFilter: 'claude',
    referenceDateIso: '2026-12-22',
  });
  assert.equal(claudeOnly.length, 1);
  assert.equal(claudeOnly[0].id, 'e1');

  const searched = filterUsageEntries(SAMPLE_ENTRIES, {
    timeframe: 'all',
    providerFilter: 'all',
    searchQuery: 'roadmap',
    referenceDateIso: '2026-12-22',
  });
  assert.equal(searched.length, 1);
  assert.equal(searched[0].id, 'e3');
});

test('classifyBudgetStatus respects 80% warning and 100% exceeded thresholds', () => {
  assert.equal(classifyBudgetStatus(50, 100), 'nominal');
  assert.equal(classifyBudgetStatus(80, 100), 'warning');
  assert.equal(classifyBudgetStatus(100, 100), 'exceeded');
  assert.equal(classifyBudgetStatus(120, 100), 'exceeded');
  assert.equal(classifyBudgetStatus(10, 0), 'unbounded');
});

test('computeDashboardSummary and computeProviderRollups aggregate accurately', () => {
  const configs = buildDefaultProviderConfigs('u1');
  const summary = computeDashboardSummary(SAMPLE_ENTRIES, configs, 250, 'all');
  assert.equal(summary.totalApiSpendUsd, 7.0);
  assert.equal(summary.totalTokens, 3_850_000);
  assert.equal(summary.totalRequests, 112);
  assert.equal(summary.activeProvidersCount, 3);
  assert.equal(summary.totalSubscriptionUsd, 79.99);

  const rollups = computeProviderRollups(SAMPLE_ENTRIES, configs, false);
  assert.equal(rollups[0].providerId, 'claude');
  assert.equal(rollups[0].models[0].model, 'claude-sonnet-4-5');
});

test('buildDailyTimeSeries fills continuous 7-day range', () => {
  const series = buildDailyTimeSeries(SAMPLE_ENTRIES.slice(0, 2), '7d', '2026-12-22');
  assert.equal(series.length, 7);
  assert.equal(series[0].date, '2026-12-16');
  assert.equal(series[6].date, '2026-12-22');
  assert.equal(series[6].byProviderCost.gemini, 1.1);
});

test('parseUsageCsv parses valid rows, auto-calculates costs, and reports bad rows', () => {
  const csv = [
    'date,provider,model,project,input_tokens,output_tokens,requests,notes',
    '2026-12-21,Anthropic,claude-sonnet-4-5,Coding,1000000,0,10,"Quoted, note"',
    'invalid-date,OpenAI,gpt-4.1,Docs,5000,1000,1,Bad row',
    '2026-12-22,Google,gemini-2.5-flash,Search,1000000,0,5,Fast pass',
  ].join('\n');

  const result = parseUsageCsv(csv);
  assert.equal(result.entries.length, 2);
  assert.equal(result.skippedCount, 1);
  assert.equal(result.entries[0].costUsd, 3.0);
  assert.equal(result.entries[0].notes, 'Quoted, note');
  assert.equal(result.entries[1].providerId, 'gemini');
  assert.equal(result.entries[1].costUsd, 0.3);
});

test('exportUsageToCsv safely escapes commas and quotes', () => {
  const withComma: UsageEntry[] = [
    { ...SAMPLE_ENTRIES[0], notes: 'Refactored "auth", logging' },
  ];
  const csv = exportUsageToCsv(withComma);
  assert.match(csv, /"Refactored ""auth"", logging"/);
});

test('validateUsageEntryDraft enforces bounds and rejects negative values', () => {
  const bad = validateUsageEntryDraft({
    providerId: 'claude',
    model: '',
    date: '2026-12-22',
    project: 'Core',
    inputTokens: -5,
    outputTokens: 100,
    requests: 0,
    costUsd: -1,
    costOverridden: true,
    source: 'manual',
    notes: '',
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.model);
  assert.ok(bad.errors.inputTokens);
  assert.ok(bad.errors.requests);
  assert.ok(bad.errors.costUsd);
});

test('formatTokens produces clean compact units', () => {
  assert.equal(formatTokens(850), '850');
  assert.equal(formatTokens(12500), '12.5k');
  assert.equal(formatTokens(1_450_000), '1.45M');
});

test('custom providers aggregate cleanly without NaN and hidden built-ins are excluded', () => {
  const configs = buildDefaultProviderConfigs('u1');
  configs.perplexity = { ...configs.perplexity, enabled: false };
  configs.grok = {
    providerId: 'grok',
    ownerId: 'u1',
    planName: 'SuperGrok',
    monthlySubscriptionUsd: 30,
    monthlyBudgetUsd: 50,
    billingCycleDay: 5,
    isCustom: true,
    enabled: true,
    displayName: 'Grok',
    vendor: 'xAI',
    color: '#0F172A',
    updatedAtMs: 1000,
  };

  assert.deepEqual(getHiddenBuiltInProviderIds(configs), ['perplexity']);
  assert.ok(getActiveProviderIds(configs).includes('grok'));
  assert.ok(!getActiveProviderIds(configs).includes('perplexity'));

  const customEntry: UsageEntry = {
    id: 'e_grok',
    ownerId: 'u1',
    providerId: 'grok',
    model: 'grok-3',
    date: '2026-12-22',
    project: 'Research',
    inputTokens: 100_000,
    outputTokens: 20_000,
    requests: 8,
    costUsd: 2.5,
    costOverridden: true,
    source: 'manual',
    notes: '',
    createdAtMs: 3000,
    updatedAtMs: 3000,
  };

  const rollups = computeProviderRollups([...SAMPLE_ENTRIES, customEntry], configs, true);
  const grokRollup = rollups.find((r) => r.providerId === 'grok');
  assert.ok(grokRollup);
  assert.equal(grokRollup.meta.name, 'Grok');
  assert.equal(grokRollup.totalSpendUsd, 32.5);
  assert.ok(!rollups.some((r) => r.providerId === 'perplexity'));

  const series = buildDailyTimeSeries([customEntry], '7d', '2026-12-22');
  assert.equal(series[6].byProviderCost.grok, 2.5);
  assert.equal(series[6].byProviderTokens.grok, 120_000);
});

test('parseUsageCsv preserves custom provider names as clean slugs', () => {
  assert.equal(slugifyProviderId('GitHub Copilot!'), 'github-copilot');
  const csv = [
    'date,provider,model,input_tokens,output_tokens,requests,cost_usd',
    '2026-12-22,Mistral AI,mistral-large,10000,2000,4,0.12',
  ].join('\n');
  const parsed = parseUsageCsv(csv);
  assert.equal(parsed.entries.length, 1);
  assert.equal(parsed.entries[0].providerId, 'mistral-ai');
});
