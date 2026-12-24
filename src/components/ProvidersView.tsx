import { useState } from 'react';
import { Plus, Settings2, Trash2 } from 'lucide-react';
import type { ProviderConfig, ProviderId, ProviderRollup } from '../types/usage';
import { getBudgetStatusLabel } from '../utils/analytics';
import { formatCurrency, formatNumber, formatTokens } from '../utils/pricing';

interface ProvidersViewProps {
  rollups: ProviderRollup[];
  hiddenBuiltInCount: number;
  onEditProvider: (config: ProviderConfig) => void;
  onLogForProvider: (providerId: ProviderId) => void;
  onOpenAddProvider: () => void;
  onRemoveProvider: (providerId: ProviderId) => Promise<void>;
}

export function ProvidersView({
  rollups,
  hiddenBuiltInCount,
  onEditProvider,
  onLogForProvider,
  onOpenAddProvider,
  onRemoveProvider,
}: ProvidersViewProps) {
  const [confirmRemoveId, setConfirmRemoveId] = useState<ProviderId | null>(null);
  const [removingId, setRemovingId] = useState<ProviderId | null>(null);

  const handleConfirmRemove = async (providerId: ProviderId) => {
    setRemovingId(providerId);
    try {
      await onRemoveProvider(providerId);
      setConfirmRemoveId(null);
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Connected AI services
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Add the AIs you use, remove ones you don&apos;t, and track plans and caps per vendor.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAddProvider}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 dark:hover:bg-slate-200 transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add AI{hiddenBuiltInCount > 0 ? ` (${hiddenBuiltInCount} hidden)` : ''}</span>
        </button>
      </div>

      {rollups.length === 0 ? (
        <div className="bg-white dark:bg-[#111827] border border-dashed border-slate-300 dark:border-slate-700 rounded-xl py-12 px-6 text-center">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            No AI services selected yet
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Add a popular provider or create a custom AI entry to start tracking usage.
          </p>
          <button
            type="button"
            onClick={onOpenAddProvider}
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 dark:hover:bg-slate-200 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add your first AI
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {rollups.map((item) => {
            const pct = Math.min(100, item.budgetUtilizationPct);
            const inputShare =
              item.totalTokens > 0 ? Math.round((item.inputTokens / item.totalTokens) * 100) : 0;
            const statusColor =
              item.budgetStatus === 'exceeded'
                ? 'text-red-700 dark:text-red-400'
                : item.budgetStatus === 'warning'
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-slate-600 dark:text-slate-400';
            const isConfirming = confirmRemoveId === item.providerId;

            return (
              <article
                key={item.providerId}
                className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-3 h-3 rounded-[2px] shrink-0"
                          style={{ backgroundColor: item.meta.color }}
                          aria-hidden="true"
                        />
                        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {item.meta.name}
                        </h3>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {item.meta.vendor} · {item.config.planName} · Resets day{' '}
                        {item.config.billingCycleDay}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {formatCurrency(item.totalSpendUsd)}
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {formatCurrency(item.apiCostUsd)} API +{' '}
                        {formatCurrency(item.subscriptionCostUsd)} plan
                      </p>
                    </div>
                  </div>

                  {/* Budget progress bar */}
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className={`font-medium ${statusColor}`}>
                        {getBudgetStatusLabel(item.budgetStatus)}
                      </span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {item.config.monthlyBudgetUsd > 0
                          ? `${Math.round(item.budgetUtilizationPct)}% of ${formatCurrency(item.config.monthlyBudgetUsd, false)}`
                          : 'Unlimited'}
                      </span>
                    </div>
                    <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-200"
                        style={{
                          width: `${item.config.monthlyBudgetUsd > 0 ? pct : 0}%`,
                          backgroundColor:
                            item.budgetStatus === 'exceeded'
                              ? '#DC2626'
                              : item.budgetStatus === 'warning'
                                ? '#D97706'
                                : item.meta.color,
                        }}
                      />
                    </div>
                  </div>

                  {/* Summary stats inline */}
                  <div className="grid grid-cols-3 gap-3 py-3 border-y border-slate-100 dark:border-slate-800 text-xs">
                    <div>
                      <p className="text-slate-500 dark:text-slate-400">Tokens</p>
                      <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                        {formatTokens(item.totalTokens)}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500 dark:text-slate-400">Requests</p>
                      <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                        {formatNumber(item.requests)}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500 dark:text-slate-400">In / Out split</p>
                      <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                        {item.totalTokens > 0 ? `${inputShare}% / ${100 - inputShare}%` : '—'}
                      </p>
                    </div>
                  </div>

                  {/* Top models */}
                  <div>
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                      Model breakdown
                    </p>
                    {item.models.length === 0 ? (
                      <p className="text-xs text-slate-400 dark:text-slate-500">
                        No API sessions logged for {item.meta.name} yet.
                      </p>
                    ) : (
                      <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
                        {item.models.slice(0, 4).map((m) => (
                          <li
                            key={m.model}
                            className="flex items-center justify-between gap-2 py-1.5 text-xs"
                          >
                            <span className="font-mono text-slate-700 dark:text-slate-200 truncate">
                              {m.model}
                            </span>
                            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                              {formatTokens(m.totalTokens)} ·{' '}
                              <span className="text-slate-900 dark:text-slate-100 font-medium">
                                {formatCurrency(m.costUsd)}
                              </span>
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onEditProvider(item.config)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Settings2 className="w-3.5 h-3.5" />
                      Edit plan & cap
                    </button>
                    <button
                      type="button"
                      onClick={() => onLogForProvider(item.providerId)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Log usage
                    </button>
                  </div>

                  {isConfirming ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={removingId === item.providerId}
                        onClick={() => void handleConfirmRemove(item.providerId)}
                        className="px-2.5 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-md cursor-pointer disabled:opacity-60 whitespace-nowrap"
                      >
                        {removingId === item.providerId ? 'Removing...' : 'Confirm'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveId(null)}
                        className="px-2 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmRemoveId(item.providerId)}
                      aria-label={`Remove ${item.meta.name}`}
                      className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
