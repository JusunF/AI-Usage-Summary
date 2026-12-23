import type { ProviderId, ProviderRollup } from '../types/usage';
import { getBudgetStatusLabel } from '../utils/analytics';
import { formatCurrency, formatTokens } from '../utils/pricing';

interface ProviderBreakdownProps {
  rollups: ProviderRollup[];
  activeProviderFilter: ProviderId | 'all';
  onSelectProvider: (providerId: ProviderId | 'all') => void;
}

export function ProviderBreakdown({
  rollups,
  activeProviderFilter,
  onSelectProvider,
}: ProviderBreakdownProps) {
  return (
    <section className="h-full bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 flex flex-col">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Provider breakdown
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            API usage plus monthly plan fees
          </p>
        </div>
        {activeProviderFilter !== 'all' && (
          <button
            type="button"
            onClick={() => onSelectProvider('all')}
            className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
          >
            Show all
          </button>
        )}
      </div>

      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {rollups.map((item) => {
          const isSelected = activeProviderFilter === item.providerId;
          const pct = Math.min(100, item.budgetUtilizationPct);
          const barColor =
            item.budgetStatus === 'exceeded'
              ? '#DC2626'
              : item.budgetStatus === 'warning'
                ? '#D97706'
                : item.meta.color;

          return (
            <button
              key={item.providerId}
              type="button"
              onClick={() =>
                onSelectProvider(isSelected ? 'all' : item.providerId)
              }
              className={`w-full text-left py-3.5 first:pt-0 last:pb-0 transition-opacity cursor-pointer ${
                activeProviderFilter !== 'all' && !isSelected
                  ? 'opacity-45 hover:opacity-80'
                  : 'opacity-100'
              }`}
            >
              <div className="flex items-baseline justify-between gap-2 mb-1.5">
                <div className="min-w-0 flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                    style={{ backgroundColor: item.meta.color }}
                    aria-hidden="true"
                  />
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {item.meta.name}
                  </span>
                  {item.meta.vendor.toLowerCase() !== item.meta.name.toLowerCase() && (
                    <span className="text-xs text-slate-500 dark:text-slate-400 truncate hidden sm:inline">
                      {item.meta.vendor}
                    </span>
                  )}
                </div>
                <span className="text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 shrink-0">
                  {formatCurrency(item.totalSpendUsd)}
                </span>
              </div>

              <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mb-1.5">
                <div
                  className="h-full rounded-full transition-all duration-200"
                  style={{
                    width: `${item.config.monthlyBudgetUsd > 0 ? pct : Math.min(100, item.shareOfTotalSpendPct)}%`,
                    backgroundColor: barColor,
                  }}
                />
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                <span className="truncate">
                  {formatTokens(item.totalTokens)} tok · {item.requests} req
                </span>
                <span
                  className={`shrink-0 font-sans ${
                    item.budgetStatus === 'exceeded'
                      ? 'text-red-700 dark:text-red-400 font-medium'
                      : item.budgetStatus === 'warning'
                        ? 'text-amber-700 dark:text-amber-400 font-medium'
                        : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {item.config.monthlyBudgetUsd > 0
                    ? `${Math.round(item.budgetUtilizationPct)}% of ${formatCurrency(item.config.monthlyBudgetUsd, false)}`
                    : getBudgetStatusLabel(item.budgetStatus)}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
