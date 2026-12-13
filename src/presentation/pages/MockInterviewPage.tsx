import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  summarizeInterviewByTopic,
  type InterviewQuestionItem,
  type InterviewTrack,
} from '../../core/use-cases/BuildMockInterviewUseCase';
import { buildMockInterviewUseCase, submitQuizAnswerUseCase } from '../../data/di/container';
import { topics } from '../../data/static/topics';
import { TopBar } from '../components/layout/TopBar';
import { Footer } from '../components/layout/Footer';
import { QuizCard } from '../components/quiz/QuizCard';
import {
  IconBarChart,
  IconBug,
  IconClock,
  IconTarget,
  IconTrophy,
  IconZap,
} from '../components/icons/AppIcons';
import { OralInterviewTrainer } from '../components/interview/OralInterviewTrainer';
import { useMasteryStore } from '../store/masteryStore';

type InterviewMode = 'mcq' | 'oral';

interface TrackOption {
  readonly id: InterviewTrack;
  readonly label: string;
  readonly desc: string;
}

const TRACK_OPTIONS: readonly TrackOption[] = [
  { id: 'all', label: 'Full Industry Mix', desc: 'All 20 topics — balanced mix from Junior basics to Lead SDET' },
  { id: 'fundamentals', label: 'Junior–Mid Core', desc: 'Topics 1–10: Setup, locators, auto-wait, POM, APIs, mocks, and CI' },
  { id: 'senior', label: 'Senior & Lead SDET', desc: 'Topics 10–20: Sharding, contexts, custom fixtures, live coding, and STAR' },
  { id: 'debugging', label: 'Debug & Bug Hunt', desc: 'Fixing flaky tests, network/visual debugging, iframes, Shadow DOM, and security' },
];

const QUESTION_COUNTS = [10, 20, 30] as const;

function createSeed(): string {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return `${Date.now()}-${buf[0]}`;
}

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getAccuracyColor(percent: number): string {
  if (percent >= 80) return 'var(--green)';
  if (percent >= 50) return 'var(--amber)';
  return 'var(--red)';
}

function getReadinessVerdict(percent: number): { label: string; tone: string; advice: string } {
  if (percent >= 85) {
    return {
      label: 'Interview Ready',
      tone: 'var(--green)',
      advice: 'Great grasp of Playwright. Brush up on any weak topic below and practice talking through code out loud.',
    };
  }
  if (percent >= 65) {
    return {
      label: 'Almost Ready',
      tone: 'var(--amber)',
      advice: 'Solid foundation, though interviewers will dig into your weak spots below. Click any weak topic to review before your next round.',
    };
  }
  return {
    label: 'Needs Focused Review',
    tone: 'var(--red)',
    advice: 'Use the topic breakdown below to review what you missed, then try a fresh shuffled round.',
  };
}

