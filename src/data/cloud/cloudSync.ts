import type { RealtimeChannel, User } from '@supabase/supabase-js';
import {
  CLOUD_SCHEMA_VERSION,
  containsSecretFields,
  decideCloudMerge,
  isEmptyCloudLearning,
  normalizeCloudMastery,
  normalizeCloudPrefs,
  normalizeCloudProgress,
  normalizeCloudQuizAnswers,
  payloadTooLarge,
  type CloudUserStateRow,
  type ConflictReason,
} from '../../core/use-cases/CloudSyncMergeUseCase';
import { getSupabase, isCloudConfigured } from './supabaseClient';
import {
  LEARNING_WRITE_EVENT,
  emitCloudToast,
  friendlyAuthError,
} from './cloudEvents';
import {
  clearCloudSyncMeta,
  loadCloudSyncMeta,
  loadLastCloudUserId,
  saveCloudSyncMeta,
  saveLastCloudUserId,
} from './cloudSyncMeta';
import {
  applySnapshotToLocalStorage,
  clearLocalLearningStorage,
  readLocalSnapshot,
} from './cloudStorageBridge';

export type SyncStatusKind =
  | 'local'
  | 'syncing'
  | 'synced'
  | 'offline'
  | 'error'
  | 'conflict';

export interface SyncStatusState {
  status: SyncStatusKind;
  lastSyncedAt: string | null;
  errorMessage: string | null;
  hasConflict: boolean;
  conflictReason: ConflictReason | null;
  conflictRow: CloudUserStateRow | null;
}

type StatusListener = (state: SyncStatusState) => void;

const BROADCAST_CHANNEL_NAME = 'pw-cloud-sync';
const PREF_DEBOUNCE_MS = 400;
const LEARNING_DEBOUNCE_MS = 2500;
const THROTTLE_RETRY_MS = 600;
const WRITE_LOCK_NAME = 'pw-cloud-user-state-write';

let state: SyncStatusState = {
  status: 'local',
  lastSyncedAt: loadCloudSyncMeta().lastSyncedAt,
  errorMessage: null,
  hasConflict: false,
  conflictReason: null,
  conflictRow: null,
};

