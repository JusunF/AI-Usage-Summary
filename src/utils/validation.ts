import type { ProviderConfig, UsageEntryDraft } from '../types/usage';

/**
 * Validation constants synced verbatim with firebase-blueprint.json
 * and firestore.rules so client validation prevents rule rejections.
 */
export const BLUEPRINT_LIMITS = {
  idPattern: /^[a-zA-Z0-9_-]+$/,
  idMaxLength: 128,
  providerIdPattern: /^[a-z0-9][a-z0-9_-]{0,39}$/,
  providerIdMaxLength: 40,
  displayNameMinLength: 1,
  displayNameMaxLength: 40,
  vendorMaxLength: 40,
  hexColorPattern: /^#[0-9A-Fa-f]{6}$/,
  datePattern: /^\d{4}-\d{2}-\d{2}$/,
  modelMinLength: 1,
  modelMaxLength: 80,
  projectMaxLength: 60,
  notesMaxLength: 280,
  planNameMinLength: 1,
  planNameMaxLength: 60,
  maxTokens: 1_000_000_000,
  minRequests: 1,
  maxRequests: 10_000_000,
  maxCostUsd: 100_000,
  maxSubscriptionUsd: 50_000,
  maxProviderBudgetUsd: 100_000,
  minOverallBudgetUsd: 1,
  maxOverallBudgetUsd: 500_000,
  minBillingCycleDay: 1,
  maxBillingCycleDay: 28,
} as const;

export interface ValidationResult<T> {
  valid: boolean;
  errors: Record<string, string>;
  sanitized?: T;
}

export function validateUsageEntryDraft(draft: UsageEntryDraft): ValidationResult<UsageEntryDraft> {
  const errors: Record<string, string> = {};

  if (!BLUEPRINT_LIMITS.providerIdPattern.test(draft.providerId)) {
    errors.providerId = 'Select a valid AI provider.';
  }

  const model = draft.model.trim();
  if (model.length < BLUEPRINT_LIMITS.modelMinLength) {
    errors.model = 'Model name is required.';
  } else if (model.length > BLUEPRINT_LIMITS.modelMaxLength) {
    errors.model = `Model name must be ${BLUEPRINT_LIMITS.modelMaxLength} characters or fewer.`;
  }

  const date = draft.date.trim();
  if (!BLUEPRINT_LIMITS.datePattern.test(date)) {
    errors.date = 'Use YYYY-MM-DD date format.';
  }

  const project = draft.project.trim();
  if (project.length > BLUEPRINT_LIMITS.projectMaxLength) {
    errors.project = `Project label must be ${BLUEPRINT_LIMITS.projectMaxLength} characters or fewer.`;
  }

  if (!Number.isFinite(draft.inputTokens) || draft.inputTokens < 0 || draft.inputTokens > BLUEPRINT_LIMITS.maxTokens) {
    errors.inputTokens = 'Input tokens must be between 0 and 1,000,000,000.';
  }

  if (!Number.isFinite(draft.outputTokens) || draft.outputTokens < 0 || draft.outputTokens > BLUEPRINT_LIMITS.maxTokens) {
    errors.outputTokens = 'Output tokens must be between 0 and 1,000,000,000.';
  }

  if (
    !Number.isFinite(draft.requests) ||
    draft.requests < BLUEPRINT_LIMITS.minRequests ||
    draft.requests > BLUEPRINT_LIMITS.maxRequests
  ) {
    errors.requests = 'Requests must be at least 1.';
  }

  if (!Number.isFinite(draft.costUsd) || draft.costUsd < 0 || draft.costUsd > BLUEPRINT_LIMITS.maxCostUsd) {
    errors.costUsd = 'Cost must be between $0 and $100,000.';
  }

  const notes = draft.notes.trim();
  if (notes.length > BLUEPRINT_LIMITS.notesMaxLength) {
    errors.notes = `Notes must be ${BLUEPRINT_LIMITS.notesMaxLength} characters or fewer.`;
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: {},
    sanitized: {
      providerId: draft.providerId,
      model,
      date,
      project,
      inputTokens: Math.round(draft.inputTokens),
      outputTokens: Math.round(draft.outputTokens),
      requests: Math.round(draft.requests),
      costUsd: Math.round(draft.costUsd * 10000) / 10000,
      costOverridden: Boolean(draft.costOverridden),
      source: draft.source,
      notes,
    },
  };
}

