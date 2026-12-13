import type { Question } from '../entities/Question';
import { seededShuffle } from '../utils/seededShuffle';

export interface QuizPageGroup {
  readonly id: 'core' | 'more' | 'same-pattern';
  readonly pageNumber: number;
  readonly label: string;
  readonly description: string;
  readonly questions: readonly Question[];
  readonly startIndex: number;
}

export interface TieredTopicQuiz {
  readonly totalQuestions: number;
  readonly pages: readonly QuizPageGroup[];
  readonly allOrderedQuestions: readonly Question[];
}

const SINGLE_PAGE_LIMIT = 15;
const CORE_PAGE_LIMIT = 12;

const HIGH_SIGNAL_SECTION_PATTERN =
  /intro|autowait|hierarchy|role|race|web-first|architecture|comparison|mistakes|bugs|coding|route|trace|workers|sharding|config|strict|iframes|shadow|worker|security|oauth|clock|aria/i;
const RECAP_SECTION_PATTERN = /cheatsheet|complete/i;
const STAT_TRIVIA_PATTERN =
  /Microsoft Research|Google study|case study|\b\d+(?:\.\d+)?%|\+\d+%|~\d+\s*(?:MB|GB|seconds)/i;
const CODE_OR_API_PATTERN =
  /<pre><code>|expect\(|page\.|locator\.|getByRole|getByTestId|frameLocator|storageState|Promise\.all/i;
const REASONING_QUESTION_PATTERN = /\b(why|what happens|how does|when should|difference|problem)\b/i;

interface ScoredQuestion {
  readonly question: Question;
  readonly originalIndex: number;
  readonly section: string;
  readonly score: number;
}

function scoreQuestionImportance(q: Question, sectionOccurrence: number): number {
  let score = 0;

  if (sectionOccurrence === 0) {
    score += 40;
  } else if (sectionOccurrence >= 2) {
    score -= 40;
  }

  if (RECAP_SECTION_PATTERN.test(q.section)) {
    score -= 35;
  }
  if (STAT_TRIVIA_PATTERN.test(q.question)) {
    score -= 25;
  }
  if (CODE_OR_API_PATTERN.test(q.question)) {
    score += 25;
  }
  if (HIGH_SIGNAL_SECTION_PATTERN.test(q.section)) {
    score += 20;
  }
  if (REASONING_QUESTION_PATTERN.test(q.question)) {
    score += 10;
  }

  return score;
}

function scoreAndSortQuestions(questions: readonly Question[]): ScoredQuestion[] {
  const seenSections = new Map<string, number>();
  const scored: ScoredQuestion[] = questions.map((question, originalIndex) => {
    const count = seenSections.get(question.section) ?? 0;
    seenSections.set(question.section, count + 1);
    return {
      question,
      originalIndex,
      section: question.section,
      score: scoreQuestionImportance(question, count),
    };
  });

  return [...scored].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.originalIndex - b.originalIndex;
  });
}

function pickDiverseTier(
  candidates: readonly ScoredQuestion[],
  targetSize: number,
): { selected: ScoredQuestion[]; remaining: ScoredQuestion[] } {
  const chosenIndices = new Set<number>();
  const usedSections = new Set<string>();
  const selected: ScoredQuestion[] = [];

  for (const item of candidates) {
    if (selected.length >= targetSize) break;
    if (usedSections.has(item.section)) continue;
    usedSections.add(item.section);
    chosenIndices.add(item.originalIndex);
    selected.push(item);
  }

  for (const item of candidates) {
    if (selected.length >= targetSize) break;
    if (chosenIndices.has(item.originalIndex)) continue;
    chosenIndices.add(item.originalIndex);
    selected.push(item);
  }

  const remaining = candidates.filter((item) => !chosenIndices.has(item.originalIndex));
  return { selected, remaining };
}

function unwrapQuestions(items: readonly ScoredQuestion[]): Question[] {
  return items.map((item) => item.question);
}

