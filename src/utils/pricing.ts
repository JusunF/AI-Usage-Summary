import type { BuiltInProviderId, ModelPricing, ProviderConfig, ProviderId, ProviderMeta } from '../types/usage';

export const PROVIDER_IDS: BuiltInProviderId[] = [
  'claude',
  'gemini',
  'chatgpt',
  'perplexity',
  'deepseek',
  'other',
];

export const PROVIDERS: Record<string, ProviderMeta> = {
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

export interface ProviderPreset {
  id: string;
  name: string;
  vendor: string;
  color: string;
  planName: string;
  monthlySubscriptionUsd: number;
  monthlyBudgetUsd: number;
}

export const POPULAR_AI_PRESETS: ProviderPreset[] = [
  { id: 'grok', name: 'Grok', vendor: 'xAI', color: '#0F172A', planName: 'SuperGrok / API', monthlySubscriptionUsd: 0, monthlyBudgetUsd: 30 },
  { id: 'mistral', name: 'Mistral', vendor: 'Mistral AI', color: '#D97706', planName: 'Pay-as-you-go', monthlySubscriptionUsd: 0, monthlyBudgetUsd: 25 },
  { id: 'groq', name: 'Groq', vendor: 'GroqCloud', color: '#EA580C', planName: 'Pay-as-you-go', monthlySubscriptionUsd: 0, monthlyBudgetUsd: 20 },
  { id: 'openrouter', name: 'OpenRouter', vendor: 'OpenRouter', color: '#7C3AED', planName: 'Pay-as-you-go', monthlySubscriptionUsd: 0, monthlyBudgetUsd: 50 },
  { id: 'cursor', name: 'Cursor', vendor: 'Anysphere', color: '#0284C7', planName: 'Cursor Pro', monthlySubscriptionUsd: 20, monthlyBudgetUsd: 40 },
  { id: 'copilot', name: 'GitHub Copilot', vendor: 'GitHub', color: '#16A34A', planName: 'Copilot Pro', monthlySubscriptionUsd: 10, monthlyBudgetUsd: 20 },
  { id: 'cohere', name: 'Cohere', vendor: 'Cohere', color: '#BE185D', planName: 'Pay-as-you-go', monthlySubscriptionUsd: 0, monthlyBudgetUsd: 25 },
  { id: 'ollama', name: 'Ollama', vendor: 'Local', color: '#52525B', planName: 'Self-hosted', monthlySubscriptionUsd: 0, monthlyBudgetUsd: 0 },
];

export const PROVIDER_COLOR_SWATCHES: string[] = [
  '#C25934',
  '#2563EB',
  '#0F766E',
  '#4F46E5',
  '#7C3AED',
  '#D97706',
  '#EA580C',
  '#16A34A',
  '#0284C7',
  '#BE185D',
  '#475569',
  '#0F172A',
];

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (!/^[0-9A-Fa-f]{6}$/.test(clean)) return `rgba(100, 116, 139, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function slugifyProviderId(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
  return slug || 'custom-ai';
}

export function formatProviderFallbackName(providerId: string): string {
  return providerId
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function resolveProviderMeta(
  providerId: ProviderId,
  configs?: Record<string, ProviderConfig>,
): ProviderMeta {
  const builtIn = PROVIDERS[providerId];
  const cfg = configs?.[providerId];

  if (builtIn) {
    if (cfg?.displayName || cfg?.color || cfg?.vendor) {
      const color = cfg.color && /^#[0-9A-Fa-f]{6}$/.test(cfg.color) ? cfg.color : builtIn.color;
      return {
        ...builtIn,
        name: cfg.displayName || builtIn.name,
        vendor: cfg.vendor ?? builtIn.vendor,
        color,
        lightBg: hexToRgba(color, 0.12),
      };
    }
    return builtIn;
  }

  const color = cfg?.color && /^#[0-9A-Fa-f]{6}$/.test(cfg.color) ? cfg.color : '#64748B';
  return {
    id: providerId,
    name: cfg?.displayName || formatProviderFallbackName(providerId),
    vendor: cfg?.vendor || 'Custom AI',
    color,
    lightBg: hexToRgba(color, 0.12),
    defaultPlan: cfg?.planName || 'Pay-as-you-go',
    defaultSubscriptionUsd: cfg?.monthlySubscriptionUsd ?? 0,
    defaultBudgetUsd: cfg?.monthlyBudgetUsd ?? 25,
    defaultBillingCycleDay: cfg?.billingCycleDay ?? 1,
    isCustom: true,
  };
}

export function buildProviderMetaMap(
  configs: Record<string, ProviderConfig>,
  extraIds: string[] = [],
): Record<string, ProviderMeta> {
  const map: Record<string, ProviderMeta> = {};
  const ids = new Set<string>([...PROVIDER_IDS, ...Object.keys(configs), ...extraIds]);
  for (const id of ids) {
    map[id] = resolveProviderMeta(id, configs);
  }
  return map;
}

export function getActiveProviderIds(configs: Record<string, ProviderConfig>): ProviderId[] {
  const builtInActive = PROVIDER_IDS.filter((id) => configs[id]?.enabled !== false);
  const customActive = Object.keys(configs).filter(
    (id) => !PROVIDER_IDS.includes(id as BuiltInProviderId) && configs[id]?.enabled !== false,
  );
  return [...builtInActive, ...customActive];
}

export function getHiddenBuiltInProviderIds(
  configs: Record<string, ProviderConfig>,
): BuiltInProviderId[] {
  return PROVIDER_IDS.filter((id) => configs[id]?.enabled === false);
}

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