export function validateProviderConfig(
  config: Pick<
    ProviderConfig,
    | 'providerId'
    | 'planName'
    | 'monthlySubscriptionUsd'
    | 'monthlyBudgetUsd'
    | 'billingCycleDay'
    | 'isCustom'
    | 'enabled'
    | 'displayName'
    | 'vendor'
    | 'color'
  >,
): ValidationResult<
  Pick<
    ProviderConfig,
    | 'providerId'
    | 'planName'
    | 'monthlySubscriptionUsd'
    | 'monthlyBudgetUsd'
    | 'billingCycleDay'
    | 'isCustom'
    | 'enabled'
    | 'displayName'
    | 'vendor'
    | 'color'
  >
> {
  const errors: Record<string, string> = {};

  if (!BLUEPRINT_LIMITS.providerIdPattern.test(config.providerId)) {
    errors.providerId = 'Provider ID must start with a letter/number and use lowercase letters, numbers, hyphens, or underscores.';
  }

  const planName = config.planName.trim();
  if (planName.length < BLUEPRINT_LIMITS.planNameMinLength) {
    errors.planName = 'Plan name is required.';
  } else if (planName.length > BLUEPRINT_LIMITS.planNameMaxLength) {
    errors.planName = `Plan name must be ${BLUEPRINT_LIMITS.planNameMaxLength} characters or fewer.`;
  }

  const displayName = config.displayName?.trim();
  if (displayName !== undefined && displayName.length > BLUEPRINT_LIMITS.displayNameMaxLength) {
    errors.displayName = `Display name must be ${BLUEPRINT_LIMITS.displayNameMaxLength} characters or fewer.`;
  } else if (config.isCustom && (!displayName || displayName.length < BLUEPRINT_LIMITS.displayNameMinLength)) {
    errors.displayName = 'AI name is required.';
  }

  const vendor = config.vendor?.trim();
  if (vendor !== undefined && vendor.length > BLUEPRINT_LIMITS.vendorMaxLength) {
    errors.vendor = `Vendor name must be ${BLUEPRINT_LIMITS.vendorMaxLength} characters or fewer.`;
  }

  const color = config.color?.trim();
  if (color !== undefined && !BLUEPRINT_LIMITS.hexColorPattern.test(color)) {
    errors.color = 'Choose a valid 6-digit hex color.';
  }

  if (
    !Number.isFinite(config.monthlySubscriptionUsd) ||
    config.monthlySubscriptionUsd < 0 ||
    config.monthlySubscriptionUsd > BLUEPRINT_LIMITS.maxSubscriptionUsd
  ) {
    errors.monthlySubscriptionUsd = 'Subscription cost must be $0 or more.';
  }

  if (
    !Number.isFinite(config.monthlyBudgetUsd) ||
    config.monthlyBudgetUsd < 0 ||
    config.monthlyBudgetUsd > BLUEPRINT_LIMITS.maxProviderBudgetUsd
  ) {
    errors.monthlyBudgetUsd = 'Monthly budget must be $0 or more.';
  }

  if (
    !Number.isFinite(config.billingCycleDay) ||
    config.billingCycleDay < BLUEPRINT_LIMITS.minBillingCycleDay ||
    config.billingCycleDay > BLUEPRINT_LIMITS.maxBillingCycleDay
  ) {
    errors.billingCycleDay = 'Billing day must be between 1 and 28.';
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: {},
    sanitized: {
      providerId: config.providerId,
      planName,
      monthlySubscriptionUsd: Math.round(config.monthlySubscriptionUsd * 100) / 100,
      monthlyBudgetUsd: Math.round(config.monthlyBudgetUsd * 100) / 100,
      billingCycleDay: Math.round(config.billingCycleDay),
      ...(config.isCustom !== undefined ? { isCustom: Boolean(config.isCustom) } : {}),
      ...(config.enabled !== undefined ? { enabled: Boolean(config.enabled) } : {}),
      ...(displayName ? { displayName } : {}),
      ...(vendor !== undefined ? { vendor } : {}),
      ...(color ? { color } : {}),
    },
  };
}

export function validateOverallBudget(value: number): string | null {
  if (!Number.isFinite(value) || value < BLUEPRINT_LIMITS.minOverallBudgetUsd || value > BLUEPRINT_LIMITS.maxOverallBudgetUsd) {
    return `Enter a budget between $${BLUEPRINT_LIMITS.minOverallBudgetUsd} and $${BLUEPRINT_LIMITS.maxOverallBudgetUsd.toLocaleString()}.`;
  }
  return null;
}
