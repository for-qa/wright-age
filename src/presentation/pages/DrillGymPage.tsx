import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { CodeDrill, MasteryMap } from '../../core/entities/QuestionMastery';
import type { InterviewQuestionItem } from '../../core/use-cases/BuildMockInterviewUseCase';
import {
  evaluateCodeDrill,
  type DrillQueueMode,
  type MasteryStats,
} from '../../core/use-cases/MuscleMemoryDrillUseCase';
import { muscleMemoryDrillUseCase } from '../../data/di/container';
import { codeDrills } from '../../data/static/code-drills';
import { topics } from '../../data/static/topics';
import { TopBar } from '../components/layout/TopBar';
import { Footer } from '../components/layout/Footer';
import { QuizCard } from '../components/quiz/QuizCard';
import { useMasteryStore } from '../store/masteryStore';

type GymTab = 'recall' | 'code';

interface QueueEntry {
  readonly key: string;
  readonly item: InterviewQuestionItem;
  readonly isRequeued: boolean;
}

function createSeed(): string {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return `${Date.now()}-${buf[0]}`;
}

const CODE_CATEGORIES = [
  'All',
  'Locators & Strict Mode',
  'Auto-Wait & Assertions',
  'Contexts, Popups & DOM',
  'Fixtures & Auth',
  'Network, Clock & Modern',
  'CI & Live Coding',
] as const;

const QUEUE_MODES: readonly (readonly [DrillQueueMode, string])[] = [
  ['weak-first', '🔥 Weak First'],
  ['unmastered', '🎯 Unmastered'],
  ['missed-only', '🔁 Missed Only'],
];

function buildInitialEntries(
  mode: DrillQueueMode,
  count: number,
  seed: string,
  records: MasteryMap,
): QueueEntry[] {
  const items = muscleMemoryDrillUseCase.buildQueue(topics, records, mode, count, seed);
  return items.map((item, idx) => ({
    key: `${seed}-${idx}-${item.id}`,
    item,
    isRequeued: false,
  }));
}

function DrillStatsGrid({
  stats,
  completedDrillsCount,
}: Readonly<{ stats: MasteryStats; completedDrillsCount: number }>) {
  return (
    <section className="drill-stats-grid" aria-label="Muscle memory progress">
      <div className="drill-stat-card">
        <div className="drill-stat-num" style={{ color: 'var(--green)' }}>
          {stats.lockedCount} / {stats.totalQuestions}
        </div>
        <div className="drill-stat-label">🔒 Muscle Memory ({stats.masteryPercent}%)</div>
      </div>
      <div className="drill-stat-card">
        <div className="drill-stat-num" style={{ color: 'var(--amber)' }}>
          {stats.reinforcingCount + stats.learningCount}
        </div>
        <div className="drill-stat-label">🟡 In Progress (1–2×)</div>
      </div>
      <div className="drill-stat-card">
        <div className="drill-stat-num" style={{ color: 'var(--red)' }}>
          {stats.needsReviewCount}
        </div>
        <div className="drill-stat-label">🔴 Missed / Weak</div>
      </div>
      <div className="drill-stat-card">
        <div className="drill-stat-num" style={{ color: 'var(--blue)' }}>
          {completedDrillsCount} / {codeDrills.length}
        </div>
        <div className="drill-stat-label">💻 Code Drills Passed</div>
      </div>
    </section>
  );
}

interface RecallDrillTabProps {
  readonly records: MasteryMap;
  readonly stats: MasteryStats;
  readonly queueMode: DrillQueueMode;
  readonly sessionSize: number;
  readonly queue: QueueEntry[];
  readonly cursor: number;
  readonly requeuedCount: number;
  readonly sessionCorrect: number;
  readonly onStartSession: (mode: DrillQueueMode, size: number) => void;
  readonly onAnswerCard: (entry: QueueEntry, selectedOriginalIdx: number) => void;
  readonly onNextCard: () => void;
}