/** Splits a topic quiz into priority pages and shuffles only within each tier. */
export function buildTieredTopicQuiz(
  bank: readonly Question[],
  seed: string | null,
): TieredTopicQuiz {
  if (bank.length === 0) {
    return { totalQuestions: 0, pages: [], allOrderedQuestions: [] };
  }

  const ranked = scoreAndSortQuestions(bank);

  if (bank.length <= SINGLE_PAGE_LIMIT) {
    const coreCut = Math.ceil(ranked.length * 0.7);
    const core = unwrapQuestions(ranked.slice(0, coreCut));
    const tail = unwrapQuestions(ranked.slice(coreCut));
    const ordered = seed
      ? [...seededShuffle(core, `${seed}-single-core`), ...seededShuffle(tail, `${seed}-single-tail`)]
      : [...core, ...tail];

    return {
      totalQuestions: bank.length,
      pages: [
        {
          id: 'core',
          pageNumber: 1,
          label: `All Questions (${ordered.length})`,
          description: 'Most important questions appear first.',
          questions: ordered,
          startIndex: 0,
        },
      ],
      allOrderedQuestions: ordered,
    };
  }

  const page1Pick = pickDiverseTier(ranked, CORE_PAGE_LIMIT);
  const page1Raw = unwrapQuestions(page1Pick.selected);
  const page1 = seed ? seededShuffle(page1Raw, `${seed}-tier-core`) : page1Raw;

  const remainingCount = page1Pick.remaining.length;
  const page2Target = remainingCount <= CORE_PAGE_LIMIT ? 0 : Math.ceil(remainingCount / 2);

  if (page2Target === 0) {
    const lastRaw = unwrapQuestions(page1Pick.remaining);
    const lastPage = seed ? seededShuffle(lastRaw, `${seed}-tier-last`) : lastRaw;
    return {
      totalQuestions: bank.length,
      pages: [
        {
          id: 'core',
          pageNumber: 1,
          label: `Page 1: Most Important (${page1.length})`,
          description: 'The key interview questions for this topic. Shuffling keeps them on Page 1.',
          questions: page1,
          startIndex: 0,
        },
        {
          id: 'same-pattern',
          pageNumber: 2,
          label: `Page 2: Same-Pattern Practice (${lastPage.length})`,
          description: 'Extra practice questions, quick recaps, and study numbers.',
          questions: lastPage,
          startIndex: page1.length,
        },
      ],
      allOrderedQuestions: [...page1, ...lastPage],
    };
  }

  const page2Pick = pickDiverseTier(page1Pick.remaining, page2Target);
  const page2Raw = unwrapQuestions(page2Pick.selected);
  const page3Raw = unwrapQuestions(page2Pick.remaining);

  const page2 = seed ? seededShuffle(page2Raw, `${seed}-tier-more`) : page2Raw;
  const page3 = seed ? seededShuffle(page3Raw, `${seed}-tier-last`) : page3Raw;

  return {
    totalQuestions: bank.length,
    pages: [
      {
        id: 'core',
        pageNumber: 1,
        label: `Page 1: Most Important (${page1.length})`,
        description: 'Key questions for this topic. Reshuffling mixes Page 1 order only.',
        questions: page1,
        startIndex: 0,
      },
      {
        id: 'more',
        pageNumber: 2,
        label: `Page 2: More Practice (${page2.length})`,
        description: 'Extra questions and deeper real-world scenarios.',
        questions: page2,
        startIndex: page1.length,
      },
      {
        id: 'same-pattern',
        pageNumber: 3,
        label: `Page 3: Same-Pattern (${page3.length})`,
        description: 'Follow-up questions on the same topics, recaps, and study numbers. Always stays on the last page.',
        questions: page3,
        startIndex: page1.length + page2.length,
      },
    ],
    allOrderedQuestions: [...page1, ...page2, ...page3],
  };
}