const listeners = new Set<StatusListener>();
let activeUser: User | null = null;
let runtimeStarted = false;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let throttleRetryTimer: ReturnType<typeof setTimeout> | null = null;
let realtimeChannel: RealtimeChannel | null = null;
let broadcastChannel: BroadcastChannel | null = null;
let syncInFlight: Promise<void> | null = null;
const tabId =
  globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${performance.now().toString(36)}`;

function setState(patch: Partial<SyncStatusState>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) {
    listener(state);
  }
}

export function getSyncState(): SyncStatusState {
  return state;
}

export function subscribeSyncState(listener: StatusListener): () => void {
  listeners.add(listener);
  listener(state);
  return () => {
    listeners.delete(listener);
  };
}

function clearTimers(): void {
  if (debounceTimer !== null) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  if (throttleRetryTimer !== null) {
    clearTimeout(throttleRetryTimer);
    throttleRetryTimer = null;
  }
}

function broadcastPullSignal(updatedAt: string): void {
  try {
    broadcastChannel?.postMessage({ sender: tabId, type: 'cloud_updated', updatedAt });
  } catch {
    // BroadcastChannel unavailable
  }
}

async function runWithWriteLock<T>(fn: () => Promise<T>): Promise<T> {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  if (nav?.locks?.request) {
    return nav.locks.request(WRITE_LOCK_NAME, async () => fn());
  }
  return fn();
}

function buildPushRow(userId: string) {
  const snapshot = readLocalSnapshot();
  const body = {
    user_id: userId,
    schema_version: CLOUD_SCHEMA_VERSION,
    progress: snapshot.progress,
    quiz_answers: snapshot.quizAnswers,
    mastery: snapshot.mastery,
    prefs: snapshot.prefs,
  };
  if (containsSecretFields(body)) {
    throw new Error('Blocked unsafe secret field in sync payload.');
  }
  const serialized = JSON.stringify(body);
  if (payloadTooLarge(serialized)) {
    throw new Error('Learning backup exceeds cloud row limit (1.5 MB).');
  }
  return body;
}

async function fetchCloudRow(userId: string): Promise<CloudUserStateRow | null> {
  const sb = getSupabase();
  if (!sb) return null;

  const { data, error } = await sb
    .from('user_state')
    .select('schema_version, progress, quiz_answers, mastery, prefs, updated_at')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(friendlyAuthError(error));
  }
  return (data as CloudUserStateRow | null) ?? null;
}

function applyCloudRow(row: CloudUserStateRow, applyPrefs: boolean): void {
  applySnapshotToLocalStorage(
    {
      progress: row.progress,
      quizAnswers: row.quiz_answers,
      mastery: row.mastery,
      prefs: row.prefs,
    },
    { applyPrefs },
  );
  const now = new Date().toISOString();
  saveCloudSyncMeta({
    lastSyncedAt: now,
    lastServerUpdatedAt: row.updated_at,
    pendingPush: false,
  });
  setState({
    status: 'synced',
    lastSyncedAt: now,
    errorMessage: null,
    hasConflict: false,
    conflictReason: null,
    conflictRow: null,
  });
}

async function performUpsertPush(user: User, isRetry = false): Promise<boolean> {
  const sb = getSupabase();
  if (!sb) return false;

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    saveCloudSyncMeta({ pendingPush: true });
    setState({ status: 'offline', errorMessage: 'Offline — changes queued for sync.' });
    return false;
  }

  return runWithWriteLock(async () => {
    const body = buildPushRow(user.id);
    const { data, error } = await sb
      .from('user_state')
      .upsert(body, { onConflict: 'user_id' })
      .select('updated_at')
      .single();

    if (error) {
      const msg = error.message ?? '';
      if (msg.includes('WRIGHT_WRITE_THROTTLED') && !isRetry) {
        saveCloudSyncMeta({ pendingPush: true });
        throttleRetryTimer ??= setTimeout(() => {
          throttleRetryTimer = null;
          if (activeUser) {
            void performUpsertPush(activeUser, true);
          }
        }, THROTTLE_RETRY_MS);
        return false;
      }
      throw new Error(friendlyAuthError(error));
    }

    const updatedAt =
      typeof data?.updated_at === 'string' ? data.updated_at : new Date().toISOString();
    const now = new Date().toISOString();
    saveCloudSyncMeta({
      lastSyncedAt: now,
      lastServerUpdatedAt: updatedAt,
      pendingPush: false,
    });
    setState({
      status: 'synced',
      lastSyncedAt: now,
      errorMessage: null,
      hasConflict: false,
      conflictReason: null,
      conflictRow: null,
    });
    broadcastPullSignal(updatedAt);
    return true;
  });
}

function isRowEmpty(row: CloudUserStateRow | null): boolean {
  if (!row) return true;
  return isEmptyCloudLearning(
    normalizeCloudProgress(row.progress),
    normalizeCloudQuizAnswers(row.quiz_answers),
    normalizeCloudMastery(row.mastery),
  );
}

function isCloudNewer(row: CloudUserStateRow | null, lastServerUpdatedAt: string | null): boolean {
  if (!row?.updated_at) return false;
  if (!lastServerUpdatedAt) return true;
  return Date.parse(row.updated_at) > Date.parse(lastServerUpdatedAt);
}

async function executeSyncDecision(user: User): Promise<void> {
  const cloud = await fetchCloudRow(user.id);
  const local = readLocalSnapshot();
  const localEmpty = isEmptyCloudLearning(local.progress, local.quizAnswers, local.mastery);
  const cloudEmpty = isRowEmpty(cloud);
  const meta = loadCloudSyncMeta();

  const decision = decideCloudMerge({
    cloud,
    localEmpty,
    cloudEmpty,
    localDirty: meta.pendingPush,
    cloudNewer: isCloudNewer(cloud, meta.lastServerUpdatedAt),
    hasSyncBaseline: meta.lastServerUpdatedAt !== null,
    cloudSchemaVersion: cloud?.schema_version ?? CLOUD_SCHEMA_VERSION,
  });

  if (decision.action === 'abort_schema') {
    const msg = `Cloud data uses newer format v${decision.schemaVersion}. Update the app before syncing.`;
    setState({ status: 'error', errorMessage: msg });
    emitCloudToast(msg, 'warning');
    return;
  }

  if (decision.action === 'pull' && cloud) {
    const shouldApplyPrefs = Boolean(normalizeCloudPrefs(cloud.prefs));
    applyCloudRow(cloud, shouldApplyPrefs);
    if (decision.reason === 'cloud_has_data') {
      emitCloudToast('Loaded your saved progress from the cloud.', 'success');
    }
    return;
  }

  if (decision.action === 'conflict' && cloud) {
    setState({
      status: 'conflict',
      hasConflict: true,
      conflictReason: decision.reason,
      conflictRow: cloud,
      errorMessage: null,
    });
    return;
  }

  if (decision.action === 'push') {
    await performUpsertPush(user);
    return;
  }

  setState({
    status: 'synced',
    lastSyncedAt: meta.lastSyncedAt ?? new Date().toISOString(),
    errorMessage: null,
    hasConflict: false,
    conflictReason: null,
    conflictRow: null,
  });
}

function handleAccountSwitchIsolation(userId: string): void {
  const prevUserId = loadLastCloudUserId();
  if (prevUserId && prevUserId !== userId) {
    clearLocalLearningStorage();
    clearCloudSyncMeta();
  }
  saveLastCloudUserId(userId);
}

function teardownRealtime(): void {
  const sb = getSupabase();
  if (realtimeChannel && sb) {
    void sb.removeChannel(realtimeChannel);
  }
  realtimeChannel = null;
}

function subscribeRealtimeForUser(user: User): void {
  const sb = getSupabase();
  if (!sb) return;
  teardownRealtime();

  realtimeChannel = sb
    .channel(`pw-user-state-${user.id}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'user_state',
        filter: `user_id=eq.${user.id}`,
      },
      (payload) => {
        const row = payload.new as CloudUserStateRow | undefined;
        if (!row?.updated_at) return;
        const meta = loadCloudSyncMeta();
        if (meta.lastServerUpdatedAt === row.updated_at) return;
        if (meta.pendingPush) {
          setState({
            status: 'conflict',
            hasConflict: true,
            conflictReason: 'diverged',
            conflictRow: row,
          });
          return;
        }
        applyCloudRow(row, true);
      },
    )
    .subscribe();
}

