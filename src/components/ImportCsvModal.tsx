import { useEffect, useMemo, useRef, useState } from 'react';
import { FileUp, X } from 'lucide-react';
import type { UsageEntryDraft } from '../types/usage';
import { SAMPLE_CSV_SNIPPET } from '../data/seedData';
import { parseUsageCsv } from '../utils/analytics';
import { formatCurrency, formatTokens, resolveProviderMeta } from '../utils/pricing';

interface ImportCsvModalProps {
  open: boolean;
  onClose: () => void;
  onImport: (drafts: UsageEntryDraft[]) => Promise<void>;
}

export function ImportCsvModal({ open, onClose, onImport }: ImportCsvModalProps) {
  const [csvText, setCsvText] = useState('');
  const [importing, setImporting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setCsvText('');
    setSubmitError(null);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const parsed = useMemo(() => {
    if (!csvText.trim()) return null;
    return parseUsageCsv(csvText);
  }, [csvText]);

  if (!open) return null;

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    setSubmitError(null);
  };

  const handleConfirmImport = async () => {
    if (!parsed || parsed.entries.length === 0) return;
    setImporting(true);
    setSubmitError(null);
    try {
      await onImport(parsed.entries);
      onClose();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to import CSV entries.');
    } finally {
      setImporting(false);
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
        aria-labelledby="import-csv-title"
        className="relative z-10 w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2
              id="import-csv-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Import usage CSV
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Upload or paste exports from Anthropic Console, OpenAI Usage, or Google AI Studio.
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

        <div className="p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => void handleFileChange(e.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <FileUp className="w-3.5 h-3.5" />
                Choose CSV file
              </button>
              <button
                type="button"
                onClick={() => {
                  setCsvText(SAMPLE_CSV_SNIPPET);
                  setSubmitError(null);
                }}
                className="px-3 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Load sample CSV
              </button>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
              Required columns: date, model
            </span>
          </div>

          <div>
            <label htmlFor="csv-textarea" className="sr-only">
              Paste CSV rows
            </label>
            <textarea
              id="csv-textarea"
              rows={6}
              value={csvText}
              onChange={(e) => {
                setCsvText(e.target.value);
                setSubmitError(null);
              }}
              placeholder="date,provider,model,project,input_tokens,output_tokens,requests,cost_usd,notes"
              className="w-full px-3 py-2.5 text-xs font-mono leading-relaxed bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
            />
          </div>

          {submitError && (
            <div className="p-3 text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-lg">
              {submitError}
            </div>
          )}

          {parsed && (
            <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-900 dark:text-slate-100">
                  {parsed.entries.length} valid {parsed.entries.length === 1 ? 'row' : 'rows'} ready
                  {parsed.skippedCount > 0 ? ` · ${parsed.skippedCount} skipped` : ''}
                </span>
                {parsed.entries.length > 0 && (
                  <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    Total est.{' '}
                    {formatCurrency(parsed.entries.reduce((sum, r) => sum + r.costUsd, 0))}
                  </span>
                )}
              </div>

              {parsed.errors.length > 0 && (
                <ul className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded-lg p-3 space-y-1 max-h-24 overflow-y-auto">
                  {parsed.errors.slice(0, 5).map((err, idx) => (
                    <li key={idx}>{err}</li>
                  ))}
                </ul>
              )}

              {parsed.entries.length > 0 && (
                <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg max-h-44">
                  <table className="w-full text-left text-[11px] border-collapse">
                    <thead className="bg-slate-50 dark:bg-slate-900/80 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="py-2 px-3">Date</th>
                        <th className="py-2 px-3">Provider</th>
                        <th className="py-2 px-3">Model</th>
                        <th className="py-2 px-3 text-right">Tokens</th>
                        <th className="py-2 px-3 text-right">Cost</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {parsed.entries.slice(0, 8).map((row, idx) => (
                        <tr key={idx}>
                          <td className="py-1.5 px-3 font-mono tabular-nums">{row.date}</td>
                          <td className="py-1.5 px-3">{resolveProviderMeta(row.providerId).name}</td>
                          <td className="py-1.5 px-3 font-mono">{row.model}</td>
                          <td className="py-1.5 px-3 text-right font-mono tabular-nums">
                            {formatTokens(row.inputTokens + row.outputTokens)}
                          </td>
                          <td className="py-1.5 px-3 text-right font-mono tabular-nums">
                            {formatCurrency(row.costUsd)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!parsed || parsed.entries.length === 0 || importing}
              onClick={() => void handleConfirmImport()}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 dark:hover:bg-slate-200 transition-colors cursor-pointer disabled:opacity-50"
            >
              {importing
                ? 'Importing...'
                : parsed && parsed.entries.length > 0
                  ? `Import ${parsed.entries.length} ${parsed.entries.length === 1 ? 'entry' : 'entries'}`
                  : 'Import entries'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
