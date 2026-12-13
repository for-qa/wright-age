import { describe, expect, it } from 'vitest';
import { quizData } from '../../data/static/quiz-data';
import { buildTieredTopicQuiz } from './BuildTieredTopicQuizUseCase';

describe('buildTieredTopicQuiz', () => {
  it('preserves exact total question counts across every topic', () => {
    for (const [topicFile, bank] of Object.entries(quizData)) {
      const tiered = buildTieredTopicQuiz(bank, 'seed-alpha');
      expect(tiered.totalQuestions, topicFile).toBe(bank.length);
      expect(tiered.allOrderedQuestions, topicFile).toHaveLength(bank.length);
      const summed = tiered.pages.reduce((acc, p) => acc + p.questions.length, 0);
      expect(summed, topicFile).toBe(bank.length);
    }
  });

  it('puts 12 diverse important questions on Page 1 and pushes same-pattern & cheatsheet items to Last Page', () => {
    const bank = quizData['pw-why-playwright.html'];
    const tiered = buildTieredTopicQuiz(bank, null);

    expect(tiered.pages).toHaveLength(3);
    const page1 = tiered.pages[0];
    const lastPage = tiered.pages[2];

    expect(page1.questions).toHaveLength(12);
    // Page 1 contains at most 1 question per section (no same-pattern duplicates on Page 1)
    const p1Sections = page1.questions.map((q) => q.section);
    expect(new Set(p1Sections).size).toBe(12);

    // Cheatsheet and stats trivia stay off Page 1 and appear in Last Page
    expect(p1Sections.some((s) => s.includes('cheatsheet'))).toBe(false);
    expect(lastPage.questions.some((q) => q.section.includes('cheatsheet'))).toBe(true);
  });

  it('never moves last-page or page-2 questions onto Page 1 when reshuffling seeds', () => {
    const bank = quizData['pw-auto-wait.html'];
    const baseline = buildTieredTopicQuiz(bank, 'seed-1');
    const p1Set = new Set(baseline.pages[0].questions.map((q) => q.question));
    const p2Set = new Set(baseline.pages[1].questions.map((q) => q.question));
    const p3Set = new Set(baseline.pages[2].questions.map((q) => q.question));

    for (const seed of ['seed-2', 'seed-3', 'seed-4', 'seed-999']) {
      const next = buildTieredTopicQuiz(bank, seed);
      const nextP1 = new Set(next.pages[0].questions.map((q) => q.question));
      const nextP2 = new Set(next.pages[1].questions.map((q) => q.question));
      const nextP3 = new Set(next.pages[2].questions.map((q) => q.question));

      expect(nextP1).toEqual(p1Set);
      expect(nextP2).toEqual(p2Set);
      expect(nextP3).toEqual(p3Set);
    }
  });

  it('keeps smaller senior topics (<= 15 questions) on a single clean page', () => {
    const bank = quizData['pw-fixtures-advanced.html'];
    const tiered = buildTieredTopicQuiz(bank, 'seed-senior');
    expect(tiered.pages).toHaveLength(1);
    expect(tiered.pages[0].questions).toHaveLength(bank.length);
  });
});
