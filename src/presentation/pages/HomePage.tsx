import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { muscleMemoryDrillUseCase } from '../../data/di/container';
import { codeDrills } from '../../data/static/code-drills';
import { topics } from '../../data/static/topics';
import { TopBar } from '../components/layout/TopBar';
import { Footer } from '../components/layout/Footer';
import {
  IconBug,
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
  { id: 'phase-1', label: 'Phase 1', title: 'Core Foundations & Locators', minNum: 1, maxNum: 4 },
  { id: 'phase-2', label: 'Phase 2', title: 'Architecture, APIs & CI Scale', minNum: 5, maxNum: 10 },
  { id: 'phase-3', label: 'Phase 3', title: 'Browser Internals & Senior SDET', minNum: 11, maxNum: 16 },
  { id: 'phase-4', label: 'Phase 4', title: 'Enterprise Security, Live Coding & STAR', minNum: 17, maxNum: 20 },
];

type TopicFilter = 'all' | 'core' | 'senior';

function getPhaseTheme(index: number): string {
  return PHASE_THEMES[Math.floor(index / 5) % PHASE_THEMES.length];
}

export function HomePage() {
  const { progress } = useProgressStore();
  const { records, completedCodeDrills } = useMasteryStore();
  const [filter, setFilter] = useState<TopicFilter>('all');
  const [query, setQuery] = useState('');

  const completedCount = Object.keys(progress.completedTopics).length;
  const totalCount = topics.length;
  const progressPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const masteryStats = useMemo(
    () => muscleMemoryDrillUseCase.computeStats(topics, records),
    [records],
  );

  const filteredTopics = useMemo(() => {
    const q = query.trim().toLowerCase();
    return topics.filter((topic) => {
      const num = Number(topic.number);
      if (filter === 'core' && num > 10) return false;
      if (filter === 'senior' && num <= 10) return false;
      if (!q) return true;
      return (
        topic.title.toLowerCase().includes(q) ||
        (topic.category ?? '').toLowerCase().includes(q) ||
        (topic.desc ?? '').toLowerCase().includes(q) ||
        (topic.tags ?? []).some((t) => t.label.toLowerCase().includes(q))
      );
    });
  }, [filter, query]);

  const nextTopic = useMemo(() => {
    if (query.trim()) return null;
    return filteredTopics.find((t) => !progress.completedTopics[t.file]) ?? null;
  }, [filteredTopics, progress.completedTopics, query]);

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
      return {
        phase,
        topics: phaseTopics,
        totalCount: totalInPhase.length,
        doneCount: doneInPhase,
      };
    }).filter((g) => g.topics.length > 0);
  }, [filteredTopics, progress.completedTopics]);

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

          {totalCount > 0 && (
            <div className="home-mastery-strip">
              <div className="home-mastery-box">
                <div style={{ fontSize: '12px', fontFamily: 'var(--sans)', fontWeight: 500, fontVariantNumeric: 'tabular-nums', color: 'var(--ink3)', marginBottom: '0.35rem' }}>
                  Topics: {completedCount} / {totalCount} ({progressPercent}%)
                </div>
                <div style={{ height: 6, background: 'var(--surface2)', borderRadius: 3, overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${progressPercent}%`, background: 'var(--green)', borderRadius: 3, transition: 'width 0.4s ease' }} />
                </div>
              </div>
              <div className="home-mastery-box">
                <div className="ui-inline-stat">
                  <IconLock size={13} />
                  <span>
                    Muscle Memory: {masteryStats.lockedCount} / {masteryStats.totalQuestions} ({masteryStats.masteryPercent}%)
                  </span>
                  <span aria-hidden="true">·</span>
                  <IconCode size={13} />
                  <span>
                    Drills: {completedCodeDrills.length}/{codeDrills.length}
                  </span>
                </div>
                <div style={{ height: 6, background: 'var(--surface2)', borderRadius: 3, overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${masteryStats.masteryPercent}%`, background: 'var(--blue)', borderRadius: 3, transition: 'width 0.4s ease' }} />
                </div>
              </div>
            </div>
          )}

          {nextTopic && (
            <div className="home-next-banner">
              <span className="home-next-label">
                {completedCount === 0 ? 'Recommended Start' : 'Continue Learning'}
              </span>
              <Link to={`/pages/${nextTopic.file}`} className="home-next-link">
                <span>#{nextTopic.number} {nextTopic.title}</span>
                <span aria-hidden="true">→</span>
              </Link>
            </div>
          )}

          <div className="home-action-buttons">
            <Link to="/sandbox" className="home-roadmap-btn home-sandbox-btn" style={{ textDecoration: 'none' }}>
              <IconFlask size={16} />
              <span className="desktop-text">Live Playwright Sandbox</span>
              <span className="mobile-text">Sandbox</span>
            </Link>
            <Link to="/drill" className="home-roadmap-btn home-drill-btn" style={{ textDecoration: 'none' }}>
              <IconZap size={16} />
              <span className="desktop-text">Muscle-Memory Drill Gym</span>
              <span className="mobile-text">Drill Gym</span>
            </Link>
            <Link to="/interview" className="home-roadmap-btn" style={{ textDecoration: 'none' }}>
              <IconTarget size={16} />
              <span className="desktop-text">Mock Interview Simulator</span>
              <span className="mobile-text">Mock Interview</span>
            </Link>
            <Link
              to="/pages/pw-interview-bank.html"
              className="home-roadmap-btn home-interview-lab-btn"
              style={{ textDecoration: 'none' }}
            >
              <IconBug size={16} />
              <span className="desktop-text">Interview Q&amp;A &amp; Bug Lab</span>
              <span className="mobile-text">Bug Lab</span>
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
                Core (1–10)
              </button>
              <button
                type="button"
                className={`interview-pill-btn${filter === 'senior' ? ' is-active' : ''}`}
                onClick={() => setFilter('senior')}
              >
                Senior &amp; Interview (11–20)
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
            {phaseGroups.map(({ phase, topics: groupTopics, totalCount: phaseTotal, doneCount }) => (
              <section key={phase.id} className="home-phase-group" aria-labelledby={`heading-${phase.id}`}>
                <div className="home-phase-header">
                  <div className="home-phase-title-row">
                    <span className="home-phase-chip">{phase.label}</span>
                    <h2 id={`heading-${phase.id}`} className="home-phase-title">{phase.title}</h2>
                  </div>
                  <span className="home-phase-count">
                    {doneCount}/{phaseTotal} completed
                  </span>
                </div>
                <div className="topic-grid">
                  {groupTopics.map((topic) => {
                    const originalIndex = topics.findIndex((t) => t.file === topic.file);
                    const isComplete = !!progress.completedTopics[topic.file];
                    return (
                      <Link
                        key={topic.file}
                        to={`/pages/${topic.file}`}
                        className={`topic-card ${getPhaseTheme(originalIndex)}`}
                        style={{ position: 'relative' }}
                      >
                        {isComplete && (
                          <div className="tc-completed-badge" aria-label="Completed">
                            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                          </div>
                        )}
                        <div className="tc-num">
                          <span className="tc-num-badge">{topic.number}</span>
                          {topic.category}
                        </div>
                        <div className="tc-title">{topic.title}</div>
                        {topic.desc && <div className="tc-desc">{topic.desc}</div>}
                        {topic.tags && (
                          <div className="tc-tags">
                            {topic.tags.map((tag) => (
                              <span key={tag.label} className="tc-tag">{tag.label}</span>
                            ))}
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
              No topics match "{query}". Try clearing the search filter.
            </p>
          )}
        </main>
      </div>
      <Footer />
    </div>
  );
}
