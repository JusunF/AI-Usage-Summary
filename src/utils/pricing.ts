import type { ModelPricing, ProviderId, ProviderMeta } from '../types/usage';

export const PROVIDER_IDS: ProviderId[] = [
  'claude',
  'gemini',
  'chatgpt',
  'perplexity',
  'deepseek',
  'other',
];

export const PROVIDERS: Record<ProviderId, ProviderMeta> = {
  claude: {
    id: 'claude',
    name: 'Claude',
    vendor: 'Anthropic',
    color: '#C25934',
    lightBg: 'rgba(194, 89, 52, 0.12)',
    defaultPlan: 'Claude Pro + API',
    defaultSubscriptionUsd: 20,
    defaultBudgetUsd: 80,
    defaultBillingCycleDay: 4,
  },
  gemini: {
    id: 'gemini',
    name: 'Gemini',
    vendor: 'Google',
    color: '#2563EB',
    lightBg: 'rgba(37, 99, 235, 0.12)',
    defaultPlan: 'Google AI Pro + API',
    defaultSubscriptionUsd: 19.99,
    defaultBudgetUsd: 60,
    defaultBillingCycleDay: 12,
  },
  chatgpt: {
    id: 'chatgpt',
    name: 'ChatGPT',
    vendor: 'OpenAI',
    color: '#0F766E',
    lightBg: 'rgba(15, 118, 110, 0.12)',
    defaultPlan: 'ChatGPT Plus + API',
    defaultSubscriptionUsd: 20,
    defaultBudgetUsd: 75,
    defaultBillingCycleDay: 19,
  },
  perplexity: {
    id: 'perplexity',
    name: 'Perplexity',
    vendor: 'Perplexity AI',
    color: '#4F46E5',
    lightBg: 'rgba(79, 70, 229, 0.12)',
    defaultPlan: 'Pro Search',
    defaultSubscriptionUsd: 20,
    defaultBudgetUsd: 35,
    defaultBillingCycleDay: 9,
  },
  deepseek: {
    id: 'deepseek',
    name: 'DeepSeek',
    vendor: 'DeepSeek',
    color: '#475569',
    lightBg: 'rgba(71, 85, 105, 0.12)',
    defaultPlan: 'Pay-as-you-go',
    defaultSubscriptionUsd: 0,
    defaultBudgetUsd: 25,
    defaultBillingCycleDay: 1,
  },
  other: {
    id: 'other',
    name: 'Other AI',
    vendor: 'Custom / Local',
    color: '#64748B',
    lightBg: 'rgba(100, 116, 139, 0.12)',
    defaultPlan: 'Pay-as-you-go',
    defaultSubscriptionUsd: 0,
    defaultBudgetUsd: 25,
    defaultBillingCycleDay: 1,
  },
};

