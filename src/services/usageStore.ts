import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  ProviderConfig,
  ProviderId,
  TimeframeKey,
  UsageEntry,
  UsageEntryDraft,
  UserPreferences,
} from '../types/usage';
import { buildDefaultProviderConfigs } from '../utils/analytics';
import { validateOverallBudget, validateProviderConfig, validateUsageEntryDraft } from '../utils/validation';

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return Date.now();
}

function makeEntryId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `ue_${Date.now()}_${rand}`;
}

export async function fetchUserUsageEntries(uid: string): Promise<UsageEntry[]> {
  const path = `users/${uid}/usageEntries`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('date', 'desc'),
      limit(200),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const data = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: String(data.ownerId ?? uid),
        providerId: data.providerId as ProviderId,
        model: String(data.model ?? ''),
        date: String(data.date ?? ''),
        project: String(data.project ?? ''),
        inputTokens: Number(data.inputTokens ?? 0),
        outputTokens: Number(data.outputTokens ?? 0),
        requests: Number(data.requests ?? 1),
        costUsd: Number(data.costUsd ?? 0),
        costOverridden: Boolean(data.costOverridden),
        source: (data.source ?? 'manual') as UsageEntry['source'],
        notes: String(data.notes ?? ''),
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createUsageEntryDoc(
  uid: string,
  draft: UsageEntryDraft,
): Promise<UsageEntry> {
  const validation = validateUsageEntryDraft(draft);
  if (!validation.valid || !validation.sanitized) {
    throw new Error(Object.values(validation.errors)[0] ?? 'Invalid usage entry.');
  }
  const clean = validation.sanitized;
  const entryId = makeEntryId();
  const path = `users/${uid}/usageEntries/${entryId}`;
  try {
    await setDoc(doc(db, `users/${uid}/usageEntries`, entryId), {
      ownerId: uid,
      providerId: clean.providerId,
      model: clean.model,
      date: clean.date,
      project: clean.project,
      inputTokens: clean.inputTokens,
      outputTokens: clean.outputTokens,
      requests: clean.requests,
      costUsd: clean.costUsd,
      costOverridden: clean.costOverridden,
      source: clean.source,
      notes: clean.notes,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = Date.now();
    return {
      id: entryId,
      ownerId: uid,
      ...clean,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function batchCreateUsageEntries(
  uid: string,
  drafts: UsageEntryDraft[],
): Promise<UsageEntry[]> {
  if (drafts.length === 0) return [];
  const path = `users/${uid}/usageEntries`;
  const created: UsageEntry[] = [];
  const now = Date.now();

  try {
    // Keep batches bounded and safe
    const chunkSize = 40;
    for (let i = 0; i < drafts.length; i += chunkSize) {
      const batch = writeBatch(db);
      const slice = drafts.slice(i, i + chunkSize);
      for (let j = 0; j < slice.length; j += 1) {
        const validation = validateUsageEntryDraft(slice[j]);
        if (!validation.valid || !validation.sanitized) continue;
        const clean = validation.sanitized;
        const entryId = `${makeEntryId()}_${i + j}`;
        const ref = doc(db, path, entryId);
        batch.set(ref, {
          ownerId: uid,
          providerId: clean.providerId,
          model: clean.model,
          date: clean.date,
          project: clean.project,
          inputTokens: clean.inputTokens,
          outputTokens: clean.outputTokens,
          requests: clean.requests,
          costUsd: clean.costUsd,
          costOverridden: clean.costOverridden,
          source: clean.source,
          notes: clean.notes,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        created.push({
          id: entryId,
          ownerId: uid,
          ...clean,
          createdAtMs: now - (i + j) * 1000,
          updatedAtMs: now - (i + j) * 1000,
        });
      }
      await batch.commit();
    }
    return created;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function upsertSyncedUsageEntries(
  uid: string,
  items: Array<{ id: string; draft: UsageEntryDraft }>,
): Promise<UsageEntry[]> {
  if (items.length === 0) return [];
  const path = `users/${uid}/usageEntries`;
  const saved: UsageEntry[] = [];
  const now = Date.now();

  try {
    for (const item of items) {
      const validation = validateUsageEntryDraft(item.draft);
      if (!validation.valid || !validation.sanitized) continue;
      const clean = validation.sanitized;
      const safeId = item.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
      const ref = doc(db, path, safeId);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, {
          providerId: clean.providerId,
          model: clean.model,
          date: clean.date,
          project: clean.project,
          inputTokens: clean.inputTokens,
          outputTokens: clean.outputTokens,
          requests: clean.requests,
          costUsd: clean.costUsd,
          costOverridden: clean.costOverridden,
          notes: clean.notes,
          updatedAt: serverTimestamp(),
        });
        saved.push({
          id: safeId,
          ownerId: uid,
          ...clean,
          createdAtMs: toMillis(snap.data().createdAt),
          updatedAtMs: now,
        });
      } else {
        await setDoc(ref, {
          ownerId: uid,
          providerId: clean.providerId,
          model: clean.model,
          date: clean.date,
          project: clean.project,
          inputTokens: clean.inputTokens,
          outputTokens: clean.outputTokens,
          requests: clean.requests,
          costUsd: clean.costUsd,
          costOverridden: clean.costOverridden,
          source: 'api_sync',
          notes: clean.notes,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        saved.push({
          id: safeId,
          ownerId: uid,
          ...clean,
          source: 'api_sync',
          createdAtMs: now,
          updatedAtMs: now,
        });
      }
    }
    return saved;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteUsageEntryDoc(uid: string, entryId: string): Promise<void> {
  const path = `users/${uid}/usageEntries/${entryId}`;
  try {
    await deleteDoc(doc(db, `users/${uid}/usageEntries`, entryId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchProviderConfigs(uid: string): Promise<Record<ProviderId, ProviderConfig>> {
  const result = buildDefaultProviderConfigs(uid);
  const path = `users/${uid}/providerConfigs`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    for (const docSnap of snap.docs) {
      const data = docSnap.data();
      const pid = String(data.providerId ?? docSnap.id) as ProviderId;
      const base = result[pid];
      result[pid] = {
        providerId: pid,
        ownerId: uid,
        planName: String(data.planName ?? base?.planName ?? 'Pay-as-you-go'),
        monthlySubscriptionUsd: Number(data.monthlySubscriptionUsd ?? base?.monthlySubscriptionUsd ?? 0),
        monthlyBudgetUsd: Number(data.monthlyBudgetUsd ?? base?.monthlyBudgetUsd ?? 25),
        billingCycleDay: Number(data.billingCycleDay ?? base?.billingCycleDay ?? 1),
        ...(typeof data.isCustom === 'boolean' ? { isCustom: data.isCustom } : {}),
        ...(typeof data.enabled === 'boolean' ? { enabled: data.enabled } : {}),
        ...(typeof data.displayName === 'string' && data.displayName ? { displayName: data.displayName } : {}),
        ...(typeof data.vendor === 'string' ? { vendor: data.vendor } : {}),
        ...(typeof data.color === 'string' && data.color ? { color: data.color } : {}),
        updatedAtMs: toMillis(data.updatedAt),
      };
    }
    return result;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveProviderConfigDoc(
  uid: string,
  config: Pick<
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
): Promise<ProviderConfig> {
  const validation = validateProviderConfig(config);
  if (!validation.valid || !validation.sanitized) {
    throw new Error(Object.values(validation.errors)[0] ?? 'Invalid provider settings.');
  }
  const clean = validation.sanitized;
  const path = `users/${uid}/providerConfigs/${clean.providerId}`;
  const docRef = doc(db, `users/${uid}/providerConfigs`, clean.providerId);

  const mutableFields = {
    planName: clean.planName,
    monthlySubscriptionUsd: clean.monthlySubscriptionUsd,
    monthlyBudgetUsd: clean.monthlyBudgetUsd,
    billingCycleDay: clean.billingCycleDay,
    ...(clean.isCustom !== undefined ? { isCustom: clean.isCustom } : {}),
    ...(clean.enabled !== undefined ? { enabled: clean.enabled } : {}),
    ...(clean.displayName !== undefined ? { displayName: clean.displayName } : {}),
    ...(clean.vendor !== undefined ? { vendor: clean.vendor } : {}),
    ...(clean.color !== undefined ? { color: clean.color } : {}),
    updatedAt: serverTimestamp(),
  };

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      await updateDoc(docRef, mutableFields);
    } else {
      await setDoc(docRef, {
        ownerId: uid,
        providerId: clean.providerId,
        ...mutableFields,
      });
    }
    return {
      ...clean,
      ownerId: uid,
      updatedAtMs: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteProviderConfigDoc(uid: string, providerId: ProviderId): Promise<void> {
  const path = `users/${uid}/providerConfigs/${providerId}`;
  try {
    await deleteDoc(doc(db, `users/${uid}/providerConfigs`, providerId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchUserPreferences(uid: string): Promise<UserPreferences> {
  const path = `users/${uid}/settings/preferences`;
  const defaults: UserPreferences = {
    ownerId: uid,
    overallMonthlyBudgetUsd: 250,
    defaultTimeframe: '30d',
    sampleSeeded: false,
    updatedAtMs: 0,
  };
  try {
    const snap = await getDoc(doc(db, `users/${uid}/settings`, 'preferences'));
    if (!snap.exists()) return defaults;
    const data = snap.data();
    return {
      ownerId: uid,
      overallMonthlyBudgetUsd: Number(data.overallMonthlyBudgetUsd ?? defaults.overallMonthlyBudgetUsd),
      defaultTimeframe: (data.defaultTimeframe ?? defaults.defaultTimeframe) as TimeframeKey,
      sampleSeeded: Boolean(data.sampleSeeded),
      updatedAtMs: toMillis(data.updatedAt),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveUserPreferencesDoc(
  uid: string,
  prefs: Pick<UserPreferences, 'overallMonthlyBudgetUsd' | 'defaultTimeframe' | 'sampleSeeded'>,
): Promise<UserPreferences> {
  const budgetErr = validateOverallBudget(prefs.overallMonthlyBudgetUsd);
  if (budgetErr) throw new Error(budgetErr);

  const path = `users/${uid}/settings/preferences`;
  const docRef = doc(db, `users/${uid}/settings`, 'preferences');
  try {
    const snap = await getDoc(docRef);
    const payload = {
      overallMonthlyBudgetUsd: Math.round(prefs.overallMonthlyBudgetUsd * 100) / 100,
      defaultTimeframe: prefs.defaultTimeframe,
      sampleSeeded: Boolean(prefs.sampleSeeded),
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(docRef, payload);
    } else {
      await setDoc(docRef, {
        ownerId: uid,
        ...payload,
      });
    }
    return {
      ownerId: uid,
      overallMonthlyBudgetUsd: payload.overallMonthlyBudgetUsd,
      defaultTimeframe: payload.defaultTimeframe,
      sampleSeeded: payload.sampleSeeded,
      updatedAtMs: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}
