import type { UsageEntry } from '../types/usage';
import { estimateUsageCostUsd } from '../utils/pricing';
import { formatUtcIsoDate } from '../utils/analytics';

function daysAgoIso(daysAgo: number): string {
  const now = new Date();
  const dt = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  dt.setUTCDate(dt.getUTCDate() - daysAgo);
  return formatUtcIsoDate(dt);
}

interface RawSeed {
  id: string;
  daysAgo: number;
  providerId: UsageEntry['providerId'];
  model: string;
  project: string;
  inputTokens: number;
  outputTokens: number;
  requests: number;
  notes: string;
}

const RAW_PREVIEW_SEEDS: RawSeed[] = [
  {
    id: 'seed_01',
    daysAgo: 0,
    providerId: 'claude',
    model: 'claude-sonnet-4-5',
    project: 'Backend API',
    inputTokens: 482000,
    outputTokens: 118500,
    requests: 42,
    notes: 'Refactored auth middleware and unit test suite',
  },
  {
    id: 'seed_02',
    daysAgo: 0,
    providerId: 'gemini',
    model: 'gemini-2.5-flash',
    project: 'Doc Ingestion',
    inputTokens: 1840000,
    outputTokens: 215000,
    requests: 138,
    notes: 'Batch PDF extraction and summarization',
  },
  {
    id: 'seed_03',
    daysAgo: 1,
    providerId: 'chatgpt',
    model: 'gpt-4.1',
    project: 'Product Specs',
    inputTokens: 390000,
    outputTokens: 104000,
    requests: 31,
    notes: 'Drafted Q1 roadmap milestones and PRDs',
  },
  {
    id: 'seed_04',
    daysAgo: 2,
    providerId: 'claude',
    model: 'claude-opus-4-5',
    project: 'Architecture Review',
    inputTokens: 215000,
    outputTokens: 64000,
    requests: 14,
    notes: 'Database partitioning analysis',
  },
  {
    id: 'seed_05',
    daysAgo: 3,
    providerId: 'perplexity',
    model: 'sonar-pro',
    project: 'Market Research',
    inputTokens: 165000,
    outputTokens: 52000,
    requests: 29,
    notes: 'Competitor pricing and release tracking',
  },
  {
    id: 'seed_06',
    daysAgo: 4,
    providerId: 'gemini',
    model: 'gemini-2.5-pro',
    project: 'Video Analysis',
    inputTokens: 920000,
    outputTokens: 142000,
    requests: 24,
    notes: 'Long-context walkthrough transcripts',
  },
  {
    id: 'seed_07',
    daysAgo: 5,
    providerId: 'chatgpt',
    model: 'o4-mini',
    project: 'SQL & Scripts',
    inputTokens: 610000,
    outputTokens: 188000,
    requests: 56,
    notes: 'Analytics query tuning and data cleanup',
  },
  {
    id: 'seed_08',
    daysAgo: 7,
    providerId: 'claude',
    model: 'claude-sonnet-4-5',
    project: 'Frontend UI',
    inputTokens: 540000,
    outputTokens: 162000,
    requests: 49,
    notes: 'Dashboard layout and accessibility fixes',
  },
  {
    id: 'seed_09',
    daysAgo: 9,
    providerId: 'deepseek',
    model: 'deepseek-r1',
    project: 'Eval Benchmarks',
    inputTokens: 780000,
    outputTokens: 260000,
    requests: 64,
    notes: 'Automated reasoning regression run',
  },
  {
    id: 'seed_10',
    daysAgo: 11,
    providerId: 'chatgpt',
    model: 'gpt-4o',
    project: 'Customer Support',
    inputTokens: 430000,
    outputTokens: 112000,
    requests: 73,
    notes: 'Drafted macro templates and troubleshooting guides',
  },
  {
    id: 'seed_11',
    daysAgo: 13,
    providerId: 'gemini',
    model: 'gemini-2.5-flash',
    project: 'Classification',
    inputTokens: 2450000,
    outputTokens: 190000,
    requests: 310,
    notes: 'Tagged incoming changelog feedback',
  },
  {
    id: 'seed_12',
    daysAgo: 16,
    providerId: 'claude',
    model: 'claude-haiku-4-5',
    project: 'CI Triage',
    inputTokens: 1120000,
    outputTokens: 145000,
    requests: 195,
    notes: 'Summarized build failure stack traces',
  },
  {
    id: 'seed_13',
    daysAgo: 19,
    providerId: 'chatgpt',
    model: 'gpt-4.1',
    project: 'Backend API',
    inputTokens: 495000,
    outputTokens: 121000,
    requests: 38,
    notes: 'OpenAPI schema generation',
  },
  {
    id: 'seed_14',
    daysAgo: 22,
    providerId: 'perplexity',
    model: 'sonar',
    project: 'Weekly Digest',
    inputTokens: 210000,
    outputTokens: 84000,
    requests: 44,
    notes: 'Release notes lookup across vendor docs',
  },
  {
    id: 'seed_15',
    daysAgo: 25,
    providerId: 'claude',
    model: 'claude-sonnet-4-5',
    project: 'Data Pipeline',
    inputTokens: 690000,
    outputTokens: 195000,
    requests: 52,
    notes: 'Built CSV normalization module',
  },
  {
    id: 'seed_16',
    daysAgo: 27,
    providerId: 'gemini',
    model: 'gemini-2.5-pro',
    project: 'Codebase Audit',
    inputTokens: 1380000,
    outputTokens: 175000,
    requests: 18,
    notes: 'Full repository dependency review',
  },
];

export function createSeedEntries(ownerId = 'preview', limitCount?: number): UsageEntry[] {
  const slice = limitCount ? RAW_PREVIEW_SEEDS.slice(0, limitCount) : RAW_PREVIEW_SEEDS;
  const now = Date.now();
  return slice.map((item, index) => ({
    id: item.id,
    ownerId,
    providerId: item.providerId,
    model: item.model,
    date: daysAgoIso(item.daysAgo),
    project: item.project,
    inputTokens: item.inputTokens,
    outputTokens: item.outputTokens,
    requests: item.requests,
    costUsd: estimateUsageCostUsd(item.providerId, item.model, item.inputTokens, item.outputTokens),
    costOverridden: false,
    source: 'sample',
    notes: item.notes,
    createdAtMs: now - index * 60_000,
    updatedAtMs: now - index * 60_000,
  }));
}

export const SAMPLE_CSV_SNIPPET = `date,provider,model,project,input_tokens,output_tokens,requests,notes
${daysAgoIso(0)},claude,claude-sonnet-4-5,API Refactor,120000,32000,15,Auth flow rewrite
${daysAgoIso(1)},gemini,gemini-2.5-flash,Search Index,950000,85000,110,Document embeddings prep
${daysAgoIso(2)},chatgpt,gpt-4.1,Release Notes,84000,24000,9,Changelog drafts`;
