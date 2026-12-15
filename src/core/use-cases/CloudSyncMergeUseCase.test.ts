import { describe, expect, it } from 'vitest';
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
  summarizeLearningCounts,
} from './CloudSyncMergeUseCase';

describe('CloudSyncMergeUseCase', () => {
  it('aborts writes when cloud schema version is newer than client', () => {
    const decision = decideCloudMerge({
      cloud: {
        schema_version: CLOUD_SCHEMA_VERSION + 1,
        progress: {},
        quiz_answers: {},
        mastery: {},
        updated_at: '2026-12-13T10:00:00.000Z',
      },
      localEmpty: false,
      cloudEmpty: false,
      localDirty: true,
      cloudNewer: true,
      hasSyncBaseline: true,
      cloudSchemaVersion: CLOUD_SCHEMA_VERSION + 1,
    });

    expect(decision).toEqual({
      action: 'abort_schema',
      schemaVersion: CLOUD_SCHEMA_VERSION + 1,
    });
  });

  it('pushes local learning for new/empty DB user and pulls saved data when local is empty', () => {
    expect(
      decideCloudMerge({
        cloud: null,
        localEmpty: false,
        cloudEmpty: true,
        localDirty: false,
        cloudNewer: false,
        hasSyncBaseline: false,
        cloudSchemaVersion: CLOUD_SCHEMA_VERSION,
      }),
    ).toEqual({ action: 'push' });

    expect(
      decideCloudMerge({
        cloud: {
          schema_version: 1,
          progress: { completedTopics: { 'pw-why-playwright.html': 123 } },
          quiz_answers: {},
          mastery: {},
          updated_at: '2026-12-13T10:00:00.000Z',
        },
        localEmpty: true,
        cloudEmpty: false,
        localDirty: false,
        cloudNewer: true,
        hasSyncBaseline: false,
        cloudSchemaVersion: CLOUD_SCHEMA_VERSION,
      }),
    ).toEqual({ action: 'pull', reason: 'cloud_has_data' });
  });

  it('asks user to choose local vs saved data when signing in from unlinked local state with existing DB data', () => {
    expect(
      decideCloudMerge({
        cloud: {
          schema_version: 1,
          progress: { completedTopics: { 'pw-locators.html': 123 } },
          quiz_answers: {},
          mastery: {},
          updated_at: '2026-12-13T12:00:00.000Z',
        },
        localEmpty: false,
        cloudEmpty: false,
        localDirty: false,
        cloudNewer: true,
        hasSyncBaseline: false,
        cloudSchemaVersion: CLOUD_SCHEMA_VERSION,
      }),
    ).toEqual({ action: 'conflict', reason: 'initial_link' });
  });

  it('detects two-sided conflict when previously synced device and cloud both changed', () => {
    expect(
      decideCloudMerge({
        cloud: {
          schema_version: 1,
          progress: {},
          quiz_answers: {},
          mastery: {},
          updated_at: '2026-12-13T12:00:00.000Z',
        },
        localEmpty: false,
        cloudEmpty: false,
        localDirty: true,
        cloudNewer: true,
        hasSyncBaseline: true,
        cloudSchemaVersion: CLOUD_SCHEMA_VERSION,
      }),
    ).toEqual({ action: 'conflict', reason: 'diverged' });
  });

  it('normalizes payloads and rejects secret keys or oversized payloads', () => {
    const progress = normalizeCloudProgress({
      completedTopics: { 'a.html': 100, bad: 'x' },
      touchedTopics: { 'b.html': 200 },
    });
    const quiz = normalizeCloudQuizAnswers({
      'a.html': { 'Q1?': 2, bad: -1 },
    });
    const mastery = normalizeCloudMastery({
      records: { 'a.html::Q1?': { correctStreak: 2, attempts: 3, misses: 1, lastAnsweredAt: 100 } },
      completedCodeDrills: ['drill-1', 'drill-1'],
    });
    expect(progress).toEqual({ completedTopics: { 'a.html': 100 }, touchedTopics: { 'b.html': 200 } });
    expect(quiz).toEqual({ 'a.html': { 'Q1?': 2 } });
    expect(mastery.completedCodeDrills).toEqual(['drill-1']);
    expect(normalizeCloudPrefs({ theme: 'light' })).toEqual({ theme: 'light' });
    expect(
      normalizeCloudPrefs({
        theme: 'dark',
        quizShuffleSeeds: { 'a.html': '17000-42', bad: 123 },
      }),
    ).toEqual({
      theme: 'dark',
      quizShuffleSeeds: { 'a.html': '17000-42' },
    });
    expect(isEmptyCloudLearning(progress, quiz, mastery)).toBe(false);
    expect(containsSecretFields({ nested: { apiKey: 'sk-123' } })).toBe(true);
    expect(containsSecretFields({ progress })).toBe(false);
    expect(payloadTooLarge('a'.repeat(100))).toBe(false);
    expect(summarizeLearningCounts(progress, quiz, mastery)).toEqual({
      completedTopics: 1,
      touchedTopics: 1,
      quizAnswers: 1,
      masteredQuestions: 0,
      completedDrills: 1,
    });
  });
});
