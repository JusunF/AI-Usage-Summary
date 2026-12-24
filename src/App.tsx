import { useEffect, useMemo, useState } from 'react';
import { Cloud, Database, X } from 'lucide-react';
import type {
  BuiltInProviderId,
  NavSection,
  ProviderConfig,
  ProviderId,
  TimeframeKey,
  UsageEntry,
  UsageEntryDraft,
} from './types/usage';
import { AuthProvider, useAuth } from './context/AuthContext';
import { createSeedEntries } from './data/seedData';
import {
  buildDailyTimeSeries,
  buildDefaultProviderConfigs,
  computeDashboardSummary,
  computeProviderRollups,
  filterUsageEntries,
} from './utils/analytics';
import {
  buildProviderMetaMap,
  getActiveProviderIds,
  getHiddenBuiltInProviderIds,
  getTodayIsoDate,
  PROVIDER_IDS,
  PROVIDERS,
} from './utils/pricing';
import {
  batchCreateUsageEntries,
  createUsageEntryDoc,
  deleteProviderConfigDoc,
  deleteUsageEntryDoc,
  fetchProviderConfigs,
  fetchUserPreferences,
  fetchUserUsageEntries,
  saveProviderConfigDoc,
  saveUserPreferencesDoc,
  upsertSyncedUsageEntries,
} from './services/usageStore';
import type {
  SyncPullProviderResult,
  SyncPullResponse,
  SyncStatusResponse,
} from './utils/syncParsers';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { OverviewView } from './components/OverviewView';
import { ProvidersView } from './components/ProvidersView';
import { UsageLogView } from './components/UsageLogView';
import { BudgetsView } from './components/BudgetsView';
import { LogUsageModal } from './components/LogUsageModal';
import { ImportCsvModal } from './components/ImportCsvModal';
import { EditProviderModal } from './components/EditProviderModal';
import { AddProviderModal } from './components/AddProviderModal';
import { SyncModal } from './components/SyncModal';

const THEME_STORAGE_KEY = 'tokenledger_theme';
const AUTO_SYNC_STORAGE_KEY = 'tokenledger_auto_sync';
const LAST_SYNC_STORAGE_KEY = 'tokenledger_last_sync';
const PREVIEW_PROVIDERS_STORAGE_KEY = 'tokenledger_preview_providers_v1';

function loadPreviewProviderConfigs(): Record<ProviderId, ProviderConfig> {
  const defaults = buildDefaultProviderConfigs('preview');
  try {
    const raw = window.localStorage.getItem(PREVIEW_PROVIDERS_STORAGE_KEY);
    if (!raw) return defaults;
    const saved = JSON.parse(raw) as Record<string, ProviderConfig>;
    if (!saved || typeof saved !== 'object') return defaults;
    return { ...defaults, ...saved };
  } catch {
    return defaults;
  }
}

function savePreviewProviderConfigs(configs: Record<ProviderId, ProviderConfig>) {
  try {
    window.localStorage.setItem(PREVIEW_PROVIDERS_STORAGE_KEY, JSON.stringify(configs));
  } catch {
    // ignore storage errors
  }
}

