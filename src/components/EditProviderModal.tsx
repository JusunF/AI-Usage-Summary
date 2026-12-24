import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { ProviderConfig } from '../types/usage';
import { resolveProviderMeta } from '../utils/pricing';
import { BLUEPRINT_LIMITS, validateProviderConfig } from '../utils/validation';

interface EditProviderModalProps {
  config: ProviderConfig | null;
  onClose: () => void;
  onSave: (
    updated: Pick<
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
}

export function EditProviderModal({ config, onClose, onSave }: EditProviderModalProps) {
  const [planName, setPlanName] = useState('');
  const [subscription, setSubscription] = useState('0');
  const [budget, setBudget] = useState('0');
  const [billingDay, setBillingDay] = useState('1');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!config) return;
    setPlanName(config.planName);
    setSubscription(String(config.monthlySubscriptionUsd));
    setBudget(String(config.monthlyBudgetUsd));
    setBillingDay(String(config.billingCycleDay));
    setErrors({});
  }, [config]);

  useEffect(() => {
    if (!config) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [config, onClose]);

  if (!config) return null;

  const meta = resolveProviderMeta(config.providerId, { [config.providerId]: config });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const candidate = {
      providerId: config.providerId,
      planName,
      monthlySubscriptionUsd: subscription.trim() === '' ? NaN : Number(subscription),
      monthlyBudgetUsd: budget.trim() === '' ? NaN : Number(budget),
      billingCycleDay: billingDay.trim() === '' ? NaN : Number(billingDay),
      ...(config.isCustom !== undefined ? { isCustom: config.isCustom } : {}),
      ...(config.enabled !== undefined ? { enabled: config.enabled } : {}),
      ...(config.displayName !== undefined ? { displayName: config.displayName } : {}),
      ...(config.vendor !== undefined ? { vendor: config.vendor } : {}),
      ...(config.color !== undefined ? { color: config.color } : {}),
    };
    const result = validateProviderConfig(candidate);
    if (!result.valid || !result.sanitized) {
      setErrors(result.errors);
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      await onSave(result.sanitized);
      onClose();
    } catch (err) {
      setErrors({
        form: err instanceof Error ? err.message : 'Unable to save provider settings.',
      });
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
        aria-labelledby="edit-provider-title"
        className="relative z-10 w-full max-w-md bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2
              id="edit-provider-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Edit {meta.name} plan
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{meta.vendor}</p>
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4" noValidate>
          {errors.form && (
            <div className="p-3 text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-lg">
              {errors.form}
            </div>
          )}

          <div>
            <label
              htmlFor="provider-plan-name"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Plan name
            </label>
            <input
              id="provider-plan-name"
              type="text"
              maxLength={BLUEPRINT_LIMITS.planNameMaxLength}
              value={planName}
              onChange={(e) => setPlanName(e.target.value)}
              className="w-full h-10 px-3 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
            />
            {errors.planName && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.planName}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="provider-subscription"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Monthly fee (USD)
              </label>
              <input
                id="provider-subscription"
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
                htmlFor="provider-budget"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Monthly cap (USD)
              </label>
              <input
                id="provider-budget"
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
          </div>

          <div>
            <label
              htmlFor="provider-cycle-day"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Billing reset day (1–28)
            </label>
            <input
              id="provider-cycle-day"
              type="number"
              min="1"
              max="28"
              step="1"
              value={billingDay}
              onChange={(e) => setBillingDay(e.target.value)}
              className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
            />
            {errors.billingCycleDay && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                {errors.billingCycleDay}
              </p>
            )}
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
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 dark:hover:bg-slate-200 transition-colors cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
