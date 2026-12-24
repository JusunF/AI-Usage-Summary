import { AlertTriangle, ArrowRight, CheckCircle2, Plus } from 'lucide-react';
import type {
  DailySeriesPoint,
  DashboardSummary,
  ProviderId,
  ProviderMeta,
  ProviderRollup,
  TimeframeKey,
  UsageEntry,
} from '../types/usage';
import { getBudgetStatusLabel } from '../utils/analytics';
import { formatCurrency, formatNumber, formatTokens } from '../utils/pricing';
import { UsageChart } from './UsageChart';
import { ProviderBreakdown } from './ProviderBreakdown';
import { UsageTable } from './UsageTable';

interface OverviewViewProps {
  summary: DashboardSummary;
  series: DailySeriesPoint[];
  rollups: ProviderRollup[];
  recentEntries: UsageEntry[];
  activeProviderIds: ProviderId[];
  providerMetaMap: Record<string, ProviderMeta>;
  timeframe: TimeframeKey;
  onChangeTimeframe: (tf: TimeframeKey) => void;
  providerFilter: ProviderId | 'all';
  onChangeProviderFilter: (pid: ProviderId | 'all') => void;
  onDeleteEntry: (id: string) => void;
  onOpenLogModal: () => void;
  onOpenAddProvider: () => void;
  onNavigateToLog: () => void;
}

const TIMEFRAMES: { key: TimeframeKey; label: string }[] = [
  { key: '7d', label: '7 days' },
  { key: '30d', label: '30 days' },
  { key: '90d', label: '90 days' },
  { key: 'all', label: 'All time' },
];

export function OverviewView({
  summary,
  series,
  rollups,
  recentEntries,
  activeProviderIds,
  providerMetaMap,
  timeframe,
  onChangeTimeframe,
  providerFilter,
  onChangeProviderFilter,
  onDeleteEntry,
  onOpenLogModal,
  onOpenAddProvider,
  onNavigateToLog,
}: OverviewViewProps) {
  const statusColor =
    summary.overallBudgetStatus === 'exceeded'
      ? 'text-red-700 dark:text-red-400'
      : summary.overallBudgetStatus === 'warning'
        ? 'text-amber-700 dark:text-amber-400'
        : 'text-emerald-700 dark:text-emerald-400';

  const StatusIcon =
    summary.overallBudgetStatus === 'nominal' ? CheckCircle2 : AlertTriangle;

  const quickProviders: Array<ProviderId | 'all'> = ['all', ...activeProviderIds];

  return (
    <div className="space-y-6">
      {/* Filter toolbar */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 min-w-0">
        <div
          role="group"
          aria-label="Filter by provider"
          className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-lg overflow-x-auto w-full md:w-auto max-w-full"
        >
          {quickProviders.map((pid) => {
            const active = providerFilter === pid;
            const label = pid === 'all' ? 'All AI' : providerMetaMap[pid]?.name ?? pid;
            return (
              <button
                key={pid}
                type="button"
                onClick={() => onChangeProviderFilter(pid)}
                aria-pressed={active}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={onOpenAddProvider}
            aria-label="Add or manage AI providers"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-white/70 dark:hover:bg-slate-900/70 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>
        </div>

        <div
          role="group"
          aria-label="Select timeframe"
          className="inline-flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-lg self-start md:self-auto"
        >
          {TIMEFRAMES.map((tf) => {
            const active = timeframe === tf.key;
            return (
              <button
                key={tf.key}
                type="button"
                onClick={() => onChangeTimeframe(tf.key)}
                aria-pressed={active}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {tf.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Unified 4-column KPI strip (single surface, hairline dividers) */}
      <section
        aria-label="Key usage metrics"
        className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800"
      >
        <div className="p-5 sm:p-6">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total spend
          </p>
          <p className="mt-2 text-2xl sm:text-[28px] font-semibold tracking-tight font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatCurrency(summary.totalCombinedSpendUsd)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            API {formatCurrency(summary.totalApiSpendUsd)} · Plans{' '}
            {formatCurrency(summary.totalSubscriptionUsd)}
          </p>
        </div>

        <div className="p-5 sm:p-6">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total tokens
          </p>
          <p className="mt-2 text-2xl sm:text-[28px] font-semibold tracking-tight font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatTokens(summary.totalTokens)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            In {formatTokens(summary.totalInputTokens)} · Out{' '}
            {formatTokens(summary.totalOutputTokens)}
          </p>
        </div>

        <div className="p-5 sm:p-6 sm:border-t xl:border-t-0 border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Requests logged
          </p>
          <p className="mt-2 text-2xl sm:text-[28px] font-semibold tracking-tight font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatNumber(summary.totalRequests)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
            {summary.activeProvidersCount} active ·{' '}
            {formatCurrency(summary.averageCostPer1kTokens)}/1k tok
          </p>
        </div>

        <div className="p-5 sm:p-6 sm:border-t xl:border-t-0 border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Budget utilization
          </p>
          <p className="mt-2 text-2xl sm:text-[28px] font-semibold tracking-tight font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {summary.overallBudgetUsd > 0
              ? `${Math.round(summary.overallUtilizationPct)}%`
              : '—'}
          </p>
          <p className={`mt-1.5 text-xs font-medium flex items-center gap-1.5 ${statusColor}`}>
            <StatusIcon className="w-3.5 h-3.5 shrink-0" />
            <span>
              {getBudgetStatusLabel(summary.overallBudgetStatus)} ·{' '}
              <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 font-normal">
                {formatCurrency(summary.overallBudgetUsd, false)} cap
              </span>
            </span>
          </p>
        </div>
      </section>

      {/* Primary Chart + Provider Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 h-full">
          <UsageChart
            series={series}
            providerFilter={providerFilter}
            providerIds={activeProviderIds}
            providerMetaMap={providerMetaMap}
          />
        </div>
        <div className="lg:col-span-4 h-full">
          <ProviderBreakdown
            rollups={rollups}
            activeProviderFilter={providerFilter}
            onSelectProvider={onChangeProviderFilter}
          />
        </div>
      </div>

      {/* Recent usage activity */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Recent activity
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Latest logged sessions across your selected providers
            </p>
          </div>
          <button
            type="button"
            onClick={onNavigateToLog}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer whitespace-nowrap"
          >
            <span>View all</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <UsageTable
          entries={recentEntries.slice(0, 7)}
          providerMetaMap={providerMetaMap}
          onDeleteEntry={onDeleteEntry}
          compact
          emptyAction={onOpenLogModal}
        />
      </section>
    </div>
  );
}
