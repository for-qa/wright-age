import type { Question } from '../entities/Question';
import type { Topic } from '../entities/Topic';
import type { IQuizRepository } from '../repositories/IQuizRepository';
import { seededShuffle } from '../utils/seededShuffle';

export type InterviewTrack = 'all' | 'fundamentals' | 'senior' | 'debugging';

export interface InterviewQuestionItem {
  readonly id: string;
  readonly topicFile: string;
  readonly topicTitle: string;
  readonly topicNumber: string;
  readonly question: Question;
}

export interface TopicBreakdown {
  readonly topicFile: string;
  readonly topicTitle: string;
  readonly topicNumber: string;
  readonly correct: number;
  readonly total: number;
  readonly accuracyPercent: number;
}

export interface InterviewSummary {
  readonly answered: number;
  readonly correct: number;
  readonly wrong: number;
  readonly total: number;
  readonly scorePercent: number;
  readonly topicBreakdown: readonly TopicBreakdown[];
}

const TRACK_TOPICS: Record<Exclude<InterviewTrack, 'all'>, readonly string[]> = {
  fundamentals: [
    'pw-js-ts-essentials.html',
    'pw-why-playwright.html',
    'pw-setup-first-test.html',
    'pw-locators.html',
    'pw-auto-wait.html',
    'pw-page-object-model.html',
    'pw-api-hybrid.html',
    'pw-network-mocking.html',
    'pw-visual-mobile.html',
    'pw-trace-debugging.html',
    'pw-ci-parallel.html',
  ],
  senior: [
    'pw-ci-parallel.html',
    'pw-browser-contexts.html',
    'pw-dom-edge-cases.html',
    'pw-fixtures-advanced.html',
    'pw-modern-features.html',
    'pw-framework-design.html',
    'pw-interview-bank.html',
    'pw-component-electron-ct.html',
    'pw-auth-security-advanced.html',
    'pw-ts-live-coding.html',
    'pw-behavioral-system-rounds.html',
  ],
  debugging: [
    'pw-network-mocking.html',
    'pw-visual-mobile.html',
    'pw-trace-debugging.html',
    'pw-browser-contexts.html',
    'pw-dom-edge-cases.html',
    'pw-interview-bank.html',
    'pw-auth-security-advanced.html',
    'pw-ts-live-coding.html',
  ],
};

function buildTopicBuckets(
  selectedTopics: readonly Topic[],
  quizRepo: IQuizRepository,
  track: InterviewTrack,
  seed: string,
): InterviewQuestionItem[][] {
  const orderedTopics = seededShuffle(selectedTopics, `${seed}-${track}-topics`);
  const buckets: InterviewQuestionItem[][] = [];
  for (const topic of orderedTopics) {
    const qs = quizRepo.getQuestionsForTopic(topic.file);
    if (qs.length === 0) continue;
    const items = qs.map((q, idx) => ({
      id: `${topic.file}::${idx}`,
      topicFile: topic.file,
      topicTitle: topic.title,
      topicNumber: topic.number,
      question: q,
    }));
    buckets.push(seededShuffle(items, `${seed}-${track}-${topic.file}`));
  }
  return buckets;
}

function interleaveRoundRobin(
  buckets: readonly InterviewQuestionItem[][],
  count: number,
): InterviewQuestionItem[] {
  const stratified: InterviewQuestionItem[] = [];
  let round = 0;
  while (stratified.length < count) {
    const roundItems = buckets
      .filter((bucket) => round < bucket.length)
      .map((bucket) => bucket[round]);
    if (roundItems.length === 0) break;
    const remaining = count - stratified.length;
    stratified.push(...roundItems.slice(0, remaining));
    round += 1;
  }
  return stratified;
}

/** Builds a shuffled, track-filtered mock interview set across Playwright topics. */
export class BuildMockInterviewUseCase {
  private readonly quizRepo: IQuizRepository;

  constructor(quizRepo: IQuizRepository) {
    this.quizRepo = quizRepo;
  }

  execute(
    topics: readonly Topic[],
    track: InterviewTrack,
    count: number,
    seed: string,
  ): InterviewQuestionItem[] {
    if (count <= 0) return [];

    const allowedFiles = track === 'all' ? null : new Set(TRACK_TOPICS[track]);
    const selectedTopics = allowedFiles
      ? topics.filter((t) => allowedFiles.has(t.file))
      : topics;

    const buckets = buildTopicBuckets(selectedTopics, this.quizRepo, track, seed);
    const stratified = interleaveRoundRobin(buckets, count);
    return seededShuffle(stratified, `${seed}-${track}-order`);
  }
}

/** Summarizes overall score and topic-by-topic accuracy (weakest areas first). */
export function summarizeInterviewByTopic(
  items: readonly InterviewQuestionItem[],
  answers: Readonly<Record<string, number>>,
): InterviewSummary {
  let correct = 0;
  let wrong = 0;
  const byTopic = new Map<
    string,
    { topicTitle: string; topicNumber: string; correct: number; total: number }
  >();

  for (const item of items) {
    const selected = answers[item.id];
    const bucket = byTopic.get(item.topicFile) ?? {
      topicTitle: item.topicTitle,
      topicNumber: item.topicNumber,
      correct: 0,
      total: 0,
    };
    bucket.total += 1;

    if (selected !== undefined) {
      if (selected === item.question.answerIndex) {
        correct += 1;
        bucket.correct += 1;
      } else {
        wrong += 1;
      }
    }
    byTopic.set(item.topicFile, bucket);
  }

  const total = items.length;
  const answered = correct + wrong;
  const topicBreakdown: TopicBreakdown[] = Array.from(byTopic.entries())
    .map(([topicFile, b]) => ({
      topicFile,
      topicTitle: b.topicTitle,
      topicNumber: b.topicNumber,
      correct: b.correct,
      total: b.total,
      accuracyPercent: b.total > 0 ? Math.round((b.correct / b.total) * 100) : 0,
    }))
    .sort((a, b) => a.accuracyPercent - b.accuracyPercent || Number(a.topicNumber) - Number(b.topicNumber));

  return {
    answered,
    correct,
    wrong,
    total,
    scorePercent: total > 0 ? Math.round((correct / total) * 100) : 0,
    topicBreakdown,
  };
}
