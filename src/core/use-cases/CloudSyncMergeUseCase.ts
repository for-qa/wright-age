import type { MasteryBox, MasteryMap } from '../entities/QuestionMastery';
import type { QuizAnswersByTopic } from './TopicQuizProgressUseCase';

export const CLOUD_SCHEMA_VERSION = 1;

/** Reject pushes larger than 1.5 MB to protect DB row size. */
export const MAX_CLOUD_PAYLOAD_BYTES = 1.5 * 1024 * 1024;

export interface CloudProgressBlob {
  readonly completedTopics: Record<string, number>;
  readonly touchedTopics: Record<string, number>;
}

export interface CloudMasteryBlob {
  readonly records: MasteryMap;
  readonly completedCodeDrills: string[];
}

export interface CloudPrefsBlob {
  readonly theme: 'dark' | 'light';
  readonly quizShuffleSeeds?: Record<string, string>;
}

export interface CloudUserStateRow {
  readonly schema_version: number;
  readonly progress: unknown;
  readonly quiz_answers: unknown;
  readonly mastery: unknown;
  readonly prefs?: unknown;
  readonly updated_at: string;
}

export type ConflictReason = 'initial_link' | 'diverged';

export type MergeDecision =
  | { readonly action: 'abort_schema'; readonly schemaVersion: number }
  | { readonly action: 'push' }
  | { readonly action: 'pull'; readonly reason: 'cloud_has_data' | 'cloud_newer' }
  | { readonly action: 'conflict'; readonly reason: ConflictReason }
  | { readonly action: 'noop' };

export interface MergeInputs {
  readonly cloud: CloudUserStateRow | null;
  readonly localEmpty: boolean;
  readonly cloudEmpty: boolean;
  readonly localDirty: boolean;
  readonly cloudNewer: boolean;
  readonly hasSyncBaseline: boolean;
  readonly cloudSchemaVersion: number;
}

export interface LearningCountsSummary {
  readonly completedTopics: number;
  readonly touchedTopics: number;
  readonly quizAnswers: number;
  readonly masteredQuestions: number;
  readonly completedDrills: number;
}

const SECRET_KEYS = new Set(['apikey', 'rememberkey', 'authorization', 'secret', 'password', 'token']);

function normalizeTimestampMap(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
      out[k] = v;
    }
  }
  return out;
}

export function normalizeCloudProgress(raw: unknown): CloudProgressBlob {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { completedTopics: {}, touchedTopics: {} };
  }
  const parsed = raw as Partial<CloudProgressBlob>;
  return {
    completedTopics: normalizeTimestampMap(parsed.completedTopics),
    touchedTopics: normalizeTimestampMap(parsed.touchedTopics),
  };
}

export function normalizeCloudQuizAnswers(raw: unknown): Record<string, Record<string, number>> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, Record<string, number>> = {};
  for (const [topicFile, rawMap] of Object.entries(raw as Record<string, unknown>)) {
    if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) continue;
    const topicAnswers: Record<string, number> = {};
    for (const [qKey, idx] of Object.entries(rawMap as Record<string, unknown>)) {
      if (typeof idx === 'number' && Number.isInteger(idx) && idx >= 0) {
        topicAnswers[qKey] = idx;
      }
    }
    if (Object.keys(topicAnswers).length > 0) {
      out[topicFile] = topicAnswers;
    }
  }
  return out;
}

function toMasteryBox(value: unknown): MasteryBox | null {
  if (value === 0 || value === 1 || value === 2 || value === 3) {
    return value;
  }
  return null;
}

