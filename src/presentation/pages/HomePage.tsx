import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { computeOverallQuizProgress } from '../../core/use-cases/TopicQuizProgressUseCase';
import { getQuizQuestionsUseCase, muscleMemoryDrillUseCase } from '../../data/di/container';
import { codeDrills } from '../../data/static/code-drills';
import { topics } from '../../data/static/topics';
import { TopBar } from '../components/layout/TopBar';
import { Footer } from '../components/layout/Footer';
import {
  IconArrowRight,
  IconBug,
  IconCheckCircle,
  IconCode,
  IconFlask,
  IconLock,
  IconTarget,
  IconZap,
  PlaywrightLogo,
} from '../components/icons/AppIcons';
import { useMasteryStore } from '../store/masteryStore';
import { useProgressStore } from '../store/progressStore';

// Phase color mapping
const PHASE_THEMES = ['theme-blue', 'theme-teal', 'theme-violet', 'theme-green', 'theme-amber', 'theme-red'];

interface CurriculumPhase {
  readonly id: string;
  readonly label: string;
  readonly title: string;
  readonly minNum: number;
  readonly maxNum: number;
}

const CURRICULUM_PHASES: readonly CurriculumPhase[] = [
  { id: 'phase-0', label: 'Phase 0', title: 'JS & TS Coding Rules (Start Here)', minNum: 0, maxNum: 0 },
  { id: 'phase-1', label: 'Phase 1', title: 'Core Foundations & Locators', minNum: 1, maxNum: 4 },
  { id: 'phase-2', label: 'Phase 2', title: 'Architecture, APIs & CI Scale', minNum: 5, maxNum: 10 },
  { id: 'phase-3', label: 'Phase 3', title: 'Browser Internals & Senior SDET', minNum: 11, maxNum: 16 },
  { id: 'phase-4', label: 'Phase 4', title: 'Enterprise Security, Live Coding & STAR', minNum: 17, maxNum: 20 },
];

type TopicFilter = 'all' | 'core' | 'senior' | 'touched';

function getPhaseTheme(index: number): string {
  return PHASE_THEMES[Math.floor(index / 5) % PHASE_THEMES.length];
}

function getAccuracyToneColor(percent: number): string {
  if (percent >= 80) return 'var(--green)';
  if (percent >= 50) return 'var(--amber)';
  return 'var(--red)';
}

