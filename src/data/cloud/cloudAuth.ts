import type { Session, User } from '@supabase/supabase-js';
import { getSupabase, isCloudConfigured } from './supabaseClient';
import { friendlyAuthError } from './cloudEvents';

export interface SeatInfo {
  current: number;
  max: number;
  open: boolean;
}

export interface UserDisplayProfile {
  name: string;
  email: string;
  avatarUrl: string | null;
  initials: string;
}

let inFlightExchange: Promise<Session | null> | null = null;

function buildRedirectUrl(): string {
  const { origin, pathname } = globalThis.window.location;
  return `${origin}${pathname}`;
}

export function stripAuthCallbackParamsFromUrl(): void {
  if (globalThis.window === undefined) {
    return;
  }
  const url = new URL(globalThis.window.location.href);
  const authKeys = ['code', 'state', 'error', 'error_description', 'error_code'];
  let changed = false;

  for (const key of authKeys) {
    if (url.searchParams.has(key)) {
      url.searchParams.delete(key);
      changed = true;
    }
  }

  if (changed) {
    const search = url.searchParams.toString();
    const nextSearch = search ? `?${search}` : '';
    const nextHash = url.hash || '#/';
    globalThis.window.history.replaceState(null, '', `${url.pathname}${nextSearch}${nextHash}`);
  }
}

export async function registrationSeatInfo(): Promise<SeatInfo> {
  const sb = getSupabase();
  if (!sb) {
    return { current: 0, max: 50, open: true };
  }
  try {
    const { data, error } = await sb.rpc('registration_seat_info');
    if (error || !data) {
      return { current: 0, max: 50, open: true };
    }
    const row = Array.isArray(data) ? data[0] : data;
    const current = Number(row?.used ?? row?.current_users ?? row?.current ?? 0);
    const max = Number(row?.cap ?? row?.max_users ?? row?.max ?? 50);
    const open =
      typeof row?.open === 'boolean' ? row.open : Number.isFinite(current) && current < max;
    return { current, max, open };
  } catch {
    return { current: 0, max: 50, open: true };
  }
}

export async function registrationOpen(): Promise<boolean> {
  const info = await registrationSeatInfo();
  return info.open;
}

export async function signInWithGoogle(): Promise<void> {
  const sb = getSupabase();
  if (!sb) {
    throw new Error('Cloud sync is not configured for this build.');
  }
  const { error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: buildRedirectUrl(),
      queryParams: {
        prompt: 'select_account',
      },
    },
  });
  if (error) {
    throw new Error(friendlyAuthError(error));
  }
}

export async function signOut(): Promise<void> {
  const sb = getSupabase();
  if (!sb) {
    return;
  }
  await sb.auth.signOut();
}

export async function deleteMyAccount(): Promise<void> {
  const sb = getSupabase();
  if (!sb) {
    throw new Error('Cloud sync is not configured.');
  }
  const { error } = await sb.rpc('delete_my_account');
  if (error) {
    throw new Error(friendlyAuthError(error));
  }
  await sb.auth.signOut();
}

export async function getSession(): Promise<Session | null> {
  const sb = getSupabase();
  if (!sb) {
    return null;
  }
  const { data } = await sb.auth.getSession();
  return data.session ?? null;
}

export async function establishSessionFromUrl(): Promise<Session | null> {
  if (!isCloudConfigured() || globalThis.window === undefined) {
    return null;
  }
  const sb = getSupabase();
  if (!sb) {
    return null;
  }

  const params = new URLSearchParams(globalThis.window.location.search);
  const authError = params.get('error_description') ?? params.get('error');
  if (authError) {
    stripAuthCallbackParamsFromUrl();
    throw new Error(friendlyAuthError(authError));
  }

  const code = params.get('code');
  if (!code) {
    return getSession();
  }

  if (inFlightExchange !== null) {
    return inFlightExchange;
  }

  inFlightExchange = (async () => {
    try {
      const { data, error } = await sb.auth.exchangeCodeForSession(code);
      if (error) {
        throw new Error(friendlyAuthError(error));
      }
      return data.session ?? null;
    } finally {
      stripAuthCallbackParamsFromUrl();
      inFlightExchange = null;
    }
  })();

  return inFlightExchange;
}

export function subscribeAuth(
  onChange: (event: string, session: Session | null) => void,
): () => void {
  const sb = getSupabase();
  if (!sb) {
    return () => undefined;
  }
  const {
    data: { subscription },
  } = sb.auth.onAuthStateChange((event, session) => {
    onChange(event, session);
  });
  return () => {
    subscription.unsubscribe();
  };
}

export function displayUser(user: User | null | undefined): UserDisplayProfile {
  if (!user) {
    return {
      name: 'Guest Learner',
      email: '',
      avatarUrl: null,
      initials: 'GL',
    };
  }
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const rawName =
    (typeof meta.full_name === 'string' && meta.full_name) ||
    (typeof meta.name === 'string' && meta.name) ||
    user.email?.split('@')[0] ||
    'Playwright Learner';
  const email = user.email ?? '';
  const avatarUrl =
    (typeof meta.avatar_url === 'string' && meta.avatar_url) ||
    (typeof meta.picture === 'string' && meta.picture) ||
    null;

  const words = rawName.trim().split(/\s+/).filter(Boolean);
  const initials =
    words.length >= 2
      ? `${words[0][0]}${words[1][0]}`.toUpperCase()
      : rawName.slice(0, 2).toUpperCase();

  return {
    name: rawName,
    email,
    avatarUrl,
    initials: initials || 'PW',
  };
}