export async function syncOnSignIn(user: User): Promise<void> {
  if (!isCloudConfigured()) return;
  activeUser = user;
  handleAccountSwitchIsolation(user.id);
  subscribeRealtimeForUser(user);

  if (syncInFlight !== null) {
    return syncInFlight;
  }

  setState({ status: 'syncing', errorMessage: null });
  syncInFlight = (async () => {
    try {
      await executeSyncDecision(user);
    } catch (err) {
      const msg = friendlyAuthError(err);
      setState({ status: 'error', errorMessage: msg });
      emitCloudToast(msg, 'error');
    } finally {
      syncInFlight = null;
    }
  })();

  return syncInFlight;
}

export async function pushNow(): Promise<void> {
  if (!activeUser || !isCloudConfigured()) return;
  if (state.hasConflict) {
    emitCloudToast('Resolve the sync conflict in Account first.', 'warning');
    return;
  }
  setState({ status: 'syncing', errorMessage: null });
  try {
    await performUpsertPush(activeUser);
  } catch (err) {
    const msg = friendlyAuthError(err);
    saveCloudSyncMeta({ pendingPush: true });
    setState({ status: 'error', errorMessage: msg });
    emitCloudToast(msg, 'error');
  }
}

export async function flushBeforeSignOut(): Promise<void> {
  clearTimers();
  if (!activeUser || !isCloudConfigured() || state.hasConflict) {
    return;
  }
  const meta = loadCloudSyncMeta();
  if (!meta.pendingPush) return;
  try {
    await performUpsertPush(activeUser);
  } catch {
    // Best-effort flush before sign-out
  }
}

