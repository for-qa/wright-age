import { useCallback, useMemo, useState } from 'react';
import type { Question } from '../../../core/entities/Question';
import { seededShuffle } from '../../../core/utils/seededShuffle';
import { getQuizQuestionsUseCase, submitQuizAnswerUseCase } from '../../../data/di/container';
import { useMasteryStore } from '../../store/masteryStore';
import {
  IconBarChart,
  IconCheckCircle,
  IconTrophy,
  IconXCircle,
} from '../icons/AppIcons';
import { QuizCard } from './QuizCard';

interface QuizSectionProps {
  readonly topicFile: string;
}

/** question HTML → selected option originalIndex */
type AnswerMap = Record<string, number>;

function newQuizSeed(): string {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return `${Date.now()}-${buf[0]}`;
}

function shuffleStorageKey(topicFile: string): string {
  return `quiz-shuffle:${topicFile}`;
}

function answersStorageKey(topicFile: string): string {
  return `quiz-answers:${topicFile}`;
}

function questionKey(q: Question): string {
  return q.question;
}

function readStoredSeed(topicFile: string): string | null {
  try {
    const value = localStorage.getItem(shuffleStorageKey(topicFile));
    return value && value.length > 0 ? value : null;
  } catch {
    return null;
  }
}

function writeStoredSeed(topicFile: string, seed: string): void {
  try {
    localStorage.setItem(shuffleStorageKey(topicFile), seed);
  } catch {
    /* private mode / quota — ignore */
  }
}

function readStoredAnswers(topicFile: string): AnswerMap {
  try {
    const raw = localStorage.getItem(answersStorageKey(topicFile));
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: AnswerMap = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value === 'number' && Number.isInteger(value) && value >= 0) {
        out[key] = value;
      }
    }
    return out;
  } catch {
    return {};
  }
}

function writeStoredAnswers(topicFile: string, answers: AnswerMap): void {
  try {
    if (Object.keys(answers).length === 0) {
      localStorage.removeItem(answersStorageKey(topicFile));
    } else {
      localStorage.setItem(answersStorageKey(topicFile), JSON.stringify(answers));
    }
  } catch {
    /* private mode / quota — ignore */
  }
}

function scoreFromAnswers(questions: readonly Question[], answers: AnswerMap): { correct: number; wrong: number } {
  let correct = 0;
  let wrong = 0;
  for (const q of questions) {
    const selected = answers[questionKey(q)];
    if (selected === undefined) continue;
    if (selected === q.answerIndex) correct += 1;
    else wrong += 1;
  }
  return { correct, wrong };
}

function orderQuestions(bank: readonly Question[], seed: string | null): Question[] {
  if (!seed) return [...bank];
  return seededShuffle(bank, `${seed}-questions`);
}

function getOrCreateInitialSeed(topicFile: string): string {
  const existing = readStoredSeed(topicFile);
  if (existing) return existing;
  const created = newQuizSeed();
  writeStoredSeed(topicFile, created);
  return created;
}

