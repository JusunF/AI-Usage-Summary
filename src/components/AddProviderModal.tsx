import { useEffect, useState, type FormEvent } from 'react';
import { Plus, RotateCcw, X } from 'lucide-react';
import type { BuiltInProviderId, ProviderConfig, ProviderId } from '../types/usage';
import {
  POPULAR_AI_PRESETS,
  PROVIDER_COLOR_SWATCHES,
  PROVIDERS,
  slugifyProviderId,
  type ProviderPreset,
} from '../utils/pricing';
import { BLUEPRINT_LIMITS, validateProviderConfig } from '../utils/validation';

interface AddProviderModalProps {
  open: boolean;
  onClose: () => void;
  existingProviderIds: ProviderId[];
  hiddenBuiltInIds: BuiltInProviderId[];
  onAddProvider: (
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
  ) => Promise<void>;
  onRestoreBuiltIn: (providerId: BuiltInProviderId) => Promise<void>;
}

export function AddProviderModal({
  open,
  onClose,
  existingProviderIds,
  hiddenBuiltInIds,
  onAddProvider,
  onRestoreBuiltIn,
}: AddProviderModalProps) {
  const [name, setName] = useState('');
  const [vendor, setVendor] = useState('');
  const [color, setColor] = useState(PROVIDER_COLOR_SWATCHES[4]);
  const [planName, setPlanName] = useState('Pay-as-you-go');
  const [subscription, setSubscription] = useState('0');
  const [budget, setBudget] = useState('25');
  const [billingDay, setBillingDay] = useState('1');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName('');
    setVendor('');
    setColor(PROVIDER_COLOR_SWATCHES[4]);
    setPlanName('Pay-as-you-go');
    setSubscription('0');
    setBudget('25');
    setBillingDay('1');
    setErrors({});
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const existingSet = new Set(existingProviderIds);
  const availablePresets = POPULAR_AI_PRESETS.filter((p) => !existingSet.has(p.id));
  const computedId = name.trim() ? slugifyProviderId(name) : '';

  const applyPreset = (preset: ProviderPreset) => {
    setName(preset.name);
    setVendor(preset.vendor);
    setColor(preset.color);
    setPlanName(preset.planName);
    setSubscription(String(preset.monthlySubscriptionUsd));
    setBudget(String(preset.monthlyBudgetUsd));
    setErrors({});
  };

  const handleRestore = async (id: BuiltInProviderId) => {
    setRestoringId(id);
    setErrors({});
    try {
      await onRestoreBuiltIn(id);
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'Unable to restore provider.' });
    } finally {
      setRestoringId(null);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const providerId = slugifyProviderId(name);
    if (!name.trim()) {
      setErrors({ displayName: 'AI name is required.' });
      return;
    }
    if (existingSet.has(providerId)) {
      setErrors({ displayName: `"${name.trim()}" is already in your active AI list.` });
      return;
    }

    const candidate = {
      providerId,
      displayName: name.trim(),
      vendor: vendor.trim() || 'Custom AI',
      color,
      planName,
      monthlySubscriptionUsd: subscription.trim() === '' ? NaN : Number(subscription),
      monthlyBudgetUsd: budget.trim() === '' ? NaN : Number(budget),
      billingCycleDay: billingDay.trim() === '' ? NaN : Number(billingDay),
      isCustom: !PROVIDERS[providerId],
      enabled: true,
    };

    const result = validateProviderConfig(candidate);
    if (!result.valid || !result.sanitized) {
      setErrors(result.errors);
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      await onAddProvider(result.sanitized);
      onClose();
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'Unable to add provider.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-provider-title"
        className="relative z-10 w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2
              id="add-provider-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Add or restore AI service
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Customize your dashboard with any AI provider, tool, or local model.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 -mr-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {hiddenBuiltInIds.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Restore removed built-in AI
              </p>
              <div className="flex flex-wrap gap-2">
                {hiddenBuiltInIds.map((pid) => {
                  const meta = PROVIDERS[pid];
                  return (
                    <button
                      key={pid}
                      type="button"
                      disabled={restoringId === pid}
                      onClick={() => void handleRestore(pid)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                    >
                      <span
                        className="w-2 h-2 rounded-[2px] shrink-0"
                        style={{ backgroundColor: meta.color }}
                        aria-hidden="true"
                      />
                      <span>{meta.name}</span>
                      <RotateCcw className="w-3 h-3 text-slate-400" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {availablePresets.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Quick-add popular AI
              </p>
              <div className="flex flex-wrap gap-2">
                {availablePresets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:border-slate-400 dark:hover:border-slate-500 cursor-pointer transition-colors"
                  >
                    <span
                      className="w-2 h-2 rounded-[2px] shrink-0"
                      style={{ backgroundColor: preset.color }}
                      aria-hidden="true"
                    />
                    <span>{preset.name}</span>
                    <Plus className="w-3 h-3 text-slate-400" />
                  </button>
                ))}
              </div>
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800"
            noValidate
          >
            {errors.form && (
              <div className="p-3 text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-lg">
                {errors.form}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="add-provider-name"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  AI name
                </label>
                <input
                  id="add-provider-name"
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.displayNameMaxLength}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Grok, Mistral, Cursor"
                  className="w-full h-10 px-3 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
                {errors.displayName ? (
                  <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                    {errors.displayName}
                  </p>
                ) : computedId ? (
                  <p className="mt-1 text-[11px] text-slate-400 font-mono">
                    ID: {computedId}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="add-provider-vendor"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Vendor (optional)
                </label>
                <input
                  id="add-provider-vendor"
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.vendorMaxLength}
                  value={vendor}
                  onChange={(e) => setVendor(e.target.value)}
                  placeholder="e.g. xAI, Local, Anysphere"
                  className="w-full h-10 px-3 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                Chart accent color
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {PROVIDER_COLOR_SWATCHES.map((swatch) => {
                  const active = color.toLowerCase() === swatch.toLowerCase();
                  return (
                    <button
                      key={swatch}
                      type="button"
                      onClick={() => setColor(swatch)}
                      aria-label={`Select color ${swatch}`}
                      aria-pressed={active}
                      className={`w-6 h-6 rounded-md cursor-pointer transition-transform ${
                        active
                          ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-slate-100 dark:ring-offset-[#111827] scale-105'
                          : 'hover:scale-105'
                      }`}
                      style={{ backgroundColor: swatch }}
                    />
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="add-provider-plan"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Plan label
              </label>
              <input
                id="add-provider-plan"
                type="text"
                maxLength={BLUEPRINT_LIMITS.planNameMaxLength}
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                placeholder="e.g. Pay-as-you-go, Pro Plan"
                className="w-full h-10 px-3 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
              {errors.planName && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.planName}</p>
              )}
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="add-provider-fee"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Monthly fee ($)
                </label>
                <input
                  id="add-provider-fee"
                  type="number"
                  min="0"
                  step="0.01"
                  value={subscription}
                  onChange={(e) => setSubscription(e.target.value)}
                  className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
                {errors.monthlySubscriptionUsd && (
                  <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                    {errors.monthlySubscriptionUsd}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="add-provider-cap"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Monthly cap ($)
                </label>
                <input
                  id="add-provider-cap"
                  type="number"
                  min="0"
                  step="1"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
                {errors.monthlyBudgetUsd && (
                  <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                    {errors.monthlyBudgetUsd}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="add-provider-day"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Reset day
                </label>
                <input
                  id="add-provider-day"
                  type="number"
                  min="1"
                  max="28"
                  step="1"
                  value={billingDay}
                  onChange={(e) => setBillingDay(e.target.value)}
                  className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
                {errors.billingCycleDay && (
                  <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                    {errors.billingCycleDay}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 dark:hover:bg-slate-200 transition-colors cursor-pointer disabled:opacity-60"
              >
                <Plus className="w-3.5 h-3.5" />
                {saving ? 'Adding...' : 'Add AI'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
