import type {
  CodeDrill,
  MasteryBox,
  MasteryMap,
  QuestionMasteryRecord,
} from '../entities/QuestionMastery';
import type { Topic } from '../entities/Topic';
import type { IQuizRepository } from '../repositories/IQuizRepository';
import { seededShuffle } from '../utils/seededShuffle';
import type { InterviewQuestionItem } from './BuildMockInterviewUseCase';

export type DrillQueueMode = 'weak-first' | 'unmastered' | 'missed-only';

export interface MasteryStats {
  readonly totalQuestions: number;
  readonly lockedCount: number;
  readonly reinforcingCount: number;
  readonly learningCount: number;
  readonly needsReviewCount: number;
  readonly unseenCount: number;
  readonly masteryPercent: number;
}

export interface CodeDrillResult {
  readonly passed: boolean;
  readonly feedback: string;
}

/** Canonical stable key for tracking mastery of any question across sessions. */
export function buildMasteryQuestionId(topicFile: string, questionText: string): string {
  return `${topicFile}::${questionText}`;
}

/** Updates a single question's Leitner mastery streak (Box 0..3). */
export function recordQuestionOutcome(
  records: MasteryMap,
  questionId: string,
  isCorrect: boolean,
  now: number = Date.now(),
): MasteryMap {
  const prev = records[questionId];
  const nextStreak: MasteryBox = isCorrect
    ? (Math.min(3, (prev?.correctStreak ?? 0) + 1) as MasteryBox)
    : 0;

  const updated: QuestionMasteryRecord = {
    correctStreak: nextStreak,
    attempts: (prev?.attempts ?? 0) + 1,
    misses: (prev?.misses ?? 0) + (isCorrect ? 0 : 1),
    lastAnsweredAt: now,
  };

  return {
    ...records,
    [questionId]: updated,
  };
}

function getBucketPriority(record: QuestionMasteryRecord | undefined): number {
  if (!record) return 3; // unseen
  if (record.correctStreak === 0 && record.misses > 0) return 0; // missed recently
  if (record.correctStreak === 1) return 1; // learning
  if (record.correctStreak === 2) return 2; // reinforcing
  return 4; // Box 3: Muscle Memory Locked
}

/** Builds a spaced-repetition drill queue prioritizing missed & unmastered questions. */
export class MuscleMemoryDrillUseCase {
  private readonly quizRepo: IQuizRepository;

  constructor(quizRepo: IQuizRepository) {
    this.quizRepo = quizRepo;
  }

  buildQueue(
    topics: readonly Topic[],
    records: MasteryMap,
    mode: DrillQueueMode,
    count: number,
    seed: string,
  ): InterviewQuestionItem[] {
    if (count <= 0) return [];

    const buckets: InterviewQuestionItem[][] = [[], [], [], [], []];

    for (const topic of topics) {
      const qs = this.quizRepo.getQuestionsForTopic(topic.file);
      for (const q of qs) {
        const id = buildMasteryQuestionId(topic.file, q.question);
        const rec = records[id];
        const priority = getBucketPriority(rec);

        if (mode === 'missed-only' && !(rec && rec.misses > 0 && rec.correctStreak < 3)) {
          continue;
        }
        if (mode === 'unmastered' && (rec?.correctStreak ?? 0) >= 3) {
          continue;
        }

        buckets[priority].push({
          id,
          topicFile: topic.file,
          topicTitle: topic.title,
          topicNumber: topic.number,
          question: q,
        });
      }
    }

    const ordered = buckets.flatMap((bucket, idx) =>
      seededShuffle(bucket, `${seed}-bucket-${idx}`),
    );
    return ordered.slice(0, Math.min(count, ordered.length));
  }

  computeStats(topics: readonly Topic[], records: MasteryMap): MasteryStats {
    let totalQuestions = 0;
    let lockedCount = 0;
    let reinforcingCount = 0;
    let learningCount = 0;
    let needsReviewCount = 0;
    let unseenCount = 0;

    for (const topic of topics) {
      const qs = this.quizRepo.getQuestionsForTopic(topic.file);
      for (const q of qs) {
        totalQuestions += 1;
        const rec = records[buildMasteryQuestionId(topic.file, q.question)];
        if (!rec) {
          unseenCount += 1;
        } else if (rec.correctStreak >= 3) {
          lockedCount += 1;
        } else if (rec.correctStreak === 2) {
          reinforcingCount += 1;
        } else if (rec.correctStreak === 1) {
          learningCount += 1;
        } else {
          needsReviewCount += 1;
        }
      }
    }

    const masteryPercent =
      totalQuestions > 0 ? Math.round((lockedCount / totalQuestions) * 100) : 0;

    return {
      totalQuestions,
      lockedCount,
      reinforcingCount,
      learningCount,
      needsReviewCount,
      unseenCount,
      masteryPercent,
    };
  }
}

/** Normalizes user code (whitespace & quote style) and checks required Playwright patterns. */
export function evaluateCodeDrill(drill: CodeDrill, userCode: string): CodeDrillResult {
  const trimmed = userCode.trim();
  if (!trimmed || trimmed === drill.starter.trim()) {
    return {
      passed: false,
      feedback: 'Write your Playwright solution in the editor before checking.',
    };
  }

  const normalized = trimmed
    .replaceAll('"', "'")
    .replaceAll('`', "'")
    .replace(/\s+/g, ' ');

  for (const patternStr of drill.requiredPatterns) {
    const regex = new RegExp(patternStr);
    if (!regex.test(normalized)) {
      return {
        passed: false,
        feedback: `Not quite there yet — check syntax/await/API choice. Hint: ${drill.hint}`,
      };
    }
  }

  return {
    passed: true,
    feedback: 'Nailed it! Syntax and Playwright pattern verified — locked into muscle memory.',
  };
}