function RecallDrillTab({
  records,
  stats,
  queueMode,
  sessionSize,
  queue,
  cursor,
  requeuedCount,
  sessionCorrect,
  onStartSession,
  onAnswerCard,
  onNextCard,
}: RecallDrillTabProps) {
  const [blindRecall, setBlindRecall] = useState<boolean>(true);
  const [optionsRevealed, setOptionsRevealed] = useState<boolean>(false);
  const [answeredCurrent, setAnsweredCurrent] = useState<boolean>(false);

  const currentEntry = queue[cursor];
  const isSessionComplete = queue.length > 0 && cursor >= queue.length;
  const currentStreak = currentEntry
    ? (records[currentEntry.item.id]?.correctStreak ?? 0)
    : 0;

  const handleRestart = (nextMode: DrillQueueMode, nextSize: number) => {
    setOptionsRevealed(false);
    setAnsweredCurrent(false);
    onStartSession(nextMode, nextSize);
  };

  const handleAdvance = () => {
    setOptionsRevealed(false);
    setAnsweredCurrent(false);
    onNextCard();
  };

  const renderCardBody = () => {
    if (queue.length === 0) {
      return (
        <div className="quiz-card" style={{ textAlign: 'center', padding: '2rem' }}>
          <h3>🎉 No Questions in This Queue!</h3>
          <p style={{ color: 'var(--ink2)' }}>
            {queueMode === 'missed-only'
              ? 'You currently have zero missed questions waiting for review. Switch to Weak First or Unmastered to keep drilling!'
              : 'Every question in this queue is already locked into Muscle Memory!'}
          </p>
          <button
            type="button"
            className="quiz-shuffle-btn"
            onClick={() => handleRestart('weak-first', sessionSize)}
          >
            Drill All (Weak First)
          </button>
        </div>
      );
    }

    if (isSessionComplete) {
      return (
        <div className="quiz-card" style={{ textAlign: 'center', padding: '2rem' }}>
          <h2>🏆 Drill Session Conquered!</h2>
          <p style={{ color: 'var(--ink2)', marginBottom: '1rem' }}>
            You answered <strong>{sessionCorrect}</strong> card(s) correctly and conquered{' '}
            <strong>{requeuedCount}</strong> re-queued miss(es). Total Muscle Memory:{' '}
            <strong>{stats.masteryPercent}%</strong>.
          </p>
          <button
            type="button"
            className="quiz-shuffle-btn"
            onClick={() => handleRestart(queueMode, sessionSize)}
          >
            Start Next Drill Set
          </button>
        </div>
      );
    }

    return (
      <div>
        <div className="drill-progress-meta">
          <span>
            Card {cursor + 1} of {queue.length}
            {currentEntry.isRequeued && (
              <span className="drill-requeue-badge">🔁 Re-queued Miss</span>
            )}
          </span>
          <span className="drill-streak-pill">
            Streak: {currentStreak} / 3 {currentStreak >= 3 ? '🔒' : ''}
          </span>
        </div>

        {blindRecall && !optionsRevealed ? (
          <div className="quiz-card">
            <div className="quiz-q">
              <span className="quiz-num">Q{cursor + 1}</span>
              <span className="quiz-topic-pill">
                #{currentEntry.item.topicNumber} {currentEntry.item.topicTitle}
              </span>
              <div
                className="quiz-q-text"
                dangerouslySetInnerHTML={{ __html: currentEntry.item.question.question }}
              />
            </div>
            <div className="drill-blind-box">
              <p>
                <strong>🧠 Think &amp; Speak Aloud First:</strong> Form your answer before looking
                at options—active recall builds 3× stronger interview memory.
              </p>
              <button
                type="button"
                className="quiz-shuffle-btn"
                onClick={() => setOptionsRevealed(true)}
              >
                Reveal Options &amp; Lock Answer
              </button>
            </div>
          </div>
        ) : (
          <div>
            <QuizCard
              key={currentEntry.key}
              question={currentEntry.item.question}
              index={cursor}
              shuffleSeed={currentEntry.key}
              topicFile={currentEntry.item.topicFile}
              topicLabel={`#${currentEntry.item.topicNumber} ${currentEntry.item.topicTitle}`}
              onAnswer={(selectedIdx) => {
                setAnsweredCurrent(true);
                onAnswerCard(currentEntry, selectedIdx);
              }}
            />
            {answeredCurrent && (
              <div style={{ marginTop: '1rem', display: 'flex', justifyContent: 'flex-end' }}>
                <button type="button" className="quiz-shuffle-btn" onClick={handleAdvance}>
                  {cursor + 1 < queue.length ? 'Next Card →' : 'Finish Drill Set →'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <section aria-label="Active recall spaced repetition">
      <div className="interview-bar" style={{ marginBottom: '1.25rem' }}>
        <div className="interview-bar-group">
          <span className="interview-bar-label">Queue:</span>
          {QUEUE_MODES.map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`interview-pill-btn${queueMode === id ? ' is-active' : ''}`}
              onClick={() => handleRestart(id, sessionSize)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="interview-bar-group">
          <span className="interview-bar-label">Cards:</span>
          {[10, 20, 30].map((n) => (
            <button
              key={n}
              type="button"
              className={`interview-pill-btn${sessionSize === n ? ' is-active' : ''}`}
              onClick={() => handleRestart(queueMode, n)}
            >
              {n}
            </button>
          ))}
          <label className="interview-timer-toggle">
            <input
              type="checkbox"
              checked={blindRecall}
              onChange={(e) => setBlindRecall(e.target.checked)}
            />
            <span>Blind Recall First</span>
          </label>
        </div>
      </div>

      {renderCardBody()}
    </section>
  );
}

interface CodeDrillTabProps {
  readonly completedCodeDrills: readonly string[];
  readonly onMarkDone: (drillId: string) => void;
}

function CodeDrillTab({ completedCodeDrills, onMarkDone }: CodeDrillTabProps) {
  const [codeCategory, setCodeCategory] = useState<string>('All');
  const [activeDrillId, setActiveDrillId] = useState<string>(codeDrills[0].id);
  const [codeInput, setCodeInput] = useState<string>(codeDrills[0].starter);
  const [showHint, setShowHint] = useState<boolean>(false);
  const [showSolution, setShowSolution] = useState<boolean>(false);
  const [codeFeedback, setCodeFeedback] = useState<{ passed: boolean; message: string } | null>(
    null,
  );

  const filteredDrills: readonly CodeDrill[] = useMemo(() => {
    if (codeCategory === 'All') return codeDrills;
    return codeDrills.filter((d) => d.category === codeCategory);
  }, [codeCategory]);

  const activeDrill = useMemo(
    () => codeDrills.find((d) => d.id === activeDrillId) ?? codeDrills[0],
    [activeDrillId],
  );

  const selectCodeDrill = useCallback((drill: CodeDrill) => {
    setActiveDrillId(drill.id);
    setCodeInput(drill.starter);
    setShowHint(false);
    setShowSolution(false);
    setCodeFeedback(null);
  }, []);

  const handleCheckCode = useCallback(() => {
    const result = evaluateCodeDrill(activeDrill, codeInput);
    setCodeFeedback({ passed: result.passed, message: result.feedback });
    if (result.passed) {
      onMarkDone(activeDrill.id);
    }
  }, [activeDrill, codeInput, onMarkDone]);

  const handleNextUnmasteredDrill = useCallback(() => {
    const idx = filteredDrills.findIndex((d) => d.id === activeDrill.id);
    const ordered = [
      ...filteredDrills.slice(idx + 1),
      ...filteredDrills.slice(0, idx + 1),
    ];
    const next =
      ordered.find((d) => !completedCodeDrills.includes(d.id)) ??
      filteredDrills[(idx + 1) % filteredDrills.length];
    if (next) selectCodeDrill(next);
  }, [activeDrill.id, completedCodeDrills, filteredDrills, selectCodeDrill]);

  return (
    <section aria-label="Type the code Playwright lab">
      <div className="home-filter-pills" style={{ marginBottom: '1rem' }}>
        {CODE_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            className={`interview-pill-btn${codeCategory === cat ? ' is-active' : ''}`}
            onClick={() => {
              setCodeCategory(cat);
              const first =
                cat === 'All' ? codeDrills[0] : codeDrills.find((d) => d.category === cat);
              if (first) selectCodeDrill(first);
            }}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="code-drill-layout">
        <aside className="code-drill-list" aria-label="Code drill prompts">
          {filteredDrills.map((d, idx) => {
            const done = completedCodeDrills.includes(d.id);
            const isSelected = d.id === activeDrill.id;
            return (
              <button
                key={d.id}
                type="button"
                className={`code-drill-item${isSelected ? ' is-selected' : ''}`}
                onClick={() => selectCodeDrill(d)}
              >
                <span className="code-drill-status">{done ? '✅' : `${idx + 1}.`}</span>
                <span className="code-drill-item-title">{d.title}</span>
              </button>
            );
          })}
        </aside>

        <div className="code-drill-workspace">
          <div className="quiz-topic-pill">{activeDrill.category}</div>
          <h2 style={{ margin: '0.25rem 0 0.5rem', fontSize: '1.2rem' }}>{activeDrill.title}</h2>
          <p style={{ color: 'var(--ink2)', fontSize: '13.5px', marginBottom: '0.85rem' }}>
            {activeDrill.prompt}
          </p>

          <label htmlFor="code-drill-editor" className="visually-hidden">
            Playwright code editor
          </label>
          <textarea
            id="code-drill-editor"
            className="code-drill-textarea"
            rows={6}
            spellCheck={false}
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value)}
          />

          <div className="code-drill-actions">
            <button type="button" className="quiz-shuffle-btn" onClick={handleCheckCode}>
              Check Code
            </button>
            <button
              type="button"
              className="interview-pill-btn"
              onClick={() => setShowHint((h) => !h)}
            >
              {showHint ? 'Hide Hint' : '💡 Hint'}
            </button>
            <button
              type="button"
              className="interview-pill-btn"
              onClick={() => setShowSolution((s) => !s)}
            >
              {showSolution ? 'Hide Solution' : '👀 Model Solution'}
            </button>
            <button
              type="button"
              className="interview-pill-btn"
              onClick={handleNextUnmasteredDrill}
            >
              Next Drill →
            </button>
          </div>

          {showHint && (
            <div className="note note-info" style={{ marginTop: '0.85rem' }}>
              <span className="note-i">i</span>
              <p>{activeDrill.hint}</p>
            </div>
          )}

          {codeFeedback && (
            <div
              className={`quiz-fb ${codeFeedback.passed ? 'quiz-fb-correct' : 'quiz-fb-wrong'}`}
              style={{ marginTop: '0.85rem' }}
            >
              {codeFeedback.passed ? '✅ ' : '❌ '}
              {codeFeedback.message}
              {codeFeedback.passed && (
                <div className="quiz-example">
                  <span className="quiz-example-label">💡 Why interviewers test this:</span>
                  <div className="quiz-exp-text">{activeDrill.explanation}</div>
                  <div style={{ marginTop: '0.5rem' }}>
                    <Link
                      to={`/pages/${activeDrill.topicFile}`}
                      style={{ color: 'var(--blue)', fontWeight: 600, textDecoration: 'none' }}
                    >
                      📖 Read full lesson →
                    </Link>
                  </div>
                </div>
              )}
            </div>
          )}

          {showSolution && (
            <div className="quiz-example" style={{ marginTop: '0.85rem' }}>
              <span className="quiz-example-label">Model Playwright Solution:</span>
              <pre style={{ marginTop: '0.5rem', marginBottom: 0 }}>
                <code>{activeDrill.solution}</code>
              </pre>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export function DrillGymPage() {
  const { records, completedCodeDrills, recordAnswer, markCodeDrillDone, resetMastery } =
    useMasteryStore();

  const [tab, setTab] = useState<GymTab>('recall');
  const [queueMode, setQueueMode] = useState<DrillQueueMode>('weak-first');
  const [sessionSize, setSessionSize] = useState<number>(10);
  const [queue, setQueue] = useState<QueueEntry[]>(() =>
    buildInitialEntries('weak-first', 10, createSeed(), useMasteryStore.getState().records),
  );
  const [cursor, setCursor] = useState<number>(0);
  const [requeuedCount, setRequeuedCount] = useState<number>(0);
  const [sessionCorrect, setSessionCorrect] = useState<number>(0);

  const stats = useMemo(
    () => muscleMemoryDrillUseCase.computeStats(topics, records),
    [records],
  );

  const startRecallSession = useCallback(
    (nextMode: DrillQueueMode, nextSize: number) => {
      const nextSeed = createSeed();
      const latestRecords = useMasteryStore.getState().records;
      setQueueMode(nextMode);
      setSessionSize(nextSize);
      setQueue(buildInitialEntries(nextMode, nextSize, nextSeed, latestRecords));
      setCursor(0);
      setRequeuedCount(0);
      setSessionCorrect(0);
    },
    [],
  );

  const handleDrillAnswer = useCallback(
    (entry: QueueEntry, selectedOriginalIdx: number) => {
      const isCorrect = selectedOriginalIdx === entry.item.question.answerIndex;
      recordAnswer(entry.item.topicFile, entry.item.question.question, isCorrect);

      if (isCorrect) {
        setSessionCorrect((c) => c + 1);
        return;
      }

      setRequeuedCount((n) => n + 1);
      setQueue((prev) => {
        const insertAt = Math.min(prev.length, cursor + 4);
        const nextEntry: QueueEntry = {
          key: `${entry.key}-retry-${Date.now()}`,
          item: entry.item,
          isRequeued: true,
        };
        return [...prev.slice(0, insertAt), nextEntry, ...prev.slice(insertAt)];
      });
    },
    [cursor, recordAnswer],
  );

  return (
    <div className="home-container">
      <div className="site-constrain">
        <TopBar mode="home" />
        <main id="main-content" className="home-wrap interview-page">
          <div className="interview-top-row">
            <Link to="/" className="tb-back" style={{ display: 'inline-flex' }}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5"></path><path d="m12 19-7-7 7-7"></path></svg>
              <span>Back to Topics</span>
            </Link>
            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <Link to="/interview" className="interview-lab-link">
                🎯 Mock Interview Simulator →
              </Link>
              <button
                type="button"
                className="quiz-clear-answers-btn"
                onClick={() => {
                  if (window.confirm('Reset all Leitner streaks and code drill progress?')) {
                    resetMastery();
                    startRecallSession('weak-first', sessionSize);
                  }
                }}
              >
                Reset Mastery
              </button>
            </div>
          </div>

          <h1>💪 Muscle-Memory Drill Gym</h1>
          <p>
            Lock every Playwright concept and syntax pattern into automatic recall. Get a question
            right <strong>3 times in a row</strong> to lock it into Muscle Memory. Miss one, and it
            re-queues inside your session until you conquer it.
          </p>

          <DrillStatsGrid stats={stats} completedDrillsCount={completedCodeDrills.length} />

          <div className="drill-tab-row" role="tablist" aria-label="Drill mode">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'recall'}
              className={`drill-tab-btn${tab === 'recall' ? ' is-active' : ''}`}
              onClick={() => setTab('recall')}
            >
              🧠 Active-Recall &amp; Re-Queue ({stats.totalQuestions} Qs)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'code'}
              className={`drill-tab-btn${tab === 'code' ? ' is-active' : ''}`}
              onClick={() => setTab('code')}
            >
              💻 Type-the-Code Lab ({codeDrills.length} Drills)
            </button>
          </div>

          {tab === 'recall' ? (
            <RecallDrillTab
              records={records}
              stats={stats}
              queueMode={queueMode}
              sessionSize={sessionSize}
              queue={queue}
              cursor={cursor}
              requeuedCount={requeuedCount}
              sessionCorrect={sessionCorrect}
              onStartSession={startRecallSession}
              onAnswerCard={handleDrillAnswer}
              onNextCard={() => setCursor((c) => c + 1)}
            />
          ) : (
            <CodeDrillTab
              completedCodeDrills={completedCodeDrills}
              onMarkDone={markCodeDrillDone}
            />
          )}
        </main>
      </div>
      <Footer />
    </div>
  );
}
