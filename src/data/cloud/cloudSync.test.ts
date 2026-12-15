import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@supabase/supabase-js';
import {
  PROGRESS_STORAGE_KEY,
  QUIZ_ANSWER_PREFIX,
  TOUCHED_TOPICS_KEY,
} from './cloudStorageBridge';
import { saveLastCloudUserId } from './cloudSyncMeta';

let mockCloudRow: Record<string, unknown> | null = null;
const mockUpsertSpy = vi.fn(async (body: Record<string, unknown>) => ({
  data: { updated_at: '2026-12-15T12:00:00.000Z', body },
  error: null,
}));

vi.mock('./supabaseClient', () => ({
  isCloudConfigured: () => true,
  getSupabase: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: mockCloudRow, error: null }),
        }),
      }),
      upsert: (body: Record<string, unknown>) => ({
        select: () => ({
          single: () => mockUpsertSpy(body),
        }),
      }),
    }),
    channel: () => ({
      on: function onChain() {
        return this;
      },
      subscribe: () => ({}),
    }),
    removeChannel: vi.fn(),
  }),
}));

import {
  getSyncState,
  onSignedOut,
  resolveConflictUseCloud,
  syncOnSignIn,
} from './cloudSync';

function makeUser(id: string): User {
  return { id, app_metadata: {}, user_metadata: {}, aud: 'authenticated', created_at: '' };
}

describe('cloudSync login merge flows', () => {
  beforeEach(() => {
    localStorage.clear();
    mockCloudRow = null;
    mockUpsertSpy.mockClear();
    onSignedOut();
  });

  it('pushes local data directly when a new user logs in with an empty cloud row', async () => {
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify({ 'pw-locators.html': 100 }));
    localStorage.setItem(TOUCHED_TOPICS_KEY, JSON.stringify({ 'pw-locators.html': 100 }));

    await syncOnSignIn(makeUser('new-user'));

    expect(getSyncState().hasConflict).toBe(false);
    expect(getSyncState().status).toBe('synced');
    expect(mockUpsertSpy).toHaveBeenCalledTimes(1);
    expect(mockUpsertSpy.mock.calls[0]?.[0]).toMatchObject({
      user_id: 'new-user',
      progress: { completedTopics: { 'pw-locators.html': 100 } },
    });
  });

  it('asks the user to choose local vs saved data instead of overwriting on unlinked login', async () => {
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify({ 'pw-why-playwright.html': 111 }));
    mockCloudRow = {
      schema_version: 1,
      progress: { completedTopics: { 'pw-locators.html': 222 }, touchedTopics: {} },
      quiz_answers: { 'pw-locators.html': { q1: 1 } },
      mastery: { records: {}, completedCodeDrills: [] },
      updated_at: '2026-12-15T10:00:00.000Z',
    };

    await syncOnSignIn(makeUser('existing-user'));

    expect(getSyncState().hasConflict).toBe(true);
    expect(getSyncState().conflictReason).toBe('initial_link');
    // Local progress must still be intact until user decides
    expect(JSON.parse(localStorage.getItem(PROGRESS_STORAGE_KEY) ?? '{}')).toEqual({
      'pw-why-playwright.html': 111,
    });

    resolveConflictUseCloud();
    expect(getSyncState().hasConflict).toBe(false);
    expect(JSON.parse(localStorage.getItem(PROGRESS_STORAGE_KEY) ?? '{}')).toEqual({
      'pw-locators.html': 222,
    });
    expect(JSON.parse(localStorage.getItem(`${QUIZ_ANSWER_PREFIX}pw-locators.html`) ?? '{}')).toEqual(
      { q1: 1 },
    );
  });

  it('loads the newly logged-in user data with zero conflict when switching accounts', async () => {
    saveLastCloudUserId('user-A');
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify({ 'pw-why-playwright.html': 111 }));

    mockCloudRow = {
      schema_version: 1,
      progress: { completedTopics: { 'pw-assertions.html': 333 }, touchedTopics: {} },
      quiz_answers: {},
      mastery: { records: {}, completedCodeDrills: [] },
      updated_at: '2026-12-15T11:00:00.000Z',
    };

    await syncOnSignIn(makeUser('user-B'));

    expect(getSyncState().hasConflict).toBe(false);
    expect(getSyncState().status).toBe('synced');
    expect(JSON.parse(localStorage.getItem(PROGRESS_STORAGE_KEY) ?? '{}')).toEqual({
      'pw-assertions.html': 333,
    });
  });
});
