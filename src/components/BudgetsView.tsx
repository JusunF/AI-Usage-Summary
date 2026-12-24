import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, CheckCircle2, Plus, Settings2 } from 'lucide-react';
import type { ProviderConfig, ProviderRollup } from '../types/usage';
import { classifyBudgetStatus, getBudgetStatusLabel } from '../utils/analytics';
import { formatCurrency } from '../utils/pricing';
import { validateOverallBudget } from '../utils/validation';

interface BudgetsViewProps {
  overallBudgetUsd: number;
  totalCombinedSpendUsd: number;
  totalSubscriptionUsd: number;
  totalApiSpendUsd: number;
  rollups: ProviderRollup[];
  onSaveOverallBudget: (budgetUsd: number) => Promise<void>;
  onEditProvider: (config: ProviderConfig) => void;
  onOpenAddProvider: () => void;
}

export function BudgetsView({
  overallBudgetUsd,
  totalCombinedSpendUsd,
  totalSubscriptionUsd,
  totalApiSpendUsd,
  rollups,
  onSaveOverallBudget,
  onEditProvider,
  onOpenAddProvider,
}: BudgetsViewProps) {
  const [draftBudget, setDraftBudget] = useState(String(overallBudgetUsd));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDraftBudget(String(overallBudgetUsd));
  }, [overallBudgetUsd]);

  const overallStatus = classifyBudgetStatus(totalCombinedSpendUsd, overallBudgetUsd);
  const overallPct =
    overallBudgetUsd > 0 ? Math.min(100, (totalCombinedSpendUsd / overallBudgetUsd) * 100) : 0;
  const remaining = overallBudgetUsd - totalCombinedSpendUsd;
  const StatusIcon = overallStatus === 'nominal' ? CheckCircle2 : AlertTriangle;

  const handleSaveBudget = async (e: FormEvent) => {
    e.preventDefault();
    const numeric = draftBudget.trim() === '' ? NaN : Number(draftBudget);
    const errMsg = validateOverallBudget(numeric);
    if (errMsg) {
      setError(errMsg);
      return;
    }
    setError(null);
    setSaving(true);
    setSavedNotice(false);
    try {
      await onSaveOverallBudget(numeric);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save budget.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Combined monthly cap */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
          <div className="space-y-3 flex-1">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Overall monthly AI budget
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Combined limit covering recurring subscriptions and pay-as-you-go API spend.
              </p>
            </div>

            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="text-3xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {formatCurrency(totalCombinedSpendUsd)}
              </span>
              <span className="text-sm text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                of {formatCurrency(overallBudgetUsd, false)} cap
              </span>
            </div>

            <div className="h-2.5 w-full max-w-xl bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-200"
                style={{
                  width: `${overallPct}%`,
                  backgroundColor:
                    overallStatus === 'exceeded'
                      ? '#DC2626'
                      : overallStatus === 'warning'
                        ? '#D97706'
                        : '#2563EB',
                }}
              />
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
              <span
                className={`inline-flex items-center gap-1.5 font-medium ${
                  overallStatus === 'exceeded'
                    ? 'text-red-700 dark:text-red-400'
                    : overallStatus === 'warning'
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                <StatusIcon className="w-3.5 h-3.5" />
                {getBudgetStatusLabel(overallStatus)}
              </span>
              <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {remaining >= 0
                  ? `${formatCurrency(remaining)} remaining`
                  : `${formatCurrency(Math.abs(remaining))} over cap`}
              </span>
              <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                Plans {formatCurrency(totalSubscriptionUsd)} · API {formatCurrency(totalApiSpendUsd)}
              </span>
            </div>
          </div>

          <form onSubmit={handleSaveBudget} className="w-full lg:w-72 space-y-2.5 shrink-0" noValidate>
            <label
              htmlFor="overall-budget-input"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Adjust overall monthly cap (USD)
            </label>
            <div className="flex items-center gap-2">
              <input
                id="overall-budget-input"
                type="number"
                min="1"
                step="1"
                value={draftBudget}
                onChange={(e) => setDraftBudget(e.target.value)}
                className="flex-1 h-10 px-3 text-sm font-mono tabular-nums bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
              <button
                type="submit"
                disabled={saving}
                className="h-10 px-4 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 dark:hover:bg-slate-200 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save cap'}
              </button>
            </div>
            {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
            {savedNotice && (
              <p className="text-xs text-emerald-700 dark:text-emerald-400">
                Monthly budget cap updated.
              </p>
            )}
          </form>
        </div>
      </section>

      {/* Per-provider caps & recurring subscriptions table */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Provider plans & caps
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Track fixed monthly subscriptions alongside variable API usage limits.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAddProvider}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add AI
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <th className="py-2.5 pl-5 pr-3 whitespace-nowrap">Provider</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Plan</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Fixed / mo</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">API spend</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Monthly cap</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                <th className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">
                  <span className="sr-only">Edit</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {rollups.map((item) => {
                const statusColor =
                  item.budgetStatus === 'exceeded'
                    ? 'text-red-700 dark:text-red-400 font-medium'
                    : item.budgetStatus === 'warning'
                      ? 'text-amber-700 dark:text-amber-400 font-medium'
                      : 'text-emerald-700 dark:text-emerald-400 font-medium';
                return (
                  <tr
                    key={item.providerId}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 pl-5 pr-3 whitespace-nowrap">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {item.meta.name}
                      </span>
                      <span className="text-slate-400 dark:text-slate-500 ml-1.5">
                        · Day {item.config.billingCycleDay}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {item.config.planName}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">
                      {formatCurrency(item.subscriptionCostUsd)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">
                      {formatCurrency(item.apiCostUsd)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 font-semibold whitespace-nowrap">
                      {item.config.monthlyBudgetUsd > 0
                        ? formatCurrency(item.config.monthlyBudgetUsd, false)
                        : '—'}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className={statusColor}>
                        {getBudgetStatusLabel(item.budgetStatus)}
                      </span>
                      {item.config.monthlyBudgetUsd > 0 && (
                        <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums ml-1.5">
                          ({Math.round(item.budgetUtilizationPct)}%)
                        </span>
                      )}
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onEditProvider(item.config)}
                        aria-label={`Edit ${item.meta.name} budget and plan`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Settings2 className="w-3.5 h-3.5" />
                        Edit
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