/** Tags that read as APIs/syntax should use the code viewer font. */
function isCodeishTag(label: string): boolean {
  return (
    /[(){}.`]/.test(label) ||
    /[A-Za-z0-9]\/[A-Za-z0-9]/.test(label) ||
    /^(getBy|expect|async|await|test\.|page\.|npx|import|export|const|let|var|locator)/i.test(label)
  );
}

export function HomePage() {
  const { progress, touchedTopics, quizAnswersByTopic } = useProgressStore();
  const { records, completedCodeDrills } = useMasteryStore();
  const [filter, setFilter] = useState<TopicFilter>('all');
  const [query, setQuery] = useState('');

  const completedCount = Object.keys(progress.completedTopics).length;
  const totalCount = topics.length;
  const progressPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const overallQuiz = useMemo(
    () =>
      computeOverallQuizProgress({
        topics,
        getQuestionsForTopic: (file) => getQuizQuestionsUseCase.execute(file),
        answersByTopic: quizAnswersByTopic,
        touchedTopics,
        completedTopics: progress.completedTopics,
      }),
    [progress.completedTopics, quizAnswersByTopic, touchedTopics],
  );

  const masteryStats = useMemo(
    () => muscleMemoryDrillUseCase.computeStats(topics, records),
    [records],
  );

  const filteredTopics = useMemo(() => {
    const q = query.trim().toLowerCase();
    return topics.filter((topic) => {
      const num = Number(topic.number);
      const summary = overallQuiz.byTopic[topic.file];
      if (filter === 'core' && num > 10) return false;
      if (filter === 'senior' && num <= 10) return false;
      if (filter === 'touched' && !summary?.isTouched) return false;
      if (!q) return true;
      return (
        topic.title.toLowerCase().includes(q) ||
        (topic.category ?? '').toLowerCase().includes(q) ||
        (topic.desc ?? '').toLowerCase().includes(q) ||
        (topic.tags ?? []).some((t) => t.label.toLowerCase().includes(q))
      );
    });
  }, [filter, overallQuiz.byTopic, query]);

  const nextTopic = useMemo(() => {
    if (query.trim()) return null;
    if (filter === 'all' && overallQuiz.resumeTopicFile) {
      return topics.find((t) => t.file === overallQuiz.resumeTopicFile) ?? null;
    }
    return filteredTopics.find((t) => !progress.completedTopics[t.file]) ?? null;
  }, [filter, filteredTopics, overallQuiz.resumeTopicFile, progress.completedTopics, query]);

  const weakestTopic = useMemo(() => {
    if (!overallQuiz.weakestTopicFile) return null;
    return topics.find((t) => t.file === overallQuiz.weakestTopicFile) ?? null;
  }, [overallQuiz.weakestTopicFile]);

  const phaseGroups = useMemo(() => {
    return CURRICULUM_PHASES.map((phase) => {
      const phaseTopics = filteredTopics.filter((t) => {
        const n = Number(t.number);
        return n >= phase.minNum && n <= phase.maxNum;
      });
      const totalInPhase = topics.filter((t) => {
        const n = Number(t.number);
        return n >= phase.minNum && n <= phase.maxNum;
      });
      const doneInPhase = totalInPhase.filter((t) => !!progress.completedTopics[t.file]).length;
      const activeInPhase = totalInPhase.filter(
        (t) => overallQuiz.byTopic[t.file]?.status === 'in-progress',
      ).length;
      return {
        phase,
        topics: phaseTopics,
        totalCount: totalInPhase.length,
        doneCount: doneInPhase,
        activeCount: activeInPhase,
      };
    }).filter((g) => g.topics.length > 0);
  }, [filteredTopics, overallQuiz.byTopic, progress.completedTopics]);

  return (
    <div className="home-container home-canvas">
      <div className="site-constrain">
        <TopBar mode="home" />
        <main id="main-content" className="home-wrap home-board animate-page-enter">
          <h1 className="ui-page-heading">
            <PlaywrightLogo size={38} />
            <span>Playwright Learning Path</span>
          </h1>
          <p>
            Learn Playwright from the basics to senior system design. Read focused lessons, build
            automatic recall in the drill gym, and run real tests in a live sandbox.
          </p>

          {(nextTopic || weakestTopic) && (
            <div className="home-next-banner">
              {nextTopic && (
                <>
                  <span className="home-next-label">
                    {overallQuiz.touchedTopicCount === 0 ? 'Recommended Start' : 'Continue Learning'}
                  </span>
                  <Link to={`/pages/${nextTopic.file}`} className="home-next-link">
                    <span>
                      #{nextTopic.number} {nextTopic.title}
                      {overallQuiz.byTopic[nextTopic.file]?.accuracyPercent !== null &&
                        overallQuiz.byTopic[nextTopic.file]?.accuracyPercent !== undefined &&
                        ` (${overallQuiz.byTopic[nextTopic.file].accuracyPercent}% quiz)`}
                    </span>
                    <IconArrowRight size={14} className="home-next-arrow" />
                  </Link>
                </>
              )}
              {weakestTopic && weakestTopic.file !== nextTopic?.file && (
                <>
                  {nextTopic && <span aria-hidden="true" style={{ color: 'var(--ink3)' }}>·</span>}
                  <span className="home-next-label is-review">Needs Review</span>
                  <Link to={`/pages/${weakestTopic.file}`} className="home-next-link is-review">
                    <span>
                      #{weakestTopic.number} {weakestTopic.title} ({overallQuiz.byTopic[weakestTopic.file]?.accuracyPercent}%)
                    </span>
                    <IconArrowRight size={14} className="home-next-arrow" />
                  </Link>
                </>
              )}
            </div>
          )}

          {totalCount > 0 && (
            <div className="home-mastery-strip">
              <div className="home-mastery-box">
                <div className="ui-inline-stat">
                  <span>
                    Topics: {completedCount} / {totalCount} ({progressPercent}%)
                  </span>
                  {overallQuiz.inProgressTopicCount > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span style={{ color: 'var(--blue)' }}>
                        {overallQuiz.inProgressTopicCount} active
                      </span>
                    </>
                  )}
                </div>
                <div className="home-progress-track">
                  <div
                    className="home-progress-fill"
                    style={{ width: `${progressPercent}%`, background: 'var(--green)' }}
                  />
                  <div
                    className="home-progress-fill"
                    style={{
                      width: `${Math.round((overallQuiz.inProgressTopicCount / totalCount) * 100)}%`,
                      background: 'var(--blue)',
                      opacity: 0.72,
                    }}
                  />
                </div>
              </div>
              <div className="home-mastery-box" data-testid="home-quiz-accuracy-box">
                <div className="ui-inline-stat">
                  <IconCheckCircle
                    size={13}
                    style={{
                      color:
                        overallQuiz.totalAnswered > 0
                          ? getAccuracyToneColor(overallQuiz.correctPercent)
                          : 'var(--ink3)',
                    }}
                  />
                  <span>
                    Quiz Accuracy:{' '}
                    <strong>{overallQuiz.correctPercent}%</strong>
                    {' '}({overallQuiz.totalCorrect}/{overallQuiz.totalAnswered}
                    {overallQuiz.totalQuestions > 0 ? ` of ${overallQuiz.totalQuestions} Qs` : ''})
                  </span>
                </div>
                <div className="home-progress-track">
                  <div
                    className="home-progress-fill"
                    style={{
                      width: `${overallQuiz.totalAnswered > 0 ? overallQuiz.correctPercent : 0}%`,
                      background:
                        overallQuiz.totalAnswered > 0
                          ? getAccuracyToneColor(overallQuiz.correctPercent)
                          : 'var(--border)',
                    }}
                  />
                </div>
              </div>
              <div className="home-mastery-box">
                <div className="ui-inline-stat">
                  <span className="ui-inline-pair">
                    <IconLock size={13} />
                    <span>
                      Muscle Memory: {masteryStats.lockedCount}/{masteryStats.totalQuestions} ({masteryStats.masteryPercent}%)
                    </span>
                  </span>
                  <span className="ui-inline-pair">
                    <IconCode size={13} />
                    <span>
                      Drills: {completedCodeDrills.length}/{codeDrills.length}
                    </span>
                  </span>
                </div>
                <div className="home-progress-track">
                  <div
                    className="home-progress-fill"
                    style={{ width: `${masteryStats.masteryPercent}%`, background: 'var(--blue)' }}
                  />
                </div>
              </div>
            </div>
          )}

          <div className="home-action-buttons">
            <Link to="/sandbox" className="home-roadmap-btn home-sandbox-btn" style={{ textDecoration: 'none' }}>
              <span className="home-mode-icon is-green" aria-hidden="true">
                <IconFlask size={16} />
              </span>
              <span className="home-mode-text">
                <span className="home-mode-title desktop-text">Live Playwright Sandbox</span>
                <span className="home-mode-title mobile-text">Sandbox</span>
                <span className="home-mode-sub">Write &amp; run specs</span>
              </span>
              <IconArrowRight size={13} className="home-mode-arrow" />
            </Link>
            <Link to="/drill" className="home-roadmap-btn home-drill-btn" style={{ textDecoration: 'none' }}>
              <span className="home-mode-icon is-blue" aria-hidden="true">
                <IconZap size={16} />
              </span>
              <span className="home-mode-text">
                <span className="home-mode-title desktop-text">Muscle-Memory Drill Gym</span>
                <span className="home-mode-title mobile-text">Drill Gym</span>
                <span className="home-mode-sub">3× streak recall</span>
              </span>
              <IconArrowRight size={13} className="home-mode-arrow" />
            </Link>
            <Link to="/interview" className="home-roadmap-btn home-mock-btn" style={{ textDecoration: 'none' }}>
              <span className="home-mode-icon is-violet" aria-hidden="true">
                <IconTarget size={16} />
              </span>
              <span className="home-mode-text">
                <span className="home-mode-title desktop-text">Mock Interview Simulator</span>
                <span className="home-mode-title mobile-text">Mock Prep</span>
                <span className="home-mode-sub">Timed oral &amp; code</span>
              </span>
              <IconArrowRight size={13} className="home-mode-arrow" />
            </Link>
            <Link
              to="/pages/pw-interview-bank.html"
              className="home-roadmap-btn home-interview-lab-btn"
              style={{ textDecoration: 'none' }}
            >
              <span className="home-mode-icon is-amber" aria-hidden="true">
                <IconBug size={16} />
              </span>
              <span className="home-mode-text">
                <span className="home-mode-title desktop-text">Interview Q&amp;A &amp; Bug Lab</span>
                <span className="home-mode-title mobile-text">Bug Lab</span>
                <span className="home-mode-sub">100+ QA scenarios</span>
              </span>
              <IconArrowRight size={13} className="home-mode-arrow" />
            </Link>
          </div>

          <div className="home-filter-row">
            <fieldset className="home-filter-pills" style={{ border: 'none', padding: 0, margin: 0 }}>
              <legend className="visually-hidden">Filter topics by level</legend>
              <button
                type="button"
                className={`interview-pill-btn${filter === 'all' ? ' is-active' : ''}`}
                onClick={() => setFilter('all')}
              >
                All ({topics.length})
              </button>
              <button
                type="button"
                className={`interview-pill-btn${filter === 'core' ? ' is-active' : ''}`}
                onClick={() => setFilter('core')}
              >
                Core (0–10)
              </button>
              <button
                type="button"
                className={`interview-pill-btn${filter === 'senior' ? ' is-active' : ''}`}
                onClick={() => setFilter('senior')}
              >
                Senior &amp; Interview (11–20)
              </button>
              <button
                type="button"
                className={`interview-pill-btn${filter === 'touched' ? ' is-active' : ''}`}
                onClick={() => setFilter('touched')}
              >
                Started ({overallQuiz.touchedTopicCount})
              </button>
            </fieldset>
            <input
              type="search"
              className="home-search-input"
              placeholder="Search topics (e.g. fixture, iframe, clock, shard)..."
              aria-label="Search Playwright topics"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div key={filter} className="home-phase-list tab-panel-animate">
            {phaseGroups.map(({ phase, topics: groupTopics, totalCount: phaseTotal, doneCount, activeCount }) => (
              <section key={phase.id} className="home-phase-group" aria-labelledby={`heading-${phase.id}`}>
                <div className="home-phase-header">
                  <div className="home-phase-title-row">
                    <span className="home-phase-chip">{phase.label}</span>
                    <h2 id={`heading-${phase.id}`} className="home-phase-title">{phase.title}</h2>
                  </div>
                  <span className="home-phase-count">
                    {doneCount}/{phaseTotal} completed
                    {activeCount > 0 ? ` · ${activeCount} in progress` : ''}
                  </span>
                </div>
                <div className="topic-grid">
                  {groupTopics.map((topic) => {
                    const originalIndex = topics.findIndex((t) => t.file === topic.file);
                    const summary = overallQuiz.byTopic[topic.file];
                    const isComplete = !!progress.completedTopics[topic.file];
                    const isTouched = summary?.status === 'in-progress';
                    const cardClass = [
                      'topic-card',
                      getPhaseTheme(originalIndex),
                      isComplete ? 'is-completed' : '',
                      isTouched ? 'is-touched' : '',
                    ]
                      .filter(Boolean)
                      .join(' ');
                    return (
                      <Link
                        key={topic.file}
                        to={`/pages/${topic.file}`}
                        className={cardClass}
                      >
                        <div className="tc-num">
                          <span className="tc-num-badge">{topic.number}</span>
                          <span className="tc-category">{topic.category}</span>
                          {isComplete && (
                            <span className="tc-completed-badge" aria-label="Completed">
                              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                            </span>
                          )}
                          {!isComplete && isTouched && (
                            <span className="tc-touched-badge" aria-label="In progress">
                              In Progress
                            </span>
                          )}
                        </div>
                        <div className="tc-title">{topic.title}</div>
                        {topic.desc && <div className="tc-desc">{topic.desc}</div>}
                        {topic.tags && (
                          <div className="tc-tags">
                            {topic.tags.map((tag) => (
                              <span
                                key={tag.label}
                                className={`tc-tag${isCodeishTag(tag.label) ? ' is-code' : ''}`}
                              >
                                {tag.label}
                              </span>
                            ))}
                          </div>
                        )}
                        {summary && summary.totalQuestions > 0 && (
                          <div className="tc-quiz-foot">
                            <div className="tc-quiz-meta">
                              {summary.answeredCount > 0 ? (
                                <span
                                  className="tc-quiz-score"
                                  style={{ color: getAccuracyToneColor(summary.accuracyPercent ?? 0) }}
                                >
                                  Quiz: {summary.accuracyPercent}% correct ({summary.correctCount}/{summary.answeredCount})
                                </span>
                              ) : (
                                <span className="tc-quiz-empty">
                                  {isTouched
                                    ? `Visited · Quiz 0/${summary.totalQuestions}`
                                    : `${summary.totalQuestions} quiz Qs`}
                                </span>
                              )}
                              {summary.answeredCount > 0 ? (
                                <span className="tc-quiz-coverage">
                                  {summary.answeredCount}/{summary.totalQuestions}
                                </span>
                              ) : (
                                <IconArrowRight size={13} className="tc-arrow" />
                              )}
                            </div>
                            {summary.answeredCount > 0 && (
                              <div className="tc-quiz-bar">
                                <div
                                  className="tc-quiz-bar-fill"
                                  style={{
                                    width: `${summary.coveragePercent}%`,
                                    background: getAccuracyToneColor(summary.accuracyPercent ?? 0),
                                  }}
                                />
                              </div>
                            )}
                          </div>
                        )}
                      </Link>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
          {filteredTopics.length === 0 && (
            <p style={{ textAlign: 'center', color: 'var(--ink3)', marginTop: '2rem' }}>
              {filter === 'touched' && !query.trim()
                ? 'No topics started yet. Open any lesson or answer a quiz to see your active topics here.'
                : `No topics match "${query}". Try clearing the search filter.`}
            </p>
          )}
        </main>
      </div>
      <Footer />
    </div>
  );
}