export const MODEL_CATALOG: ModelPricing[] = [
  {
    id: 'claude-sonnet-4-5',
    providerId: 'claude',
    label: 'Claude Sonnet 4.5',
    inputPerMillionUsd: 3.0,
    outputPerMillionUsd: 15.0,
  },
  {
    id: 'claude-opus-4-5',
    providerId: 'claude',
    label: 'Claude Opus 4.5',
    inputPerMillionUsd: 15.0,
    outputPerMillionUsd: 75.0,
  },
  {
    id: 'claude-haiku-4-5',
    providerId: 'claude',
    label: 'Claude Haiku 4.5',
    inputPerMillionUsd: 0.8,
    outputPerMillionUsd: 4.0,
  },
  {
    id: 'gemini-2.5-pro',
    providerId: 'gemini',
    label: 'Gemini 2.5 Pro',
    inputPerMillionUsd: 1.25,
    outputPerMillionUsd: 10.0,
  },
  {
    id: 'gemini-2.5-flash',
    providerId: 'gemini',
    label: 'Gemini 2.5 Flash',
    inputPerMillionUsd: 0.3,
    outputPerMillionUsd: 2.5,
  },
  {
    id: 'gemini-2.0-flash',
    providerId: 'gemini',
    label: 'Gemini 2.0 Flash',
    inputPerMillionUsd: 0.1,
    outputPerMillionUsd: 0.4,
  },
  {
    id: 'gpt-4.1',
    providerId: 'chatgpt',
    label: 'GPT-4.1',
    inputPerMillionUsd: 2.0,
    outputPerMillionUsd: 8.0,
  },
  {
    id: 'gpt-4o',
    providerId: 'chatgpt',
    label: 'GPT-4o',
    inputPerMillionUsd: 2.5,
    outputPerMillionUsd: 10.0,
  },
  {
    id: 'o4-mini',
    providerId: 'chatgpt',
    label: 'o4-mini',
    inputPerMillionUsd: 1.1,
    outputPerMillionUsd: 4.4,
  },
  {
    id: 'sonar-pro',
    providerId: 'perplexity',
    label: 'Sonar Pro',
    inputPerMillionUsd: 3.0,
    outputPerMillionUsd: 15.0,
  },
  {
    id: 'sonar',
    providerId: 'perplexity',
    label: 'Sonar',
    inputPerMillionUsd: 1.0,
    outputPerMillionUsd: 1.0,
  },
  {
    id: 'deepseek-r1',
    providerId: 'deepseek',
    label: 'DeepSeek R1',
    inputPerMillionUsd: 0.55,
    outputPerMillionUsd: 2.19,
  },
  {
    id: 'deepseek-v3',
    providerId: 'deepseek',
    label: 'DeepSeek V3',
    inputPerMillionUsd: 0.27,
    outputPerMillionUsd: 1.1,
  },
];

export function getModelsForProvider(providerId: ProviderId): ModelPricing[] {
  return MODEL_CATALOG.filter((m) => m.providerId === providerId);
}

export function findModelPricing(providerId: ProviderId, modelName: string): ModelPricing | undefined {
  const normalized = modelName.trim().toLowerCase();
  return MODEL_CATALOG.find(
    (m) =>
      m.providerId === providerId &&
      (m.id.toLowerCase() === normalized || m.label.toLowerCase() === normalized),
  );
}

export function inferProviderFromModel(modelName: string): ProviderId {
  const lower = modelName.toLowerCase();
  if (lower.includes('claude') || lower.includes('sonnet') || lower.includes('opus') || lower.includes('haiku')) {
    return 'claude';
  }
  if (lower.includes('gemini') || lower.includes('flash') || lower.includes('bison')) {
    return 'gemini';
  }
  if (lower.includes('gpt') || lower.startsWith('o1') || lower.startsWith('o3') || lower.startsWith('o4')) {
    return 'chatgpt';
  }
  if (lower.includes('sonar') || lower.includes('perplexity')) {
    return 'perplexity';
  }
  if (lower.includes('deepseek')) {
    return 'deepseek';
  }
  return 'other';
}

export function estimateUsageCostUsd(
  providerId: ProviderId,
  modelName: string,
  inputTokens: number,
  outputTokens: number,
): number {
  const safeInput = Math.max(0, Number.isFinite(inputTokens) ? inputTokens : 0);
  const safeOutput = Math.max(0, Number.isFinite(outputTokens) ? outputTokens : 0);
  const pricing = findModelPricing(providerId, modelName);

  if (!pricing) {
    return 0;
  }

  const raw =
    (safeInput / 1_000_000) * pricing.inputPerMillionUsd +
    (safeOutput / 1_000_000) * pricing.outputPerMillionUsd;

  return Math.round(raw * 10000) / 10000;
}

export function formatCurrency(value: number, showDecimals = true): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? (safe > 0 && safe < 0.05 ? 4 : 2) : 0,
  }).format(safe);
}

export function formatTokens(tokens: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(tokens) ? tokens : 0));
  if (safe >= 1_000_000) {
    return `${(safe / 1_000_000).toFixed(2)}M`;
  }
  if (safe >= 1_000) {
    return `${(safe / 1_000).toFixed(safe >= 100_000 ? 0 : 1)}k`;
  }
  return safe.toString();
}

export function formatNumber(value: number): string {
  const safe = Math.round(Number.isFinite(value) ? value : 0);
  return new Intl.NumberFormat('en-US').format(safe);
}

export function formatShortDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const year = Number(parts[0]);
  const month = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const d = new Date(Date.UTC(year, month, day));
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
