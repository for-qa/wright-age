import { beforeEach, describe, expect, it } from 'vitest';
import {
  exportLocalBackupJson,
  importLocalBackupJson,
} from './dataBackup';
import {
  CODE_DRILLS_KEY,
  MASTERY_STORAGE_KEY,
  PROGRESS_STORAGE_KEY,
  QUIZ_ANSWER_PREFIX,
  THEME_STORAGE_KEY,
  TOUCHED_TOPICS_KEY,
} from './cloudStorageBridge';

describe('dataBackup export and import', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('exports and restores progress, quiz answers, mastery, drills, and theme cleanly', () => {
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify({ 'pw-locators.html': 1700000001 }));
    localStorage.setItem(TOUCHED_TOPICS_KEY, JSON.stringify({ 'pw-locators.html': 1700000002 }));
    localStorage.setItem(`${QUIZ_ANSWER_PREFIX}pw-locators.html`, JSON.stringify({ q1: 2 }));
    localStorage.setItem(
      MASTERY_STORAGE_KEY,
      JSON.stringify({
        'pw-locators.html::q1': {
          correctStreak: 2,
          attempts: 2,
          misses: 0,
          lastAnsweredAt: 1700000003,
        },
      }),
    );
    localStorage.setItem(CODE_DRILLS_KEY, JSON.stringify(['drill-role']));
    localStorage.setItem(THEME_STORAGE_KEY, 'light');

    const exported = exportLocalBackupJson();
    localStorage.clear();

    const summary = importLocalBackupJson(exported);
    expect(summary).toEqual({
      completedTopics: 1,
      quizTopics: 1,
      masteryRecords: 1,
      completedDrills: 1,
    });
    expect(JSON.parse(localStorage.getItem(PROGRESS_STORAGE_KEY) ?? '{}')).toEqual({
      'pw-locators.html': 1700000001,
    });
    expect(JSON.parse(localStorage.getItem(`${QUIZ_ANSWER_PREFIX}pw-locators.html`) ?? '{}')).toEqual(
      { q1: 2 },
    );
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
  });

  it('rejects backups with unexpected secret fields or wrong app tag', () => {
    expect(() =>
      importLocalBackupJson(JSON.stringify({ app: 'other-app', schemaVersion: 1 })),
    ).toThrow(/does not match/);

    expect(() =>
      importLocalBackupJson(
        JSON.stringify({
          app: 'wright-age',
          schemaVersion: 1,
          progress: { apiKey: 'sk-secret' },
        }),
      ),
    ).toThrow(/secret/);
  });
});