export function normalizeCloudMastery(raw: unknown): CloudMasteryBlob {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { records: {}, completedCodeDrills: [] };
  }
  const parsed = raw as Partial<CloudMasteryBlob>;
  const records: MasteryMap = {};
  if (parsed.records && typeof parsed.records === 'object' && !Array.isArray(parsed.records)) {
    for (const [id, rec] of Object.entries(parsed.records as Record<string, unknown>)) {
      if (!rec || typeof rec !== 'object' || Array.isArray(rec)) continue;
      const r = rec as Record<string, unknown>;
      const correctStreak = toMasteryBox(r.correctStreak);
      if (
        correctStreak !== null &&
        typeof r.attempts === 'number' &&
        typeof r.misses === 'number' &&
        typeof r.lastAnsweredAt === 'number'
      ) {
        records[id] = {
          correctStreak,
          attempts: r.attempts,
          misses: r.misses,
          lastAnsweredAt: r.lastAnsweredAt,
        };
      }
    }
  }
  const completedCodeDrills = Array.isArray(parsed.completedCodeDrills)
    ? [...new Set(parsed.completedCodeDrills.filter((x): x is string => typeof x === 'string'))]
    : [];
  return { records, completedCodeDrills };
}

function normalizeShuffleSeeds(raw: unknown): Record<string, string> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, string> = {};
  for (const [topicFile, seed] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof seed === 'string' && seed.trim().length > 0 && seed.length <= 64) {
      out[topicFile] = seed.trim();
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function normalizeCloudPrefs(raw: unknown): CloudPrefsBlob | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const theme = record.theme;
  if (theme !== 'dark' && theme !== 'light') return null;
  const quizShuffleSeeds = normalizeShuffleSeeds(record.quizShuffleSeeds);
  return quizShuffleSeeds ? { theme, quizShuffleSeeds } : { theme };
}

export function isEmptyCloudLearning(
  progress: CloudProgressBlob,
  quizAnswers: QuizAnswersByTopic,
  mastery: CloudMasteryBlob,
): boolean {
  const hasQuiz = Object.values(quizAnswers).some((m) => Object.keys(m).length > 0);
  return (
    Object.keys(progress.completedTopics).length === 0 &&
    Object.keys(progress.touchedTopics).length === 0 &&
    !hasQuiz &&
    Object.keys(mastery.records).length === 0 &&
    mastery.completedCodeDrills.length === 0
  );
}

/** Deep scan to refuse any payload that embeds secret-shaped keys. */
export function containsSecretFields(raw: unknown): boolean {
  if (Array.isArray(raw)) return raw.some(containsSecretFields);
  if (!raw || typeof raw !== 'object') return false;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (SECRET_KEYS.has(key.toLowerCase())) return true;
    if (containsSecretFields(value)) return true;
  }
  return false;
}

export function payloadTooLarge(serialized: string): boolean {
  return new TextEncoder().encode(serialized).length > MAX_CLOUD_PAYLOAD_BYTES;
}

export function summarizeLearningCounts(
  progress: CloudProgressBlob,
  quizAnswers: QuizAnswersByTopic,
  mastery: CloudMasteryBlob,
): LearningCountsSummary {
  let answerCount = 0;
  for (const topicAnswers of Object.values(quizAnswers)) {
    answerCount += Object.keys(topicAnswers).length;
  }
  const masteredQuestions = Object.values(mastery.records).filter(
    (rec) => rec.correctStreak >= 3,
  ).length;

  return {
    completedTopics: Object.keys(progress.completedTopics).length,
    touchedTopics: Object.keys(progress.touchedTopics).length,
    quizAnswers: answerCount,
    masteredQuestions,
    completedDrills: mastery.completedCodeDrills.length,
  };
}

export function decideCloudMerge(input: MergeInputs): MergeDecision {
  if (input.cloudSchemaVersion > CLOUD_SCHEMA_VERSION) {
    return { action: 'abort_schema', schemaVersion: input.cloudSchemaVersion };
  }
  if (input.cloudEmpty && !input.localEmpty) return { action: 'push' };
  if (input.localEmpty && !input.cloudEmpty) {
    return { action: 'pull', reason: 'cloud_has_data' };
  }
  if (input.cloudEmpty && input.localEmpty) return { action: 'push' };
  if (!input.hasSyncBaseline) {
    return { action: 'conflict', reason: 'initial_link' };
  }
  if (input.cloudNewer && !input.localDirty) {
    return { action: 'pull', reason: 'cloud_newer' };
  }
  if (input.localDirty && !input.cloudNewer) return { action: 'push' };
  if (input.cloudNewer && input.localDirty) {
    return { action: 'conflict', reason: 'diverged' };
  }
  return { action: 'noop' };
}