export function QuizSection({ topicFile }: Readonly<QuizSectionProps>) {
  const bank = useMemo(
    () => getQuizQuestionsUseCase.execute(topicFile) ?? [],
    [topicFile],
  );
  const [shuffleSeed, setShuffleSeed] = useState<string>(() => getOrCreateInitialSeed(topicFile));
  const [activeQuestions, setActiveQuestions] = useState<Question[]>(() =>
    orderQuestions(getQuizQuestionsUseCase.execute(topicFile) ?? [], shuffleSeed),
  );
  const [answers, setAnswers] = useState<AnswerMap>(() => readStoredAnswers(topicFile));
  const [answersEpoch, setAnswersEpoch] = useState(0);

  const { recordAnswer } = useMasteryStore();

  const { correct: correctCount, wrong: wrongCount } = useMemo(
    () => scoreFromAnswers(activeQuestions, answers),
    [activeQuestions, answers],
  );

  const handleAnswer = useCallback(
    (q: Question, selectedOriginalIdx: number) => {
      const key = questionKey(q);
      const isCorrect = submitQuizAnswerUseCase.execute(q, selectedOriginalIdx);
      recordAnswer(topicFile, q.question, isCorrect);
      setAnswers((prev) => {
        if (Object.hasOwn(prev, key)) return prev;
        const next = { ...prev, [key]: selectedOriginalIdx };
        writeStoredAnswers(topicFile, next);
        return next;
      });
    },
    [recordAnswer, topicFile],
  );

  const handleShuffle = useCallback(() => {
    const seed = newQuizSeed();
    writeStoredSeed(topicFile, seed);
    setShuffleSeed(seed);
    setActiveQuestions(orderQuestions(bank, seed));
  }, [bank, topicFile]);

  const handleClearAnswers = useCallback(() => {
    writeStoredAnswers(topicFile, {});
    setAnswers({});
    setAnswersEpoch((n) => n + 1);
  }, [topicFile]);

  if (activeQuestions.length === 0) return null;

  const totalAnswered = correctCount + wrongCount;
  const totalQuestions = activeQuestions.length;
  const allAnswered = totalAnswered === totalQuestions;
  const scorePercent = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;
  const isShuffled = shuffleSeed !== null;
  const hasAnswers = Object.keys(answers).length > 0;

  return (
    <div className="sec quiz-sec" id="self-test">
      <div className="quiz-sec-label-row">
        <div className="sec-label">Self Test</div>
        <div className="quiz-sec-actions">
          <button
            type="button"
            className="quiz-shuffle-btn"
            onClick={handleShuffle}
            aria-label={isShuffled ? 'Reshuffle quiz questions and options' : 'Shuffle quiz questions and options'}
          >
            {isShuffled ? 'Reshuffle' : 'Shuffle'}
          </button>
          <button
            type="button"
            className="quiz-clear-answers-btn"
            onClick={handleClearAnswers}
            disabled={!hasAnswers}
            aria-label="Clear saved quiz answers"
          >
            Clear answers
          </button>
        </div>
      </div>
      <h2>
        <svg
          className="quiz-header-icon"
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.25"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
          <path d="M14 2v4a1 1 0 0 0 1 1h4" />
          <path d="m9 11 1 1 2-2" className="quiz-header-icon-check" />
          <path d="m9 15 1 1 2-2" className="quiz-header-icon-check" />
          <path d="M14 11h3" />
          <path d="M14 15h3" />
        </svg>
        <span>Quick Quiz ({totalQuestions} questions)</span>
      </h2>
      <p>
        Test yourself on this page — click an option to see if you&apos;re right.
        {' '}Question and option order are randomized automatically per browser (click Reshuffle for a new order).
        {' '}Answers stay saved until you clear them.
      </p>
      <div className="quiz-grid">
        {activeQuestions.map((q, idx) => (
          <QuizCard
            key={`${shuffleSeed}-${answersEpoch}-${idx}-${q.question}`}
            question={q}
            index={idx}
            shuffleSeed={`${shuffleSeed}-${idx}-${q.question}`}
            savedSelectedIdx={answers[questionKey(q)] ?? null}
            onAnswer={(selectedOriginalIdx) => handleAnswer(q, selectedOriginalIdx)}
          />
        ))}
      </div>

      <div className={`quiz-score-summary${allAnswered ? ' quiz-score-complete' : ''}`}>
        <div className="quiz-score-header">
          <span className="quiz-score-title ui-inline-stat" style={{ justifyContent: 'flex-start', marginBottom: 0 }}>
            {allAnswered ? <IconTrophy size={16} /> : <IconBarChart size={16} />}
            <span>{allAnswered ? 'Quiz Complete!' : 'Score Tracker'}</span>
          </span>
          <span className="quiz-score-progress">
            {totalAnswered} / {totalQuestions} answered
          </span>
        </div>
        <div className="quiz-score-bar-bg">
          <div
            className="quiz-score-bar-fill"
            style={{ width: `${totalQuestions > 0 ? (totalAnswered / totalQuestions) * 100 : 0}%` }}
          />
        </div>
        <div className="quiz-score-counts">
          <div className="quiz-score-correct">
            <span className="quiz-score-icon" style={{ color: 'var(--green)' }}><IconCheckCircle size={16} /></span>
            <span className="quiz-score-label">Correct</span>
            <span className="quiz-score-num">{correctCount}</span>
          </div>
          <div className="quiz-score-wrong">
            <span className="quiz-score-icon" style={{ color: 'var(--red)' }}><IconXCircle size={16} /></span>
            <span className="quiz-score-label">Wrong</span>
            <span className="quiz-score-num">{wrongCount}</span>
          </div>
          {allAnswered && (
            <div className="quiz-score-pct">
              <span className="quiz-score-icon" style={{ color: 'var(--amber)' }}><IconTrophy size={16} /></span>
              <span className="quiz-score-label">Score</span>
              <span className="quiz-score-num">{scorePercent}%</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
