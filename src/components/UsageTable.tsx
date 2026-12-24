import { Trash2 } from 'lucide-react';
import type { ProviderMeta, UsageEntry } from '../types/usage';
import { formatCurrency, formatNumber, formatTokens, resolveProviderMeta } from '../utils/pricing';

interface UsageTableProps {
  entries: UsageEntry[];
  providerMetaMap?: Record<string, ProviderMeta>;
  onDeleteEntry: (entryId: string) => void;
  compact?: boolean;
  emptyAction?: () => void;
}

export function UsageTable({
  entries,
  providerMetaMap,
  onDeleteEntry,
  compact = false,
  emptyAction,
}: UsageTableProps) {
  if (entries.length === 0) {
    return (
      <div className="py-12 px-6 text-center">
        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
          No usage logs match this view
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Log an API session or import a CSV export to start tracking spend.
        </p>
        {emptyAction && (
          <button
            type="button"
            onClick={emptyAction}
            className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 dark:hover:bg-slate-200 transition-colors cursor-pointer"
          >
            Log first entry
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <th className="py-2.5 pl-5 pr-3 whitespace-nowrap">Date</th>
            <th className="py-2.5 px-3 whitespace-nowrap">Provider</th>
            <th className="py-2.5 px-3 whitespace-nowrap">Model</th>
            {!compact && <th className="py-2.5 px-3 whitespace-nowrap">Project</th>}
            <th className="py-2.5 px-3 text-right whitespace-nowrap">Input / Output</th>
            <th className="py-2.5 px-3 text-right whitespace-nowrap">Requests</th>
            <th className="py-2.5 px-3 text-right whitespace-nowrap">Cost</th>
            <th className="py-2.5 pl-2 pr-5 text-right whitespace-nowrap">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
          {entries.map((entry) => {
            const meta = providerMetaMap?.[entry.providerId] ?? resolveProviderMeta(entry.providerId);
            return (
              <tr
                key={entry.id}
                className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
              >
                <td className="py-3 pl-5 pr-3 font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                  {entry.date}
                </td>
                <td className="py-3 px-3 whitespace-nowrap font-medium text-slate-900 dark:text-slate-100">
                  {meta.name}
                </td>
                <td className="py-3 px-3 whitespace-nowrap">
                  <span className="font-mono text-slate-700 dark:text-slate-200">
                    {entry.model}
                  </span>
                  {compact && entry.project && (
                    <span className="text-slate-400 dark:text-slate-500 ml-2">
                      · {entry.project}
                    </span>
                  )}
                </td>
                {!compact && (
                  <td className="py-3 px-3 text-slate-600 dark:text-slate-300 max-w-[180px] truncate">
                    {entry.project || '—'}
                    {entry.notes ? (
                      <span className="block text-[11px] text-slate-400 dark:text-slate-500 truncate">
                        {entry.notes}
                      </span>
                    ) : null}
                  </td>
                )}
                <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  {formatTokens(entry.inputTokens)} / {formatTokens(entry.outputTokens)}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  {formatNumber(entry.requests)}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                  {formatCurrency(entry.costUsd)}
                </td>
                <td className="py-3 pl-2 pr-5 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => onDeleteEntry(entry.id)}
                    aria-label={`Delete ${meta.name} ${entry.model} entry from ${entry.date}`}
                    className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
