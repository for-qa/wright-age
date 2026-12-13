import { describe, expect, it } from 'vitest';
import {
  BuildMockInterviewUseCase,
  summarizeInterviewByTopic,
} from './BuildMockInterviewUseCase';
import type { IQuizRepository } from '../repositories/IQuizRepository';
import type { Question } from '../entities/Question';
import type { Topic } from '../entities/Topic';

const sampleTopics: Topic[] = [
  { file: 'pw-locators.html', title: 'Locator Strategies', number: '3' },
  { file: 'pw-fixtures-advanced.html', title: 'Custom Fixtures', number: '13' },
  { file: 'pw-interview-bank.html', title: 'Interview Lab', number: '16' },
];

const sampleBank: Record<string, Question[]> = {
  'pw-locators.html': [
    {
      section: 'loc-role',
      question: 'Best locator?',
      options: ['getByRole', 'XPath', 'CSS', 'nth'],
      answerIndex: 0,
      explanation: 'Semantic roles survive refactors.',
    },
  ],
  'pw-fixtures-advanced.html': [
    {
      section: 'fix-worker',
      question: 'Worker fixture invalid dep?',
      options: ['browser', 'page', 'playwright', 'workerInfo'],
      answerIndex: 1,
      explanation: 'Worker fixtures cannot depend on test-scoped page.',
    },
  ],
  'pw-interview-bank.html': [
    {
      section: 'ib-bugs-1',
      question: 'Missing await on expect?',
      options: ['False pass risk', 'Compile error always', 'Auto-waits anyway', 'Crash'],
      answerIndex: 0,
      explanation: 'Always await web-first assertions.',
    },
  ],
};

class StubQuizRepo implements IQuizRepository {
  getQuestionsForTopic(topicFile: string): Question[] {
    return sampleBank[topicFile] ?? [];
  }
}

describe('BuildMockInterviewUseCase', () => {
  const useCase = new BuildMockInterviewUseCase(new StubQuizRepo());

  it('filters questions by senior track and respects requested count', () => {
    const items = useCase.execute(sampleTopics, 'senior', 10, 'seed-1');
    expect(items).toHaveLength(2);
    expect(items.every((i) => i.topicFile !== 'pw-locators.html')).toBe(true);
  });

  it('caps output at requested count across all topics deterministically', () => {
    const first = useCase.execute(sampleTopics, 'all', 2, 'fixed-seed');
    const second = useCase.execute(sampleTopics, 'all', 2, 'fixed-seed');
    expect(first).toHaveLength(2);
    expect(first.map((x) => x.id)).toEqual(second.map((x) => x.id));
  });

  it('summarizes scores and sorts weakest topics first', () => {
    const items = useCase.execute(sampleTopics, 'all', 3, 'summary-seed');
    const locatorItem = items.find((i) => i.topicFile === 'pw-locators.html')!;
    const fixtureItem = items.find((i) => i.topicFile === 'pw-fixtures-advanced.html')!;

    const summary = summarizeInterviewByTopic(items, {
      [locatorItem.id]: 0, // correct
      [fixtureItem.id]: 0, // wrong (answerIndex is 1)
    });

    expect(summary.total).toBe(3);
    expect(summary.answered).toBe(2);
    expect(summary.correct).toBe(1);
    expect(summary.wrong).toBe(1);
    expect(summary.topicBreakdown[0].accuracyPercent).toBe(0);
    expect(summary.topicBreakdown.at(-1)?.topicFile).toBe('pw-locators.html');
  });

  it('stratifies sampling evenly across topics rather than letting large topics dominate', () => {
    const skewedBank: Record<string, Question[]> = {
      'pw-locators.html': Array.from({ length: 20 }, (_, i) => ({
        section: 's1',
        question: `L${i}`,
        options: ['A', 'B', 'C', 'D'],
        answerIndex: 0,
        explanation: 'Exp',
      })),
      'pw-fixtures-advanced.html': [
        { section: 's2', question: 'F0', options: ['A', 'B', 'C', 'D'], answerIndex: 1, explanation: 'Exp' },
      ],
      'pw-interview-bank.html': [
        { section: 's3', question: 'I0', options: ['A', 'B', 'C', 'D'], answerIndex: 2, explanation: 'Exp' },
      ],
    };
    const stratifiedUseCase = new BuildMockInterviewUseCase({
      getQuestionsForTopic: (file) => skewedBank[file] ?? [],
    });
    const picked = stratifiedUseCase.execute(sampleTopics, 'all', 3, 'stratify-seed');
    const uniqueTopics = new Set(picked.map((p) => p.topicFile));
    expect(uniqueTopics.size).toBe(3);
  });
});
