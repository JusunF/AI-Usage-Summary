import { Download, Search, Upload } from 'lucide-react';
import type { ProviderId, ProviderMeta, TimeframeKey, UsageEntry } from '../types/usage';
import { exportUsageToCsv } from '../utils/analytics';
import { formatCurrency, formatTokens, PROVIDER_IDS, resolveProviderMeta } from '../utils/pricing';
import { UsageTable } from './UsageTable';

interface UsageLogViewProps {
  entries: UsageEntry[];
  activeProviderIds: ProviderId[];
  providerMetaMap: Record<string, ProviderMeta>;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  providerFilter: ProviderId | 'all';
  onChangeProviderFilter: (pid: ProviderId | 'all') => void;
  timeframe: TimeframeKey;
  onChangeTimeframe: (tf: TimeframeKey) => void;
  onDeleteEntry: (id: string) => void;
  onOpenImport: () => void;
  onOpenLogModal: () => void;
}

export function UsageLogView({
  entries,
  activeProviderIds = PROVIDER_IDS,
  providerMetaMap,
  searchQuery,
  onSearchChange,
  providerFilter,
  onChangeProviderFilter,
  timeframe,
  onChangeTimeframe,
  onDeleteEntry,
  onOpenImport,
  onOpenLogModal,
}: UsageLogViewProps) {
  const totalCost = entries.reduce((sum, e) => sum + e.costUsd, 0);
  const totalTokens = entries.reduce((sum, e) => sum + e.inputTokens + e.outputTokens, 0);

  const handleExportCsv = () => {
    const csv = exportUsageToCsv(entries);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tokenledger-usage-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <label htmlFor="usage-search" className="sr-only">
              Search usage logs
            </label>
            <input
              id="usage-search"
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search model, project, or notes..."
              className="w-full h-10 pl-9 pr-3 text-sm bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 rounded-lg"
            />
          </div>

          <label htmlFor="log-filter-provider" className="sr-only">
            Filter by provider
          </label>
          <select
            id="log-filter-provider"
            value={providerFilter}
            onChange={(e) => onChangeProviderFilter(e.target.value as ProviderId | 'all')}
            className="h-10 px-3 text-xs font-medium bg-white dark:bg-[#111827] text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-800 rounded-lg"
          >
            <option value="all">All providers</option>
            {activeProviderIds.map((pid) => (
              <option key={pid} value={pid}>
                {providerMetaMap[pid]?.name ?? resolveProviderMeta(pid).name}
              </option>
            ))}
          </select>

          <label htmlFor="log-filter-timeframe" className="sr-only">
            Filter by timeframe
          </label>
          <select
            id="log-filter-timeframe"
            value={timeframe}
            onChange={(e) => onChangeTimeframe(e.target.value as TimeframeKey)}
            className="h-10 px-3 text-xs font-medium bg-white dark:bg-[#111827] text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-800 rounded-lg"
          >
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
            <option value="all">All time</option>
          </select>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenImport}
            className="inline-flex items-center gap-1.5 h-10 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Import CSV
          </button>
          <button
            type="button"
            disabled={entries.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 h-10 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-medium text-slate-900 dark:text-slate-100">
            {entries.length} {entries.length === 1 ? 'entry' : 'entries'}
          </span>
          <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {formatTokens(totalTokens)} tokens ·{' '}
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {formatCurrency(totalCost)}
            </span>{' '}
            API spend
          </span>
        </div>

        <UsageTable
          entries={entries}
          providerMetaMap={providerMetaMap}
          onDeleteEntry={onDeleteEntry}
          emptyAction={onOpenLogModal}
        />
      </section>
    </div>
  );
}