export function onSignedOut(): void {
  clearTimers();
  teardownRealtime();
  activeUser = null;
  setState({
    status: 'local',
    lastSyncedAt: loadCloudSyncMeta().lastSyncedAt,
    errorMessage: null,
    hasConflict: false,
    conflictReason: null,
    conflictRow: null,
  });
}

export function onAccountDeleted(): void {
  clearCloudSyncMeta();
  saveLastCloudUserId(null);
  onSignedOut();
}

export async function resolveConflictKeepLocal(): Promise<void> {
  if (!activeUser) return;
  setState({
    status: 'syncing',
    errorMessage: null,
    hasConflict: false,
    conflictReason: null,
    conflictRow: null,
  });
  saveCloudSyncMeta({ pendingPush: true });
  try {
    await performUpsertPush(activeUser);
    emitCloudToast('Kept this device’s data and updated the cloud.', 'success');
  } catch (err) {
    setState({ status: 'error', errorMessage: friendlyAuthError(err) });
  }
}

export function resolveConflictUseCloud(): void {
  const row = state.conflictRow;
  if (!row) return;
  applyCloudRow(row, true);
  emitCloudToast('Replaced local data with your cloud backup.', 'success');
}

function scheduleDebouncedPush(delayMs: number): void {
  saveCloudSyncMeta({ pendingPush: true });
  if (!activeUser || !isCloudConfigured() || state.hasConflict) return;

  if (debounceTimer !== null) {
    clearTimeout(debounceTimer);
  }
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    void pushNow();
  }, delayMs);
}

export function startCloudSyncRuntime(): () => void {
  if (runtimeStarted || globalThis.window === undefined) {
    return () => undefined;
  }
  runtimeStarted = true;

  const onLearningWrite = (evt: Event) => {
    const source = (evt as CustomEvent<string>).detail;
    const delay = source === 'theme' || source === 'shuffle' ? PREF_DEBOUNCE_MS : LEARNING_DEBOUNCE_MS;
    scheduleDebouncedPush(delay);
  };

  const flushPendingOnHide = () => {
    if (!activeUser || !isCloudConfigured() || state.hasConflict) return;
    if (!loadCloudSyncMeta().pendingPush) return;
    clearTimers();
    void pushNow();
  };

  const onVisibilityOrOnline = () => {
    if (document.visibilityState === 'hidden') {
      flushPendingOnHide();
      return;
    }
    if (!activeUser) return;
    if (loadCloudSyncMeta().pendingPush) {
      void pushNow();
    } else {
      void syncOnSignIn(activeUser);
    }
  };

  globalThis.window.addEventListener(LEARNING_WRITE_EVENT, onLearningWrite);
  globalThis.window.addEventListener('online', onVisibilityOrOnline);
  globalThis.window.addEventListener('pagehide', flushPendingOnHide);
  document.addEventListener('visibilitychange', onVisibilityOrOnline);

  if (typeof BroadcastChannel !== 'undefined') {
    broadcastChannel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    broadcastChannel.onmessage = (evt: MessageEvent<{ sender?: string; type?: string }>) => {
      if (evt.data?.sender === tabId) return;
      if (evt.data?.type === 'cloud_updated' && activeUser) {
        void syncOnSignIn(activeUser);
      }
    };
  }

  return () => {
    runtimeStarted = false;
    clearTimers();
    teardownRealtime();
    globalThis.window.removeEventListener(LEARNING_WRITE_EVENT, onLearningWrite);
    globalThis.window.removeEventListener('online', onVisibilityOrOnline);
    globalThis.window.removeEventListener('pagehide', flushPendingOnHide);
    document.removeEventListener('visibilitychange', onVisibilityOrOnline);
    broadcastChannel?.close();
    broadcastChannel = null;
  };
}
