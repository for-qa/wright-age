import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { isCloudConfigured } from '../../data/cloud/supabaseClient';
import {
  deleteMyAccount,
  establishSessionFromUrl,
  getSession,
  registrationSeatInfo,
  signInWithGoogle,
  signOut,
  subscribeAuth,
  type SeatInfo,
} from '../../data/cloud/cloudAuth';
import {
  flushBeforeSignOut,
  getSyncState,
  onAccountDeleted,
  onSignedOut,
  pushNow,
  resolveConflictKeepLocal,
  resolveConflictUseCloud,
  subscribeSyncState,
  syncOnSignIn,
  type SyncStatusState,
} from '../../data/cloud/cloudSync';
import { emitCloudToast, friendlyAuthError } from '../../data/cloud/cloudEvents';

export interface CloudSessionState {
  configured: boolean;
  loading: boolean;
  session: Session | null;
  user: User | null;
  sync: SyncStatusState;
  seatInfo: SeatInfo | null;
  busy: boolean;
  signIn: () => Promise<void>;
  handleSignOut: () => Promise<void>;
  syncNow: () => Promise<void>;
  keepLocal: () => Promise<void>;
  useCloud: () => void;
  deleteAccount: () => Promise<boolean>;
  refreshSeats: () => Promise<void>;
}

export const CloudSessionContext = createContext<CloudSessionState | null>(null);

export function useCloudSessionContext(): CloudSessionState {
  const ctx = useContext(CloudSessionContext);
  if (!ctx) {
    throw new Error('useCloudSessionContext must be used inside CloudSessionProvider');
  }
  return ctx;
}

export function useCloudSession(): CloudSessionState {
  const configured = isCloudConfigured();
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState<boolean>(configured);
  const [sync, setSync] = useState<SyncStatusState>(() => getSyncState());
  const [seatInfo, setSeatInfo] = useState<SeatInfo | null>(null);
  const [busy, setBusy] = useState(false);

  const refreshSeats = useCallback(async () => {
    if (!configured) return;
    const info = await registrationSeatInfo();
    setSeatInfo(info);
  }, [configured]);

  useEffect(() => {
    const unsubSync = subscribeSyncState(setSync);
    if (!configured) {
      return () => {
        unsubSync();
      };
    }

    let active = true;

    const init = async () => {
      try {
        const s = await establishSessionFromUrl();
        if (!active) return;
        setSession(s);
        if (s?.user) {
          void syncOnSignIn(s.user);
        } else {
          void refreshSeats();
        }
      } catch (err) {
        if (active) {
          emitCloudToast(friendlyAuthError(err), 'error');
        }
        const fallback = await getSession();
        if (active) setSession(fallback);
      } finally {
        if (active) setLoading(false);
      }
    };

    void init();

    const unsubAuth = subscribeAuth((event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      if (nextSession?.user && (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED')) {
        void syncOnSignIn(nextSession.user);
      } else if (event === 'SIGNED_OUT') {
        onSignedOut();
        void refreshSeats();
      }
    });

    return () => {
      active = false;
      unsubAuth();
      unsubSync();
    };
  }, [configured, refreshSeats]);

  const signIn = useCallback(async () => {
    if (!configured) return;
    setBusy(true);
    try {
      const info = await registrationSeatInfo();
      setSeatInfo(info);
      if (!info.open) {
        emitCloudToast(
          `Beta seats are full (${info.current}/${info.max}). Your progress stays saved on this device.`,
          'warning',
        );
        return;
      }
      await signInWithGoogle();
    } catch (err) {
      emitCloudToast(friendlyAuthError(err), 'error');
    } finally {
      setBusy(false);
    }
  }, [configured]);

  const handleSignOut = useCallback(async () => {
    setBusy(true);
    try {
      await flushBeforeSignOut();
      await signOut();
      onSignedOut();
      emitCloudToast('Signed out cleanly.', 'info');
    } catch (err) {
      emitCloudToast(friendlyAuthError(err), 'error');
    } finally {
      setBusy(false);
    }
  }, []);

  const syncNow = useCallback(async () => {
    setBusy(true);
    try {
      await pushNow();
    } finally {
      setBusy(false);
    }
  }, []);

  const keepLocal = useCallback(async () => {
    setBusy(true);
    try {
      await resolveConflictKeepLocal();
    } finally {
      setBusy(false);
    }
  }, []);

  const useCloud = useCallback(() => {
    resolveConflictUseCloud();
  }, []);

  const deleteAccount = useCallback(async (): Promise<boolean> => {
    setBusy(true);
    try {
      await deleteMyAccount();
      onAccountDeleted();
      emitCloudToast('Cloud account and saved progress deleted.', 'success');
      return true;
    } catch (err) {
      emitCloudToast(friendlyAuthError(err), 'error');
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  return {
    configured,
    loading,
    session,
    user: session?.user ?? null,
    sync,
    seatInfo,
    busy,
    signIn,
    handleSignOut,
    syncNow,
    keepLocal,
    useCloud,
    deleteAccount,
    refreshSeats,
  };
}
