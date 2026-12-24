import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { ProviderId, ProviderMeta, UsageEntryDraft } from '../types/usage';
import {
  estimateUsageCostUsd,
  formatCurrency,
  getModelsForProvider,
  getTodayIsoDate,
  PROVIDER_IDS,
  resolveProviderMeta,
} from '../utils/pricing';
import { BLUEPRINT_LIMITS, validateUsageEntryDraft } from '../utils/validation';

interface LogUsageModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (draft: UsageEntryDraft) => Promise<void>;
  activeProviderIds?: ProviderId[];
  providerMetaMap?: Record<string, ProviderMeta>;
  defaultProviderId?: ProviderId;
}

export function LogUsageModal({
  open,
  onClose,
  onSubmit,
  activeProviderIds = PROVIDER_IDS,
  providerMetaMap,
  defaultProviderId = 'claude',
}: LogUsageModalProps) {
  const [providerId, setProviderId] = useState<ProviderId>(defaultProviderId);
  const [model, setModel] = useState<string>(
    getModelsForProvider(defaultProviderId)[0]?.id ?? 'custom-model',
  );
  const [date, setDate] = useState<string>(getTodayIsoDate());
  const [project, setProject] = useState<string>('');
  const [inputTokens, setInputTokens] = useState<string>('50000');
  const [outputTokens, setOutputTokens] = useState<string>('12000');
  const [requests, setRequests] = useState<string>('10');
  const [costOverridden, setCostOverridden] = useState<boolean>(false);
  const [manualCost, setManualCost] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (!open) return;
    const initialProvider =
      activeProviderIds.includes(defaultProviderId)
        ? defaultProviderId
        : activeProviderIds[0] ?? defaultProviderId;
    setProviderId(initialProvider);
    setModel(getModelsForProvider(initialProvider)[0]?.id ?? '');
    setDate(getTodayIsoDate());
    setProject('');
    setInputTokens('50000');
    setOutputTokens('12000');
    setRequests('10');
    setCostOverridden(false);
    setManualCost('');
    setNotes('');
    setErrors({});
  }, [open, defaultProviderId]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const models = getModelsForProvider(providerId);
  const parsedInput = Number(inputTokens);
  const parsedOutput = Number(outputTokens);
  const estimatedCost = estimateUsageCostUsd(
    providerId,
    model,
    Number.isFinite(parsedInput) ? parsedInput : 0,
    Number.isFinite(parsedOutput) ? parsedOutput : 0,
  );
  const activeCost = costOverridden ? Number(manualCost) : estimatedCost;

  const handleProviderChange = (next: ProviderId) => {
    setProviderId(next);
    const nextModels = getModelsForProvider(next);
    setModel(nextModels[0]?.id ?? '');
  };

  const handleFormSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const draft: UsageEntryDraft = {
      providerId,
      model,
      date,
      project,
      inputTokens: inputTokens.trim() === '' ? NaN : Number(inputTokens),
      outputTokens: outputTokens.trim() === '' ? NaN : Number(outputTokens),
      requests: requests.trim() === '' ? NaN : Number(requests),
      costUsd: costOverridden
        ? manualCost.trim() === ''
          ? NaN
          : Number(manualCost)
        : estimatedCost,
      costOverridden,
      source: 'manual',
      notes,
    };

    const result = validateUsageEntryDraft(draft);
    if (!result.valid || !result.sanitized) {
      setErrors(result.errors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      await onSubmit(result.sanitized);
      onClose();
    } catch (err) {
      setErrors({
        form: err instanceof Error ? err.message : 'Unable to save entry.',
      });
    } finally {
      setSubmitting(false);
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
        aria-labelledby="log-usage-title"
        className="relative z-10 w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2
              id="log-usage-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Log AI usage
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Record token consumption or API spend for any provider.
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

        <form onSubmit={handleFormSubmit} className="p-6 space-y-4" noValidate>
          {errors.form && (
            <div className="p-3 text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-lg">
              {errors.form}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="log-provider"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Provider
              </label>
              <select
                id="log-provider"
                value={providerId}
                onChange={(e) => handleProviderChange(e.target.value as ProviderId)}
                className="w-full h-10 px-3 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
              >
                {activeProviderIds.map((pid) => {
                  const meta = providerMetaMap?.[pid] ?? resolveProviderMeta(pid);
                  return (
                    <option key={pid} value={pid}>
                      {meta.name} ({meta.vendor})
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label
                htmlFor="log-date"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Date
              </label>
              <input
                id="log-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
              {errors.date && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.date}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="log-model"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Model
              </label>
              <input
                id="log-model"
                type="text"
                list="provider-model-options"
                value={model}
                maxLength={BLUEPRINT_LIMITS.modelMaxLength}
                onChange={(e) => setModel(e.target.value)}
                placeholder="e.g. claude-sonnet-4-5"
                className="w-full h-10 px-3 text-sm font-mono bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
              <datalist id="provider-model-options">
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </datalist>
              {errors.model && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.model}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="log-project"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Project / workflow
              </label>
              <input
                id="log-project"
                type="text"
                value={project}
                maxLength={BLUEPRINT_LIMITS.projectMaxLength}
                onChange={(e) => setProject(e.target.value)}
                placeholder="e.g. Backend API"
                className="w-full h-10 px-3 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="log-input-tokens"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Input tokens
              </label>
              <input
                id="log-input-tokens"
                type="number"
                min="0"
                step="1"
                value={inputTokens}
                onChange={(e) => setInputTokens(e.target.value)}
                className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
              {errors.inputTokens && (
                <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                  {errors.inputTokens}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="log-output-tokens"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Output tokens
              </label>
              <input
                id="log-output-tokens"
                type="number"
                min="0"
                step="1"
                value={outputTokens}
                onChange={(e) => setOutputTokens(e.target.value)}
                className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
              {errors.outputTokens && (
                <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                  {errors.outputTokens}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="log-requests"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Requests
              </label>
              <input
                id="log-requests"
                type="number"
                min="1"
                step="1"
                value={requests}
                onChange={(e) => setRequests(e.target.value)}
                className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
              {errors.requests && (
                <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                  {errors.requests}
                </p>
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {costOverridden ? 'Manual cost override' : 'Estimated API cost'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {costOverridden
                    ? 'Enter exact billed USD amount.'
                    : 'Auto-calculated from built-in model rates.'}
                </p>
              </div>
              {!costOverridden && (
                <span className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {formatCurrency(activeCost)}
                </span>
              )}
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={costOverridden}
                onChange={(e) => {
                  setCostOverridden(e.target.checked);
                  if (e.target.checked && !manualCost) {
                    setManualCost(estimatedCost.toFixed(4));
                  }
                }}
                className="rounded border-slate-300 dark:border-slate-700"
              />
              Override billed cost manually
            </label>

            {costOverridden && (
              <div>
                <label htmlFor="log-manual-cost" className="sr-only">
                  Cost in USD
                </label>
                <input
                  id="log-manual-cost"
                  type="number"
                  min="0"
                  step="0.0001"
                  value={manualCost}
                  onChange={(e) => setManualCost(e.target.value)}
                  placeholder="0.00"
                  className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
                {errors.costUsd && (
                  <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.costUsd}</p>
                )}
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="log-notes"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Notes (optional)
            </label>
            <textarea
              id="log-notes"
              rows={2}
              value={notes}
              maxLength={BLUEPRINT_LIMITS.notesMaxLength}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Brief context for this session or invoice line"
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg resize-none"
            />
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
              disabled={submitting}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 dark:hover:bg-slate-200 transition-colors cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Saving...' : 'Save usage entry'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
