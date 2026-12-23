import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw, X } from 'lucide-react';
import type { SyncPullProviderResult, SyncStatusResponse } from '../utils/syncParsers';

interface SyncModalProps {
  open: boolean;
  onClose: () => void;
  status: SyncStatusResponse | null;
  statusLoading: boolean;
  isSignedIn: boolean;
  onSignIn: () => void;
  syncing: boolean;
  autoSyncEnabled: boolean;
  onToggleAutoSync: (enabled: boolean) => void;
  lastSyncedAt: string | null;
  lastResults: SyncPullProviderResult[] | null;
  syncError: string | null;
  onSyncNow: (days: number) => Promise<void>;
}

export function SyncModal({
  open,
  onClose,
  status,
  statusLoading,
  isSignedIn,
  onSignIn,
  syncing,
  autoSyncEnabled,
  onToggleAutoSync,
  lastSyncedAt,
  lastResults,
  syncError,
  onSyncNow,
}: SyncModalProps) {
  const [days, setDays] = useState<number>(30);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const formatKeyHint = (
    provider: 'openai' | 'anthropic',
    issue?: 'swapped' | 'wrong_prefix_regular' | 'invalid_format',
  ): string => {
    const expected = provider === 'openai' ? 'sk-admin-...' : 'sk-ant-admin...';
    if (issue === 'swapped') {
      return `This looks like the other provider's key. Double-check OPENAI_ADMIN_KEY vs ANTHROPIC_ADMIN_KEY in Secrets (expected ${expected}).`;
    }
    if (issue === 'wrong_prefix_regular') {
      return provider === 'openai'
        ? 'This looks like a regular OpenAI API key instead of an Organization Admin key (sk-admin-...).'
        : 'This looks like a regular Claude API key instead of an Admin key (sk-ant-admin...).';
    }
    return `Saved value does not start with "${expected}". Make sure you pasted only the key value (not a label or placeholder).`;
  };

  const openaiConfigured = Boolean(status?.openai);
  const openaiValid = openaiConfigured && status?.openaiKeyFormatValid !== false;
  const anthropicConfigured = Boolean(status?.anthropic);
  const anthropicValid = anthropicConfigured && status?.anthropicKeyFormatValid !== false;

  const providers: Array<{
    key: 'openai' | 'anthropic' | 'gemini';
    name: string;
    envName: string;
    configured: boolean;
    formatValid: boolean;
    note: string;
  }> = [
    {
      key: 'openai',
      name: 'OpenAI (ChatGPT API)',
      envName: 'OPENAI_ADMIN_KEY',
      configured: openaiConfigured,
      formatValid: openaiValid,
      note: !openaiConfigured
        ? 'Add your Organization Admin API key in Secrets (or Vercel Env Vars) to enable live sync.'
        : openaiValid
          ? 'Server key detected — ready to sync daily completions usage and costs.'
          : formatKeyHint('openai', status?.openaiKeyIssue),
    },
    {
      key: 'anthropic',
      name: 'Anthropic (Claude API)',
      envName: 'ANTHROPIC_ADMIN_KEY',
      configured: anthropicConfigured,
      formatValid: anthropicValid,
      note: !anthropicConfigured
        ? 'Add your Admin API key (sk-ant-admin...) in Secrets (or Vercel Env Vars) to enable live sync.'
        : anthropicValid
          ? 'Server key detected — ready to sync daily Claude message usage and costs.'
          : formatKeyHint('anthropic', status?.anthropicKeyIssue),
    },
    {
      key: 'gemini',
      name: 'Google Gemini API',
      envName: 'Cloud Billing CSV',
      configured: false,
      formatValid: false,
      note: 'Google AI Studio API keys do not expose a usage-report endpoint. Use Import CSV for Gemini exports.',
    },
  ];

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
        aria-labelledby="sync-modal-title"
        className="relative z-10 w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2
              id="sync-modal-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Automatic API sync
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Pull daily token usage and billed costs securely through the server.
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
          {!isSignedIn && (
            <div className="flex items-center justify-between gap-3 p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs">
              <span className="text-slate-600 dark:text-slate-300">
                Sign in with Google to save synced usage into your personal ledger.
              </span>
              <button
                type="button"
                onClick={onSignIn}
                className="px-3 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-md cursor-pointer whitespace-nowrap shrink-0"
              >
                Sign in
              </button>
            </div>
          )}

          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
            {providers.map((p) => {
              const res = lastResults?.find((r) => r.provider === p.key);
              return (
                <div key={p.key} className="p-4 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {p.name}
                    </span>
                    {statusLoading ? (
                      <span className="text-[11px] text-slate-400">Checking...</span>
                    ) : p.configured && p.formatValid ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Ready
                      </span>
                    ) : p.configured ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Check key
                      </span>
                    ) : p.key === 'gemini' ? (
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        CSV import
                      </span>
                    ) : (
                      <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        {p.envName}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {p.note}
                  </p>
                  {res && (
                    <p
                      className={`text-xs pt-1 ${
                        res.ok
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {res.ok
                        ? `Synced ${res.recordsCount} daily ${res.recordsCount === 1 ? 'record' : 'records'}.`
                        : res.error}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={autoSyncEnabled}
                onChange={(e) => onToggleAutoSync(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-700"
              />
              Auto-sync on open when keys are configured
            </label>

            <div className="flex items-center gap-2">
              <label htmlFor="sync-days" className="text-xs text-slate-500 dark:text-slate-400">
                Range
              </label>
              <select
                id="sync-days"
                value={days}
                onChange={(e) => setDays(Number(e.target.value))}
                className="h-9 px-2.5 text-xs font-medium bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg"
              >
                <option value={7}>Last 7 days</option>
                <option value={30}>Last 30 days</option>
                <option value={90}>Last 90 days</option>
              </select>
            </div>
          </div>

          {syncError && (
            <div className="flex items-start gap-2 p-3 text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-lg">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{syncError}</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {lastSyncedAt
                ? `Last synced ${new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                : 'Not synced yet'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                disabled={!isSignedIn || !(openaiValid || anthropicValid) || syncing}
                onClick={() => void onSyncNow(days)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 dark:hover:bg-slate-200 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Syncing...' : 'Sync now'}
              </button>
            </div>
          </div>

          <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            Consumer chat subscriptions (Claude Pro, ChatGPT Plus, Google AI Pro) do not offer
            live usage APIs. Set fixed monthly fees under <strong>Budgets</strong> to include them
            in your totals.
          </p>
        </div>
      </div>
    </div>
  );
}
