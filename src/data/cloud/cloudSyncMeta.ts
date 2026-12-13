const CLOUD_SYNC_META_KEY = 'pw-cloud-sync-meta-v1';
const LAST_CLOUD_USER_KEY = 'pw-cloud-last-user-v1';

export interface CloudSyncMeta {
  lastSyncedAt: string | null;
  lastServerUpdatedAt: string | null;
  pendingPush: boolean;
}

const DEFAULT_META: CloudSyncMeta = {
  lastSyncedAt: null,
  lastServerUpdatedAt: null,
  pendingPush: false,
};

export function loadCloudSyncMeta(): CloudSyncMeta {
  try {
    const raw = localStorage.getItem(CLOUD_SYNC_META_KEY);
    if (!raw) {
      return { ...DEFAULT_META };
    }
    const parsed = JSON.parse(raw) as Partial<CloudSyncMeta>;
    return {
      lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null,
      lastServerUpdatedAt:
        typeof parsed.lastServerUpdatedAt === 'string' ? parsed.lastServerUpdatedAt : null,
      pendingPush: Boolean(parsed.pendingPush),
    };
  } catch {
    return { ...DEFAULT_META };
  }
}

export function saveCloudSyncMeta(patch: Partial<CloudSyncMeta>): CloudSyncMeta {
  const next: CloudSyncMeta = {
    ...loadCloudSyncMeta(),
    ...patch,
  };
  try {
    localStorage.setItem(CLOUD_SYNC_META_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors cleanly
  }
  return next;
}

export function clearCloudSyncMeta(): void {
  try {
    localStorage.removeItem(CLOUD_SYNC_META_KEY);
  } catch {
    // Ignore storage access errors cleanly
  }
}

export function loadLastCloudUserId(): string | null {
  try {
    const value = localStorage.getItem(LAST_CLOUD_USER_KEY);
    return value?.trim() || null;
  } catch {
    return null;
  }
}

export function saveLastCloudUserId(userId: string | null): void {
  try {
    if (userId) {
      localStorage.setItem(LAST_CLOUD_USER_KEY, userId);
    } else {
      localStorage.removeItem(LAST_CLOUD_USER_KEY);
    }
  } catch {
    // Ignore storage access errors cleanly
  }
}