function DashboardShell() {
  const { user, authReady, authPending, authError, signIn, signOut, clearAuthError } = useAuth();

  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  // Dashboard data state (preview seed data when signed out; Firestore data when signed in)
  const [entries, setEntries] = useState<UsageEntry[]>(() => createSeedEntries('preview'));
  const [providerConfigs, setProviderConfigs] = useState<Record<ProviderId, ProviderConfig>>(() =>
    loadPreviewProviderConfigs(),
  );
  const [overallBudgetUsd, setOverallBudgetUsd] = useState<number>(250);
  const [sampleSeeded, setSampleSeeded] = useState<boolean>(false);
  const [loadingCloud, setLoadingCloud] = useState<boolean>(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [seedingCloud, setSeedingCloud] = useState<boolean>(false);

  // Filters
  const [timeframe, setTimeframe] = useState<TimeframeKey>('30d');
  const [providerFilter, setProviderFilter] = useState<ProviderId | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Modals
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [logDefaultProvider, setLogDefaultProvider] = useState<ProviderId>('claude');
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [editingProviderConfig, setEditingProviderConfig] = useState<ProviderConfig | null>(null);
  const [addProviderModalOpen, setAddProviderModalOpen] = useState(false);
  const [syncModalOpen, setSyncModalOpen] = useState(false);

  // Automatic API sync state
  const [syncStatus, setSyncStatus] = useState<SyncStatusResponse | null>(null);
  const [syncStatusLoading, setSyncStatusLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncResults, setLastSyncResults] = useState<SyncPullProviderResult[] | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(LAST_SYNC_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [autoSyncEnabled, setAutoSyncEnabled] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(AUTO_SYNC_STORAGE_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [autoSyncedUid, setAutoSyncedUid] = useState<string | null>(null);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [isDark]);

  // Load Firestore records when user signs in; revert to preview data when signed out
  useEffect(() => {
    if (!authReady) return;

    if (!user) {
      setEntries(createSeedEntries('preview'));
      setProviderConfigs(loadPreviewProviderConfigs());
      setOverallBudgetUsd(250);
      setSampleSeeded(false);
      setLoadingCloud(false);
      setDataError(null);
      return;
    }

    let cancelled = false;
    setLoadingCloud(true);
    setDataError(null);

    Promise.all([
      fetchUserUsageEntries(user.uid),
      fetchProviderConfigs(user.uid),
      fetchUserPreferences(user.uid),
    ])
      .then(([loadedEntries, loadedConfigs, loadedPrefs]) => {
        if (cancelled) return;
        setEntries(loadedEntries);
        setProviderConfigs(loadedConfigs);
        setOverallBudgetUsd(loadedPrefs.overallMonthlyBudgetUsd);
        setTimeframe(loadedPrefs.defaultTimeframe);
        setSampleSeeded(loadedPrefs.sampleSeeded);
      })
      .catch((err) => {
        if (cancelled) return;
        setDataError(
          err instanceof Error ? err.message : 'Unable to load your cloud usage records.',
        );
      })
      .finally(() => {
        if (!cancelled) setLoadingCloud(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Check which provider admin keys are configured on the backend server
  useEffect(() => {
    let cancelled = false;
    setSyncStatusLoading(true);
    fetch('/api/sync/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: SyncStatusResponse | null) => {
        if (!cancelled && data) setSyncStatus(data);
      })
      .catch(() => {
        if (!cancelled) setSyncStatus({ openai: false, anthropic: false, gemini: false });
      })
      .finally(() => {
        if (!cancelled) setSyncStatusLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleToggleAutoSync = (enabled: boolean) => {
    setAutoSyncEnabled(enabled);
    try {
      window.localStorage.setItem(AUTO_SYNC_STORAGE_KEY, String(enabled));
    } catch {
      // ignore storage errors
    }
  };

  const handleSyncNow = async (days = 30) => {
    if (!user || syncing) return;
    setSyncing(true);
    setSyncError(null);
    try {
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/sync/pull', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ days }),
      });
      const json = (await resp.json()) as SyncPullResponse & { error?: string };
      if (!resp.ok) {
        throw new Error(json.error ?? 'Unable to sync API usage.');
      }

      const upserted = await upsertSyncedUsageEntries(user.uid, json.records);
      if (upserted.length > 0) {
        setEntries((prev) => {
          const map = new Map(prev.map((e) => [e.id, e]));
          for (const item of upserted) {
            map.set(item.id, item);
          }
          return Array.from(map.values()).sort((a, b) =>
            a.date !== b.date ? b.date.localeCompare(a.date) : b.createdAtMs - a.createdAtMs,
          );
        });
      }
      setLastSyncResults(json.results);
      setLastSyncedAt(json.syncedAt);
      try {
        window.localStorage.setItem(LAST_SYNC_STORAGE_KEY, json.syncedAt);
      } catch {
        // ignore storage errors
      }
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Unable to sync API usage.');
    } finally {
      setSyncing(false);
    }
  };

  // Auto-sync once per signed-in session when server keys are configured
  useEffect(() => {
    if (
      !authReady ||
      !user ||
      loadingCloud ||
      !autoSyncEnabled ||
      !syncStatus ||
      (!syncStatus.openai && !syncStatus.anthropic) ||
      autoSyncedUid === user.uid
    ) {
      return;
    }
    setAutoSyncedUid(user.uid);
    void handleSyncNow(30);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user, loadingCloud, autoSyncEnabled, syncStatus, autoSyncedUid]);

  const todayIso = useMemo(() => getTodayIsoDate(), []);

  const filteredEntries = useMemo(
    () =>
      filterUsageEntries(entries, {
        timeframe,
        providerFilter,
        searchQuery,
        referenceDateIso: todayIso,
      }),
    [entries, timeframe, providerFilter, searchQuery, todayIso],
  );

  // Unfiltered-by-provider entries in the same timeframe for comparing providers side by side
  const timeframeEntries = useMemo(
    () =>
      filterUsageEntries(entries, {
        timeframe,
        providerFilter: 'all',
        referenceDateIso: todayIso,
      }),
    [entries, timeframe, todayIso],
  );

  const summary = useMemo(
    () => computeDashboardSummary(filteredEntries, providerConfigs, overallBudgetUsd, providerFilter),
    [filteredEntries, providerConfigs, overallBudgetUsd, providerFilter],
  );

  const fullSummary = useMemo(
    () => computeDashboardSummary(timeframeEntries, providerConfigs, overallBudgetUsd, 'all'),
    [timeframeEntries, providerConfigs, overallBudgetUsd],
  );

  const activeProviderIds = useMemo(
    () => getActiveProviderIds(providerConfigs),
    [providerConfigs],
  );

  const hiddenBuiltInIds = useMemo(
    () => getHiddenBuiltInProviderIds(providerConfigs),
    [providerConfigs],
  );

  const providerMetaMap = useMemo(
    () => buildProviderMetaMap(providerConfigs, entries.map((e) => e.providerId)),
    [providerConfigs, entries],
  );

  const providerRollups = useMemo(
    () => computeProviderRollups(timeframeEntries, providerConfigs, true),
    [timeframeEntries, providerConfigs],
  );

  const dailySeries = useMemo(
    () => buildDailyTimeSeries(filteredEntries, timeframe, todayIso),
    [filteredEntries, timeframe, todayIso],
  );

  // CRUD handlers (Firestore when signed in, immediate local state in preview mode)
  const handleAddEntry = async (draft: UsageEntryDraft) => {
    if (user) {
      const created = await createUsageEntryDoc(user.uid, draft);
      setEntries((prev) => [created, ...prev]);
    } else {
      const now = Date.now();
      const localEntry: UsageEntry = {
        id: `local_${now}_${Math.random().toString(36).slice(2, 7)}`,
        ownerId: 'preview',
        ...draft,
        createdAtMs: now,
        updatedAtMs: now,
      };
      setEntries((prev) => [localEntry, ...prev]);
    }
  };

  const handleImportEntries = async (drafts: UsageEntryDraft[]) => {
    if (user) {
      const created = await batchCreateUsageEntries(user.uid, drafts);
      setEntries((prev) => [...created, ...prev]);
    } else {
      const now = Date.now();
      const localBatch: UsageEntry[] = drafts.map((d, idx) => ({
        id: `local_${now}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
        ownerId: 'preview',
        ...d,
        createdAtMs: now - idx * 1000,
        updatedAtMs: now - idx * 1000,
      }));
      setEntries((prev) => [...localBatch, ...prev]);
    }
  };

  const handleDeleteEntry = async (entryId: string) => {
    if (user) {
      await deleteUsageEntryDoc(user.uid, entryId);
    }
    setEntries((prev) => prev.filter((e) => e.id !== entryId));
  };

  const handleSaveProviderConfig = async (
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
  ) => {
    if (user) {
      const saved = await saveProviderConfigDoc(user.uid, updated);
      setProviderConfigs((prev) => ({ ...prev, [saved.providerId]: saved }));
    } else {
      setProviderConfigs((prev) => {
        const next: Record<ProviderId, ProviderConfig> = {
          ...prev,
          [updated.providerId]: {
            ...prev[updated.providerId],
            ...updated,
            ownerId: 'preview',
            updatedAtMs: Date.now(),
          },
        };
        savePreviewProviderConfigs(next);
        return next;
      });
    }
  };

  const handleRemoveProvider = async (providerId: ProviderId) => {
    const isBuiltIn = PROVIDER_IDS.includes(providerId as BuiltInProviderId);
    if (isBuiltIn) {
      const existing = providerConfigs[providerId] ?? buildDefaultProviderConfigs(user?.uid ?? 'preview')[providerId];
      await handleSaveProviderConfig({
        providerId: existing.providerId,
        planName: existing.planName,
        monthlySubscriptionUsd: existing.monthlySubscriptionUsd,
        monthlyBudgetUsd: existing.monthlyBudgetUsd,
        billingCycleDay: existing.billingCycleDay,
        enabled: false,
      });
    } else {
      if (user) {
        await deleteProviderConfigDoc(user.uid, providerId);
      }
      setProviderConfigs((prev) => {
        const next = { ...prev };
        delete next[providerId];
        if (!user) savePreviewProviderConfigs(next);
        return next;
      });
    }
    if (providerFilter === providerId) {
      setProviderFilter('all');
    }
  };

  const handleRestoreBuiltIn = async (providerId: BuiltInProviderId) => {
    const meta = PROVIDERS[providerId];
    const existing = providerConfigs[providerId];
    await handleSaveProviderConfig({
      providerId,
      planName: existing?.planName ?? meta.defaultPlan,
      monthlySubscriptionUsd: existing?.monthlySubscriptionUsd ?? meta.defaultSubscriptionUsd,
      monthlyBudgetUsd: existing?.monthlyBudgetUsd ?? meta.defaultBudgetUsd,
      billingCycleDay: existing?.billingCycleDay ?? meta.defaultBillingCycleDay,
      enabled: true,
    });
  };

  const handleSaveOverallBudget = async (nextBudgetUsd: number) => {
    if (user) {
      const saved = await saveUserPreferencesDoc(user.uid, {
        overallMonthlyBudgetUsd: nextBudgetUsd,
        defaultTimeframe: timeframe,
        sampleSeeded,
      });
      setOverallBudgetUsd(saved.overallMonthlyBudgetUsd);
    } else {
      setOverallBudgetUsd(nextBudgetUsd);
    }
  };

  const handleSeedCloudSample = async () => {
    if (!user || seedingCloud || sampleSeeded) return;
    setSeedingCloud(true);
    setDataError(null);
    try {
      const sampleDrafts: UsageEntryDraft[] = createSeedEntries(user.uid, 10).map((e) => ({
        providerId: e.providerId,
        model: e.model,
        date: e.date,
        project: e.project,
        inputTokens: e.inputTokens,
        outputTokens: e.outputTokens,
        requests: e.requests,
        costUsd: e.costUsd,
        costOverridden: false,
        source: 'sample',
        notes: e.notes,
      }));
      const created = await batchCreateUsageEntries(user.uid, sampleDrafts);
      await saveUserPreferencesDoc(user.uid, {
        overallMonthlyBudgetUsd: overallBudgetUsd,
        defaultTimeframe: timeframe,
        sampleSeeded: true,
      });
      setEntries((prev) => [...created, ...prev]);
      setSampleSeeded(true);
    } catch (err) {
      setDataError(
        err instanceof Error ? err.message : 'Unable to load sample dataset.',
      );
    } finally {
      setSeedingCloud(false);
    }
  };

  const openLogForProvider = (pid: ProviderId) => {
    setLogDefaultProvider(pid);
    setLogModalOpen(true);
  };

  return (
    <div className="min-h-screen flex bg-[#F7F8FA] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 overflow-x-hidden">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        user={user}
        authReady={authReady}
        authPending={authPending}
        onSignIn={() => void signIn()}
        onSignOut={() => void signOut()}
        isDark={isDark}
        onToggleTheme={() => setIsDark((prev) => !prev)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          activeSection={activeSection}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenSync={() => setSyncModalOpen(true)}
          syncing={syncing}
          onOpenImport={() => setImportModalOpen(true)}
          onOpenLogModal={() => openLogForProvider(providerFilter === 'all' ? 'claude' : providerFilter)}
        />

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1280px] w-full mx-auto space-y-5">
          {/* Notice banner when in local preview mode */}
          {authReady && !user && (
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 py-3 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl text-xs">
              <div className="flex items-start sm:items-center gap-2.5 text-slate-600 dark:text-slate-300">
                <Database className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5 sm:mt-0" />
                <span>
                  Viewing sample data across Claude, Gemini, ChatGPT, and other providers. Sign in
                  with Google to save your own logs and budgets to the cloud.
                </span>
              </div>
              <button
                type="button"
                onClick={() => void signIn()}
                disabled={authPending}
                className="self-start sm:self-auto px-3 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {authPending ? 'Signing in...' : 'Sign in to sync'}
              </button>
            </div>
          )}

          {/* Optional one-click starter dataset for newly signed-in empty accounts */}
          {user && !loadingCloud && entries.length === 0 && !sampleSeeded && (
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 py-3 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl text-xs">
              <div className="flex items-start sm:items-center gap-2.5 text-slate-600 dark:text-slate-300">
                <Cloud className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5 sm:mt-0" />
                <span>
                  Your cloud ledger is empty. Log your first usage entry, import a CSV export, or
                  load 10 sample entries to explore.
                </span>
              </div>
              <button
                type="button"
                disabled={seedingCloud}
                onClick={() => void handleSeedCloudSample()}
                className="self-start sm:self-auto px-3 py-1.5 text-xs font-medium text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {seedingCloud ? 'Loading...' : 'Load sample dataset'}
              </button>
            </div>
          )}

          {(authError || dataError) && (
            <div className="flex items-center justify-between gap-3 px-4 py-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-xl text-xs text-red-700 dark:text-red-300">
              <span className="break-words">{authError ?? dataError}</span>
              <button
                type="button"
                aria-label="Dismiss error message"
                onClick={() => {
                  clearAuthError();
                  setDataError(null);
                }}
                className="p-1 rounded hover:bg-red-100 dark:hover:bg-red-900/40 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {loadingCloud ? (
            <div className="space-y-6" aria-busy="true" aria-label="Loading cloud usage data">
              <div className="h-28 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl animate-pulse" />
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-8 h-72 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl animate-pulse" />
                <div className="lg:col-span-4 h-72 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl animate-pulse" />
              </div>
            </div>
          ) : (
            <>
              {activeSection === 'overview' && (
                <OverviewView
                  summary={summary}
                  series={dailySeries}
                  rollups={providerRollups}
                  recentEntries={filteredEntries}
                  activeProviderIds={activeProviderIds}
                  providerMetaMap={providerMetaMap}
                  timeframe={timeframe}
                  onChangeTimeframe={setTimeframe}
                  providerFilter={providerFilter}
                  onChangeProviderFilter={setProviderFilter}
                  onDeleteEntry={(id) => void handleDeleteEntry(id)}
                  onOpenLogModal={() =>
                    openLogForProvider(
                      providerFilter === 'all' ? activeProviderIds[0] ?? 'claude' : providerFilter,
                    )
                  }
                  onOpenAddProvider={() => setAddProviderModalOpen(true)}
                  onNavigateToLog={() => setActiveSection('log')}
                />
              )}

              {activeSection === 'providers' && (
                <ProvidersView
                  rollups={providerRollups}
                  hiddenBuiltInCount={hiddenBuiltInIds.length}
                  onEditProvider={setEditingProviderConfig}
                  onLogForProvider={openLogForProvider}
                  onOpenAddProvider={() => setAddProviderModalOpen(true)}
                  onRemoveProvider={handleRemoveProvider}
                />
              )}

              {activeSection === 'log' && (
                <UsageLogView
                  entries={filteredEntries}
                  activeProviderIds={activeProviderIds}
                  providerMetaMap={providerMetaMap}
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
                  providerFilter={providerFilter}
                  onChangeProviderFilter={setProviderFilter}
                  timeframe={timeframe}
                  onChangeTimeframe={setTimeframe}
                  onDeleteEntry={(id) => void handleDeleteEntry(id)}
                  onOpenImport={() => setImportModalOpen(true)}
                  onOpenLogModal={() =>
                    openLogForProvider(
                      providerFilter === 'all' ? activeProviderIds[0] ?? 'claude' : providerFilter,
                    )
                  }
                />
              )}

              {activeSection === 'budgets' && (
                <BudgetsView
                  overallBudgetUsd={overallBudgetUsd}
                  totalCombinedSpendUsd={fullSummary.totalCombinedSpendUsd}
                  totalSubscriptionUsd={fullSummary.totalSubscriptionUsd}
                  totalApiSpendUsd={fullSummary.totalApiSpendUsd}
                  rollups={providerRollups}
                  onSaveOverallBudget={handleSaveOverallBudget}
                  onEditProvider={setEditingProviderConfig}
                  onOpenAddProvider={() => setAddProviderModalOpen(true)}
                />
              )}
            </>
          )}
        </main>
      </div>

      <LogUsageModal
        open={logModalOpen}
        onClose={() => setLogModalOpen(false)}
        onSubmit={handleAddEntry}
        activeProviderIds={activeProviderIds}
        providerMetaMap={providerMetaMap}
        defaultProviderId={logDefaultProvider}
      />

      <ImportCsvModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onImport={handleImportEntries}
      />

      <EditProviderModal
        config={editingProviderConfig}
        onClose={() => setEditingProviderConfig(null)}
        onSave={handleSaveProviderConfig}
      />

      <AddProviderModal
        open={addProviderModalOpen}
        onClose={() => setAddProviderModalOpen(false)}
        existingProviderIds={activeProviderIds}
        hiddenBuiltInIds={hiddenBuiltInIds}
        onAddProvider={handleSaveProviderConfig}
        onRestoreBuiltIn={handleRestoreBuiltIn}
      />

      <SyncModal
        open={syncModalOpen}
        onClose={() => setSyncModalOpen(false)}
        status={syncStatus}
        statusLoading={syncStatusLoading}
        isSignedIn={Boolean(user)}
        onSignIn={() => void signIn()}
        syncing={syncing}
        autoSyncEnabled={autoSyncEnabled}
        onToggleAutoSync={handleToggleAutoSync}
        lastSyncedAt={lastSyncedAt}
        lastResults={lastSyncResults}
        syncError={syncError}
        onSyncNow={handleSyncNow}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <DashboardShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
