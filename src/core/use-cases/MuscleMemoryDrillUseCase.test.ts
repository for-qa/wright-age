import { describe, expect, it } from 'vitest';
import {
  buildMasteryQuestionId,
  evaluateCodeDrill,
  MuscleMemoryDrillUseCase,
  recordQuestionOutcome,
} from './MuscleMemoryDrillUseCase';
import type { IQuizRepository } from '../repositories/IQuizRepository';
import type { Question } from '../entities/Question';
import type { Topic } from '../entities/Topic';
import { codeDrills } from '../../data/static/code-drills';

const sampleTopics: Topic[] = [
  { file: 'pw-locators.html', title: 'Locators', number: '3' },
  { file: 'pw-auto-wait.html', title: 'Auto-Wait', number: '4' },
];

const sampleBank: Record<string, Question[]> = {
  'pw-locators.html': [
    {
      section: 'loc-role',
      question: 'Q1 locked',
      options: ['A', 'B', 'C', 'D'],
      answerIndex: 0,
      explanation: 'Exp',
    },
    {
      section: 'loc-role',
      question: 'Q2 missed',
      options: ['A', 'B', 'C', 'D'],
      answerIndex: 1,
      explanation: 'Exp',
    },
  ],
  'pw-auto-wait.html': [
    {
      section: 'aw-intro',
      question: 'Q3 unseen',
      options: ['A', 'B', 'C', 'D'],
      answerIndex: 2,
      explanation: 'Exp',
    },
  ],
};

class StubQuizRepo implements IQuizRepository {
  getQuestionsForTopic(topicFile: string): Question[] {
    return sampleBank[topicFile] ?? [];
  }
}

describe('MuscleMemoryDrillUseCase', () => {
  const useCase = new MuscleMemoryDrillUseCase(new StubQuizRepo());

  it('tracks Leitner streaks up to Box 3 and resets on miss', () => {
    const qId = buildMasteryQuestionId('pw-locators.html', 'Q1 locked');
    let map = recordQuestionOutcome({}, qId, true, 100);
    map = recordQuestionOutcome(map, qId, true, 200);
    map = recordQuestionOutcome(map, qId, true, 300);
    map = recordQuestionOutcome(map, qId, true, 400);
    expect(map[qId].correctStreak).toBe(3);
    expect(map[qId].attempts).toBe(4);
    expect(map[qId].misses).toBe(0);

    map = recordQuestionOutcome(map, qId, false, 500);
    expect(map[qId].correctStreak).toBe(0);
    expect(map[qId].misses).toBe(1);
  });

  it('prioritizes missed questions before unseen and locked ones', () => {
    const q1 = buildMasteryQuestionId('pw-locators.html', 'Q1 locked');
    const q2 = buildMasteryQuestionId('pw-locators.html', 'Q2 missed');
    let records = recordQuestionOutcome({}, q1, true);
    records = recordQuestionOutcome(records, q1, true);
    records = recordQuestionOutcome(records, q1, true);
    records = recordQuestionOutcome(records, q2, false);

    const queue = useCase.buildQueue(sampleTopics, records, 'weak-first', 3, 'seed');
    expect(queue.map((i) => i.question.question)).toEqual([
      'Q2 missed',
      'Q3 unseen',
      'Q1 locked',
    ]);

    const missedOnly = useCase.buildQueue(sampleTopics, records, 'missed-only', 10, 'seed');
    expect(missedOnly.map((i) => i.question.question)).toEqual(['Q2 missed']);

    const stats = useCase.computeStats(sampleTopics, records);
    expect(stats.lockedCount).toBe(1);
    expect(stats.needsReviewCount).toBe(1);
    expect(stats.unseenCount).toBe(1);
    expect(stats.masteryPercent).toBe(33);
  });

  it('validates every static CodeDrill solution and rejects incomplete input', () => {
    for (const drill of codeDrills) {
      expect(evaluateCodeDrill(drill, drill.starter).passed).toBe(false);
      const res = evaluateCodeDrill(drill, drill.solution);
      expect(res.passed, `Expected model solution to pass for ${drill.id}: ${res.feedback}`).toBe(
        true,
      );
    }
  });

  it('rejects malformed delimiter syntax and inverted execution order in CodeDrills', () => {
    const routeDrill = codeDrills.find((d) => d.id === 'drill-route-fulfill')!;
    expect(
      evaluateCodeDrill(routeDrill, "await page.route('**/api/payments', (r) => r.fulfill({ status: 500 }); await page.goto('/checkout');").passed,
    ).toBe(false);
    expect(
      evaluateCodeDrill(routeDrill, "await page.goto('/checkout');\nawait page.route('**/api/payments', (r) => r.fulfill({ status: 500 }));").passed,
    ).toBe(false);

    // Real JS parser rejects malformed object literals even if delimiters balance
    const badSyntax = evaluateCodeDrill(
      routeDrill,
      "await page.route('**/api/payments', (r) => r.fulfill({ status: 500 bad })); await page.goto('/checkout');",
    );
    expect(badSyntax.passed).toBe(false);
    expect(badSyntax.feedback).toMatch(/Syntax error/i);
  });
});