export function MockInterviewPage() {
  const { recordAnswer } = useMasteryStore();
  const [mode, setMode] = useState<InterviewMode>('mcq');
  const [track, setTrack] = useState<InterviewTrack>('all');
  const [count, setCount] = useState<number>(20);
  const [timedMode, setTimedMode] = useState<boolean>(false);
  const [seed, setSeed] = useState<string>(() => createSeed());
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [epoch, setEpoch] = useState<number>(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(20 * 60);

  const questions: readonly InterviewQuestionItem[] = useMemo(
    () => buildMockInterviewUseCase.execute(topics, track, count, seed),
    [track, count, seed],
  );

  const summary = useMemo(
    () => summarizeInterviewByTopic(questions, answers),
    [questions, answers],
  );

  const isFinished = summary.total > 0 && summary.answered === summary.total;

  useEffect(() => {
    if (!timedMode || isFinished) return;
    if (secondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [timedMode, isFinished, secondsLeft]);

  const startNewRound = useCallback(
    (nextTrack: InterviewTrack = track, nextCount: number = count, nextTimed: boolean = timedMode) => {
      setSeed(createSeed());
      setAnswers({});
      setEpoch((n) => n + 1);
      if (nextTimed) {
        setSecondsLeft(nextCount * 60);
      }
      setTrack(nextTrack);
      setCount(nextCount);
    },
    [track, count, timedMode],
  );

  const handleAnswer = useCallback((item: InterviewQuestionItem, selectedOriginalIdx: number) => {
    const isCorrect = submitQuizAnswerUseCase.execute(item.question, selectedOriginalIdx);
    recordAnswer(item.topicFile, item.question.question, isCorrect);
    setAnswers((prev) => {
      if (Object.hasOwn(prev, item.id)) return prev;
      return { ...prev, [item.id]: selectedOriginalIdx };
    });
  }, [recordAnswer]);

  const verdict = getReadinessVerdict(summary.scorePercent);

  return (
    <div className="home-container home-canvas">
      <div className="site-constrain">
        <TopBar mode="home" />
        <main id="main-content" className="home-wrap home-board interview-page animate-page-enter">
          <div className="interview-top-row">
            <Link to="/" className="tb-back" style={{ display: 'inline-flex' }}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5"></path><path d="m12 19-7-7 7-7"></path></svg>
              <span>Back to Topics</span>
            </Link>
            <Link to="/pages/pw-interview-bank.html" className="interview-lab-link ui-inline-link">
              <IconBug size={14} />
              <span>Open Spot-the-Bug &amp; Q&amp;A Lab →</span>
            </Link>
          </div>

          <h1 className="ui-page-heading">
            <IconTarget size={26} className="ui-heading-icon" />
            <span>Playwright Mock Interview</span>
          </h1>
          <p>
            Practice with a mix of real screening questions, or try 90-second spoken STAR and
            whiteboard rounds checked against what senior interviewers look for.
          </p>

          <div className="drill-tab-row" role="tablist" aria-label="Interview round type">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'mcq'}
              className={`drill-tab-btn ui-inline-btn${mode === 'mcq' ? ' is-active' : ''}`}
              onClick={() => setMode('mcq')}
            >
              <IconTarget size={15} />
              <span>Timed MCQ Screening</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'oral'}
              className={`drill-tab-btn ui-inline-btn${mode === 'oral' ? ' is-active' : ''}`}
              onClick={() => setMode('oral')}
            >
              <IconZap size={15} />
              <span>STAR &amp; Whiteboard Oral Prep (5 Prompts)</span>
            </button>
          </div>

          <div key={mode} role="tabpanel" className="tab-panel-animate">
            {mode === 'oral' ? (
              <OralInterviewTrainer />
            ) : (
              <>
                <section className="interview-controls" aria-label="Mock interview configuration">
            <div className="interview-track-grid" role="radiogroup" aria-label="Interview track">
              {TRACK_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={track === opt.id}
                  className={`interview-track-card${track === opt.id ? ' is-selected' : ''}`}
                  onClick={() => startNewRound(opt.id, count, timedMode)}
                >
                  <div className="interview-track-title">{opt.label}</div>
                  <div className="interview-track-desc">{opt.desc}</div>
                </button>
              ))}
            </div>

            <div className="interview-bar">
              <div className="interview-bar-group">
                <span className="interview-bar-label">Questions:</span>
                {QUESTION_COUNTS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`interview-pill-btn${count === n ? ' is-active' : ''}`}
                    onClick={() => startNewRound(track, n, timedMode)}
                  >
                    {n}
                  </button>
                ))}
              </div>

              <div className="interview-bar-group">
                <label className="interview-timer-toggle">
                  <input
                    type="checkbox"
                    checked={timedMode}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setTimedMode(next);
                      if (next) setSecondsLeft(count * 60);
                    }}
                  />
                  <span>Timed ({count}m)</span>
                </label>
                {timedMode && (
                  <span
                    className={`interview-timer-badge ui-inline-stat${secondsLeft === 0 ? ' is-expired' : ''}`}
                    aria-live="polite"
                  >
                    <IconClock size={13} />
                    <span>{secondsLeft === 0 ? 'Time up!' : formatTimer(secondsLeft)}</span>
                  </span>
                )}
                <button
                  type="button"
                  className="quiz-shuffle-btn"
                  onClick={() => startNewRound(track, count, timedMode)}
                >
                  New Shuffled Set
                </button>
              </div>
            </div>
          </section>

          <div className="quiz-score-summary" style={{ marginBottom: '1.5rem' }}>
            <div className="quiz-score-header">
              <span className="quiz-score-title ui-inline-stat">
                {isFinished ? <IconTrophy size={16} /> : <IconBarChart size={16} />}
                <span>{isFinished ? verdict.label : 'Live Interview Progress'}</span>
              </span>
              <span className="quiz-score-progress">
                {summary.answered} / {summary.total} answered · {summary.correct} correct
              </span>
            </div>
            <div className="quiz-score-bar-bg">
              <div
                className="quiz-score-bar-fill"
                style={{ width: `${summary.total > 0 ? (summary.answered / summary.total) * 100 : 0}%` }}
              />
            </div>
          </div>

          <div key={`${seed}-${epoch}`} className="quiz-grid tab-panel-animate">
            {questions.map((item, idx) => (
              <QuizCard
                key={`${seed}-${epoch}-${item.id}`}
                question={item.question}
                index={idx}
                shuffleSeed={`${seed}-${idx}-${item.id}`}
                savedSelectedIdx={answers[item.id] ?? null}
                topicFile={item.topicFile}
                topicLabel={`#${item.topicNumber} ${item.topicTitle}`}
                onAnswer={(selectedOriginalIdx) => handleAnswer(item, selectedOriginalIdx)}
              />
            ))}
          </div>

          {summary.answered > 0 && (
            <section className="interview-breakdown" aria-label="Topic readiness breakdown">
              <div className="interview-breakdown-header">
                <div>
                  <h2>Readiness Breakdown by Topic</h2>
                  <p style={{ color: verdict.tone, fontWeight: 600, margin: '0.25rem 0 0' }}>
                    Score: {summary.scorePercent}% ({summary.correct}/{summary.total}) — {verdict.label}
                  </p>
                  <p style={{ color: 'var(--ink2)', fontSize: '13px', margin: '0.35rem 0 0' }}>
                    {verdict.advice}
                  </p>
                </div>
                <button
                  type="button"
                  className="quiz-shuffle-btn"
                  onClick={() => startNewRound(track, count, timedMode)}
                >
                  Retry New Round
                </button>
              </div>

              <div className="interview-breakdown-list">
                {summary.topicBreakdown.map((b) => (
                  <div key={b.topicFile} className="interview-breakdown-row">
                    <div>
                      <Link to={`/pages/${b.topicFile}`} className="interview-breakdown-link">
                        #{b.topicNumber} {b.topicTitle}
                      </Link>
                    </div>
                    <div className="interview-breakdown-score">
                      <span>{b.correct}/{b.total}</span>
                      <span
                        className="interview-breakdown-pct"
                        style={{ color: getAccuracyColor(b.accuracyPercent) }}
                      >
                        {b.accuracyPercent}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
              </>
            )}
          </div>
        </main>
      </div>
      <Footer />
    </div>
  );
}
