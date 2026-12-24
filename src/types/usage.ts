export type BuiltInProviderId =
  | 'claude'
  | 'gemini'
  | 'chatgpt'
  | 'perplexity'
  | 'deepseek'
  | 'other';

export type ProviderId = BuiltInProviderId | (string & {});

export type UsageSource = 'manual' | 'csv_import' | 'sample' | 'api_sync';

export type TimeframeKey = '7d' | '30d' | '90d' | 'all';

export type NavSection = 'overview' | 'providers' | 'log' | 'budgets';

export type BudgetStatus = 'nominal' | 'warning' | 'exceeded' | 'unbounded';

export interface ProviderMeta {
  id: ProviderId;
  name: string;
  vendor: string;
  color: string;
  lightBg: string;
  defaultPlan: string;
  defaultSubscriptionUsd: number;
  defaultBudgetUsd: number;
  defaultBillingCycleDay: number;
  isCustom?: boolean;
}

export interface ModelPricing {
  id: string;
  providerId: ProviderId;
  label: string;
  inputPerMillionUsd: number;
  outputPerMillionUsd: number;
}

export interface UsageEntry {
  id: string;
  ownerId: string;
  providerId: ProviderId;
  model: string;
  date: string; // YYYY-MM-DD
  project: string;
  inputTokens: number;
  outputTokens: number;
  requests: number;
  costUsd: number;
  costOverridden: boolean;
  source: UsageSource;
  notes: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface UsageEntryDraft {
  providerId: ProviderId;
  model: string;
  date: string;
  project: string;
  inputTokens: number;
  outputTokens: number;
  requests: number;
  costUsd: number;
  costOverridden: boolean;
  source: UsageSource;
  notes: string;
}

export interface ProviderConfig {
  providerId: ProviderId;
  ownerId: string;
  planName: string;
  monthlySubscriptionUsd: number;
  monthlyBudgetUsd: number;
  billingCycleDay: number;
  isCustom?: boolean;
  enabled?: boolean;
  displayName?: string;
  vendor?: string;
  color?: string;
  updatedAtMs: number;
}

export interface UserPreferences {
  ownerId: string;
  overallMonthlyBudgetUsd: number;
  defaultTimeframe: TimeframeKey;
  sampleSeeded: boolean;
  updatedAtMs: number;
}

export interface DailySeriesPoint {
  date: string;
  label: string;
  totalCostUsd: number;
  totalTokens: number;
  totalRequests: number;
  byProviderCost: Record<ProviderId, number>;
  byProviderTokens: Record<ProviderId, number>;
}

export interface ModelRollup {
  providerId: ProviderId;
  model: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  requests: number;
  costUsd: number;
  sharePct: number;
}

export interface ProviderRollup {
  providerId: ProviderId;
  meta: ProviderMeta;
  config: ProviderConfig;
  apiCostUsd: number;
  subscriptionCostUsd: number;
  totalSpendUsd: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  requests: number;
  shareOfApiSpendPct: number;
  shareOfTotalSpendPct: number;
  budgetUtilizationPct: number;
  budgetStatus: BudgetStatus;
  models: ModelRollup[];
}

export interface DashboardSummary {
  totalApiSpendUsd: number;
  totalSubscriptionUsd: number;
  totalCombinedSpendUsd: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalTokens: number;
  totalRequests: number;
  activeProvidersCount: number;
  averageCostPer1kTokens: number;
  overallBudgetUsd: number;
  overallUtilizationPct: number;
  overallBudgetStatus: BudgetStatus;
  topProvider: ProviderRollup | null;
}

export interface ParsedCsvResult {
  entries: UsageEntryDraft[];
  errors: string[];
  skippedCount: number;
}
