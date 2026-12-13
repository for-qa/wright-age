import { describe, expect, it } from 'vitest';
import type { Question } from '../entities/Question';
import type { Topic } from '../entities/Topic';
import { computeOverallQuizProgress } from './TopicQuizProgressUseCase';

const makeTopic = (number: string, file: string): Topic => ({
  number,
  title: `Topic ${number}`,
  category: 'Core',
  desc: 'Desc',
  file,
});

const makeQuestion = (id: string, answerIndex = 0): Question => ({
  question: `Question ${id}?`,
  options: ['A', 'B', 'C', 'D'],
  answerIndex,
  explanation: 'Because',
  section: 'sec-1',
});

describe('computeOverallQuizProgress', () => {
  const topics = [
    makeTopic('1', 't1.html'),
    makeTopic('2', 't2.html'),
    makeTopic('3', 't3.html'),
  ];

  const questionMap: Record<string, Question[]> = {
    't1.html': [makeQuestion('1a', 0), makeQuestion('1b', 1), makeQuestion('1c', 2), makeQuestion('1d', 3)],
    't2.html': [makeQuestion('2a', 1), makeQuestion('2b', 0)],
    't3.html': [makeQuestion('3a', 0), makeQuestion('3b', 0)],
  };

  const getQuestions = (file: string) => questionMap[file] ?? [];

  it('calculates per-topic and overall correct percentages and highlights touched topics', () => {
    const result = computeOverallQuizProgress({
      topics,
      getQuestionsForTopic: getQuestions,
      answersByTopic: {
        't1.html': {
          'Question 1a?': 0, // correct
          'Question 1b?': 1, // correct
          'Question 1c?': 0, // wrong
        },
      },
      touchedTopics: {
        't1.html': 1000,
        't2.html': 2000, // opened/visited without answering yet
      },
      completedTopics: {},
    });

    expect(result.byTopic['t1.html'].answeredCount).toBe(3);
    expect(result.byTopic['t1.html'].correctCount).toBe(2);
    expect(result.byTopic['t1.html'].accuracyPercent).toBe(67);
    expect(result.byTopic['t1.html'].status).toBe('in-progress');

    expect(result.byTopic['t2.html'].answeredCount).toBe(0);
    expect(result.byTopic['t2.html'].accuracyPercent).toBeNull();
    expect(result.byTopic['t2.html'].isTouched).toBe(true);
    expect(result.byTopic['t2.html'].status).toBe('in-progress');

    expect(result.byTopic['t3.html'].status).toBe('untouched');

    expect(result.totalQuestions).toBe(8);
    expect(result.totalAnswered).toBe(3);
    expect(result.totalCorrect).toBe(2);
    expect(result.correctPercent).toBe(67);
    expect(result.touchedTopicCount).toBe(2);
    expect(result.weakestTopicFile).toBe('t1.html');
    expect(result.resumeTopicFile).toBe('t2.html');
  });

  it('resets percentages to 0 when topic answers are cleared while keeping completion state accurate', () => {
    const result = computeOverallQuizProgress({
      topics,
      getQuestionsForTopic: getQuestions,
      answersByTopic: {},
      touchedTopics: { 't1.html': 1000 },
      completedTopics: { 't2.html': 2000 },
    });

    expect(result.totalAnswered).toBe(0);
    expect(result.totalCorrect).toBe(0);
    expect(result.correctPercent).toBe(0);
    expect(result.byTopic['t1.html'].accuracyPercent).toBeNull();
    expect(result.byTopic['t1.html'].status).toBe('in-progress');
    expect(result.byTopic['t2.html'].status).toBe('completed');
    expect(result.weakestTopicFile).toBeNull();
  });
});
