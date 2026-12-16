import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Question } from '../../../core/entities/Question';
import {
  buildTieredTopicQuiz,
  type QuizPageGroup,
} from '../../../core/use-cases/BuildTieredTopicQuizUseCase';
import { CLOUD_PROGRESS_APPLIED_EVENT, notifyLearningWrite } from '../../../data/cloud/cloudEvents';
import { getQuizQuestionsUseCase, submitQuizAnswerUseCase } from '../../../data/di/container';
import { useMasteryStore } from '../../store/masteryStore';
import { useProgressStore } from '../../store/progressStore';
import {
  IconBarChart,
  IconCheck,
  IconCheckCircle,
  IconTrophy,
  IconXCircle,
} from '../icons/AppIcons';
import { QuizCard } from './QuizCard';

interface QuizSectionProps {
  readonly topicFile: string;
}

/** question HTML → selected option originalIndex */
type AnswerMap = Readonly<Record<string, number>>;

const EMPTY_ANSWERS: AnswerMap = {};

function newQuizSeed(): string {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return `${Date.now()}-${buf[0]}`;
}

function shuffleStorageKey(topicFile: string): string {
  return `quiz-shuffle:${topicFile}`;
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

function countAnsweredOnPage(page: QuizPageGroup, answers: AnswerMap): number {
  let count = 0;
  for (const q of page.questions) {
    if (answers[questionKey(q)] !== undefined) count += 1;
  }
  return count;
}

function getOrCreateInitialSeed(topicFile: string): string {
  const existing = readStoredSeed(topicFile);
  if (existing) return existing;
  const created = newQuizSeed();
  writeStoredSeed(topicFile, created);
  return created;
}

function QuizPageTabs({
  pages,
  activePageIndex,
  answers,
  onSelectPage,
}: Readonly<{
  pages: readonly QuizPageGroup[];
  activePageIndex: number;
  answers: AnswerMap;
  onSelectPage: (idx: number) => void;
}>) {
  return (
    <div className="quiz-page-tabs" role="tablist" aria-label="Quiz pages">
      {pages.map((page, idx) => {
        const answered = countAnsweredOnPage(page, answers);
        const isSelected = idx === activePageIndex;
        const isDone = answered === page.questions.length;
        return (
          <button
            key={page.id}
            type="button"
            role="tab"
            aria-selected={isSelected}
            className={`quiz-page-tab${isSelected ? ' is-active' : ''}${isDone ? ' is-done' : ''}`}
            onClick={() => onSelectPage(idx)}
          >
            <span>{page.label}</span>
            <span className="quiz-page-tab-count">
              {answered}/{page.questions.length}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function QuizSection({ topicFile }: Readonly<QuizSectionProps>) {
  const bank = useMemo(
    () => getQuizQuestionsUseCase.execute(topicFile) ?? [],
    [topicFile],
  );
  const [shuffleSeed, setShuffleSeed] = useState<string>(() => getOrCreateInitialSeed(topicFile));
  const [activePageIndex, setActivePageIndex] = useState<number>(0);
  const [answersEpoch, setAnswersEpoch] = useState(0);
  const sectionRef = useRef<HTMLDivElement>(null);

  const answers = useProgressStore((s) => s.quizAnswersByTopic[topicFile] ?? EMPTY_ANSWERS);
  const saveQuizAnswer = useProgressStore((s) => s.saveQuizAnswer);
  const clearQuizAnswers = useProgressStore((s) => s.clearQuizAnswers);
  const isTopicCompleted = useProgressStore((s) => !!s.progress.completedTopics[topicFile]);
  const toggleComplete = useProgressStore((s) => s.toggleComplete);

  const tieredQuiz = useMemo(
    () => buildTieredTopicQuiz(bank, shuffleSeed),
    [bank, shuffleSeed],
  );
  const activeQuestions = tieredQuiz.allOrderedQuestions;
  const pages = tieredQuiz.pages;
  const safePageIndex = Math.min(activePageIndex, Math.max(0, pages.length - 1));
  const currentPage = pages[safePageIndex];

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
      saveQuizAnswer(topicFile, key, selectedOriginalIdx);
    },
    [recordAnswer, saveQuizAnswer, topicFile],
  );

  useEffect(() => {
    const onCloudApplied = () => {
      setShuffleSeed(getOrCreateInitialSeed(topicFile));
    };
    globalThis.window.addEventListener(CLOUD_PROGRESS_APPLIED_EVENT, onCloudApplied);
    return () => {
      globalThis.window.removeEventListener(CLOUD_PROGRESS_APPLIED_EVENT, onCloudApplied);
    };
  }, [topicFile]);

  const handleShuffle = useCallback(() => {
    const seed = newQuizSeed();
    writeStoredSeed(topicFile, seed);
    setShuffleSeed(seed);
    notifyLearningWrite('shuffle');
  }, [topicFile]);

  const handleClearAnswers = useCallback(() => {
    clearQuizAnswers(topicFile);
    setAnswersEpoch((n) => n + 1);
  }, [clearQuizAnswers, topicFile]);

  const handleSelectPage = useCallback((idx: number, shouldScroll = false) => {
    setActivePageIndex(idx);
    if (shouldScroll) {
      sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  if (!currentPage || activeQuestions.length === 0) return null;

  const totalAnswered = correctCount + wrongCount;
  const totalQuestions = activeQuestions.length;
  const allAnswered = totalAnswered === totalQuestions;
  const accuracyPercent = totalAnswered > 0 ? Math.round((correctCount / totalAnswered) * 100) : 0;
  const scorePercent = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;
  const hasAnswers = Object.keys(answers).length > 0;
  const hasMultiplePages = pages.length > 1;

  return (
    <div ref={sectionRef} className="sec quiz-sec" id="self-test">
      <div className="quiz-sec-label-row">
        <div className="sec-label">Self Test</div>
        <div className="quiz-sec-actions">
          <button
            type="button"
            className="quiz-shuffle-btn"
            onClick={handleShuffle}
            aria-label="Shuffle quiz questions and options"
          >
            Shuffle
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
        Test yourself right here — click any option to check your answer.
        {' '}Most important questions stay on Page 1, and same-pattern questions stay on the last page.
        {' '}Clicking Shuffle only mixes questions inside their own page, and your answers stay saved.
      </p>
      {hasMultiplePages && (
        <div className="quiz-pagination-header">
          <QuizPageTabs
            pages={pages}
            activePageIndex={safePageIndex}
            answers={answers}
            onSelectPage={(idx) => handleSelectPage(idx, false)}
          />
          <div className="quiz-page-hint">{currentPage.description}</div>
        </div>
      )}
      <div key={`page-${safePageIndex}`} className="quiz-grid quiz-grid-animate">
        {currentPage.questions.map((q, localIdx) => {
          const globalIdx = currentPage.startIndex + localIdx;
          return (
            <QuizCard
              key={`${shuffleSeed}-${answersEpoch}-${globalIdx}-${q.question}`}
              question={q}
              index={globalIdx}
              shuffleSeed={`${shuffleSeed}-${globalIdx}-${q.question}`}
              savedSelectedIdx={answers[questionKey(q)] ?? null}
              onAnswer={(selectedOriginalIdx) => handleAnswer(q, selectedOriginalIdx)}
            />
          );
        })}
      </div>

      {hasMultiplePages && (
        <div className="quiz-pagination-footer">
          <button
            type="button"
            className="quiz-clear-answers-btn"
            disabled={safePageIndex === 0}
            onClick={() => handleSelectPage(safePageIndex - 1, true)}
          >
            ← Previous Page
          </button>
          <span className="quiz-page-indicator">
            Page {currentPage.pageNumber} of {pages.length}
          </span>
          <button
            type="button"
            className="quiz-shuffle-btn"
            disabled={safePageIndex >= pages.length - 1}
            onClick={() => handleSelectPage(safePageIndex + 1, true)}
          >
            Next Page →
          </button>
        </div>
      )}

      <div className={`quiz-score-summary${allAnswered ? ' quiz-score-complete' : ''}`}>
        <div className="quiz-score-header">
          <span className="quiz-score-title ui-inline-stat" style={{ justifyContent: 'flex-start', marginBottom: 0 }}>
            {allAnswered ? <IconTrophy size={16} /> : <IconBarChart size={16} />}
            <span>{allAnswered ? 'Quiz Complete!' : 'Score Tracker'}</span>
          </span>
          <span className="quiz-score-progress">
            {totalAnswered} / {totalQuestions} answered
            {totalAnswered > 0 ? ` · ${accuracyPercent}% correct` : ''}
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
          {allAnswered && !isTopicCompleted && (
            <button
              type="button"
              className="quiz-shuffle-btn"
              style={{ marginLeft: 'auto' }}
              onClick={() => toggleComplete(topicFile, true)}
            >
              <IconCheck size={13} strokeWidth={2.5} />
              <span>Mark topic completed</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
