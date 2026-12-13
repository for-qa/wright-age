import type { Question } from '../entities/Question';
import type { Topic } from '../entities/Topic';

export type TopicProgressStatus = 'completed' | 'in-progress' | 'untouched';

export type TopicAnswerMap = Readonly<Record<string, number>>;
export type QuizAnswersByTopic = Readonly<Record<string, TopicAnswerMap>>;

export interface TopicQuizSummary {
  readonly topicFile: string;
  readonly totalQuestions: number;
  readonly answeredCount: number;
  readonly correctCount: number;
  readonly wrongCount: number;
  /** Percentage of answered questions that are correct, or null when 0 answered. */
  readonly accuracyPercent: number | null;
  /** Percentage of total topic questions answered (0-100). */
  readonly coveragePercent: number;
  readonly isCompleted: boolean;
  /** True if the user opened the topic, answered any quiz question, or marked it completed. */
  readonly isTouched: boolean;
  readonly lastActivityAt: number;
  readonly status: TopicProgressStatus;
}

export interface OverallQuizProgress {
  readonly byTopic: Readonly<Record<string, TopicQuizSummary>>;
  readonly totalQuestions: number;
  readonly totalAnswered: number;
  readonly totalCorrect: number;
  /** Percentage of answered questions across all topics that are correct (0 when 0 answered). */
  readonly correctPercent: number;
  /** Percentage of all questions across all topics that have been answered (0-100). */
  readonly answeredPercent: number;
  readonly touchedTopicCount: number;
  readonly inProgressTopicCount: number;
  readonly weakestTopicFile: string | null;
  readonly resumeTopicFile: string | null;
}

export interface ComputeOverallQuizProgressInput {
  readonly topics: readonly Topic[];
  readonly getQuestionsForTopic: (topicFile: string) => readonly Question[];
  readonly answersByTopic: QuizAnswersByTopic;
  readonly touchedTopics: Readonly<Record<string, number>>;
  readonly completedTopics: Readonly<Record<string, number>>;
}

export function summarizeSingleTopic(
  topicFile: string,
  questions: readonly Question[],
  answers: TopicAnswerMap,
  touchedAt = 0,
  completedAt = 0,
): TopicQuizSummary {
  let answeredCount = 0;
  let correctCount = 0;

  for (const q of questions) {
    const selected = answers[q.question];
    if (selected === undefined) continue;
    answeredCount += 1;
    if (selected === q.answerIndex) {
      correctCount += 1;
    }
  }

  const totalQuestions = questions.length;
  const wrongCount = answeredCount - correctCount;
  const accuracyPercent = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : null;
  const coveragePercent = totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;
  const isCompleted = completedAt > 0;
  const isTouched = isCompleted || touchedAt > 0 || answeredCount > 0;
  const lastActivityAt = Math.max(touchedAt, completedAt);

  let status: TopicProgressStatus = 'untouched';
  if (isCompleted) status = 'completed';
  else if (isTouched) status = 'in-progress';

  return {
    topicFile,
    totalQuestions,
    answeredCount,
    correctCount,
    wrongCount,
    accuracyPercent,
    coveragePercent,
    isCompleted,
    isTouched,
    lastActivityAt,
    status,
  };
}

function findWeakestTopicFile(summaries: readonly TopicQuizSummary[]): string | null {
  let weakestTopicFile: string | null = null;
  let weakestScore = 75;

  for (const summary of summaries) {
    if (summary.accuracyPercent !== null && summary.accuracyPercent < weakestScore) {
      weakestScore = summary.accuracyPercent;
      weakestTopicFile = summary.topicFile;
    }
  }
  return weakestTopicFile;
}

function findResumeTopicFile(summaries: readonly TopicQuizSummary[]): string | null {
  let latestInProgressFile: string | null = null;
  let latestInProgressTime = -1;

  for (const summary of summaries) {
    if (summary.status === 'in-progress' && summary.lastActivityAt >= latestInProgressTime) {
      latestInProgressTime = summary.lastActivityAt;
      latestInProgressFile = summary.topicFile;
    }
  }
  return latestInProgressFile ?? summaries.find((s) => !s.isCompleted)?.topicFile ?? null;
}

export function computeOverallQuizProgress({
  topics,
  getQuestionsForTopic,
  answersByTopic,
  touchedTopics,
  completedTopics,
}: ComputeOverallQuizProgressInput): OverallQuizProgress {
  const byTopic: Record<string, TopicQuizSummary> = {};
  const summaries: TopicQuizSummary[] = [];
  let totalQuestions = 0;
  let totalAnswered = 0;
  let totalCorrect = 0;
  let touchedTopicCount = 0;
  let inProgressTopicCount = 0;

  for (const topic of topics) {
    const summary = summarizeSingleTopic(
      topic.file,
      getQuestionsForTopic(topic.file),
      answersByTopic[topic.file] ?? {},
      touchedTopics[topic.file] ?? 0,
      completedTopics[topic.file] ?? 0,
    );
    byTopic[topic.file] = summary;
    summaries.push(summary);

    totalQuestions += summary.totalQuestions;
    totalAnswered += summary.answeredCount;
    totalCorrect += summary.correctCount;
    if (summary.isTouched) touchedTopicCount += 1;
    if (summary.status === 'in-progress') inProgressTopicCount += 1;
  }

  const correctPercent = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;
  const answeredPercent = totalQuestions > 0 ? Math.round((totalAnswered / totalQuestions) * 100) : 0;

  return {
    byTopic,
    totalQuestions,
    totalAnswered,
    totalCorrect,
    correctPercent,
    answeredPercent,
    touchedTopicCount,
    inProgressTopicCount,
    weakestTopicFile: findWeakestTopicFile(summaries),
    resumeTopicFile: findResumeTopicFile(summaries),
  };
}
