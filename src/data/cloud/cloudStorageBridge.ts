import { topics } from '../static/topics';
import {
  normalizeCloudMastery,
  normalizeCloudPrefs,
  normalizeCloudProgress,
  normalizeCloudQuizAnswers,
  type CloudMasteryBlob,
  type CloudPrefsBlob,
  type CloudProgressBlob,
} from '../../core/use-cases/CloudSyncMergeUseCase';
import { emitCloudProgressApplied, withLearningWriteQuiet } from './cloudEvents';

export const PROGRESS_STORAGE_KEY = 'pw-learning-progress';
export const TOUCHED_TOPICS_KEY = 'pw-touched-topics';
export const MASTERY_STORAGE_KEY = 'pw-question-mastery';
export const CODE_DRILLS_KEY = 'pw-code-drills';
export const THEME_STORAGE_KEY = 'pw-theme';
export const QUIZ_ANSWER_PREFIX = 'quiz-answers:';

export interface LocalSnapshot {
  progress: CloudProgressBlob;
  quizAnswers: Record<string, Record<string, number>>;
  mastery: CloudMasteryBlob;
  prefs: CloudPrefsBlob;
}

function readJsonRecord(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function readAllQuizAnswers(): Record<string, Record<string, number>> {
  const collected: Record<string, unknown> = {};
  const knownFiles = new Set(topics.map((t) => t.file));

  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k?.startsWith(QUIZ_ANSWER_PREFIX)) {
        knownFiles.add(k.slice(QUIZ_ANSWER_PREFIX.length));
      }
    }
  } catch {
    // Ignore enumeration error cleanly
  }

  for (const file of knownFiles) {
    const parsed = readJsonRecord(`${QUIZ_ANSWER_PREFIX}${file}`);
    if (parsed) {
      collected[file] = parsed;
    }
  }

  return normalizeCloudQuizAnswers(collected);
}

function readRawTheme(): string | null {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function readLocalSnapshot(): LocalSnapshot {
  const completedTopics = readJsonRecord(PROGRESS_STORAGE_KEY);
  const touchedTopics = readJsonRecord(TOUCHED_TOPICS_KEY);
  const progress = normalizeCloudProgress({ completedTopics, touchedTopics });

  const records = readJsonRecord(MASTERY_STORAGE_KEY);
  const completedCodeDrills = readJsonRecord(CODE_DRILLS_KEY);
  const mastery = normalizeCloudMastery({ records, completedCodeDrills });

  const prefs = normalizeCloudPrefs({ theme: readRawTheme() }) ?? { theme: 'dark' };

  return {
    progress,
    quizAnswers: readAllQuizAnswers(),
    mastery,
    prefs,
  };
}

function removeAllQuizAnswerKeys(): void {
  const keysToRemove: string[] = [];
  for (let i = 0; i < localStorage.length; i += 1) {
    const k = localStorage.key(i);
    if (k?.startsWith(QUIZ_ANSWER_PREFIX)) {
      keysToRemove.push(k);
    }
  }
  for (const t of topics) {
    keysToRemove.push(`${QUIZ_ANSWER_PREFIX}${t.file}`);
  }
  for (const key of new Set(keysToRemove)) {
    localStorage.removeItem(key);
  }
}

export function applySnapshotToLocalStorage(
  raw: {
    progress?: unknown;
    quizAnswers?: unknown;
    mastery?: unknown;
    prefs?: unknown;
  },
  options: { applyPrefs?: boolean } = {},
): void {
  const progress = normalizeCloudProgress(raw.progress);
  const quizAnswers = normalizeCloudQuizAnswers(raw.quizAnswers);
  const mastery = normalizeCloudMastery(raw.mastery);
  const prefs = options.applyPrefs ? normalizeCloudPrefs(raw.prefs) : null;

  withLearningWriteQuiet(() => {
    try {
      localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress.completedTopics));
      localStorage.setItem(TOUCHED_TOPICS_KEY, JSON.stringify(progress.touchedTopics));
      removeAllQuizAnswerKeys();
      for (const [topicFile, answers] of Object.entries(quizAnswers)) {
        localStorage.setItem(`${QUIZ_ANSWER_PREFIX}${topicFile}`, JSON.stringify(answers));
      }
      localStorage.setItem(MASTERY_STORAGE_KEY, JSON.stringify(mastery.records));
      localStorage.setItem(CODE_DRILLS_KEY, JSON.stringify(mastery.completedCodeDrills));
      if (prefs) {
        localStorage.setItem(THEME_STORAGE_KEY, prefs.theme);
        document.documentElement.dataset.theme = prefs.theme;
      }
    } catch {
      // Ignore storage quota errors
    }
  });

  emitCloudProgressApplied();
}

export function clearLocalLearningStorage(): void {
  withLearningWriteQuiet(() => {
    try {
      localStorage.removeItem(PROGRESS_STORAGE_KEY);
      localStorage.removeItem(TOUCHED_TOPICS_KEY);
      removeAllQuizAnswerKeys();
      localStorage.removeItem(MASTERY_STORAGE_KEY);
      localStorage.removeItem(CODE_DRILLS_KEY);
    } catch {
      // Ignore storage errors
    }
  });

  emitCloudProgressApplied();
}
