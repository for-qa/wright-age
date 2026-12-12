import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { muscleMemoryDrillUseCase } from '../../data/di/container';
import { codeDrills } from '../../data/static/code-drills';
import { topics } from '../../data/static/topics';
import { TopBar } from '../components/layout/TopBar';
import { Footer } from '../components/layout/Footer';
import { useMasteryStore } from '../store/masteryStore';
import { useProgressStore } from '../store/progressStore';

// Phase color mapping
const PHASE_THEMES = ['theme-blue', 'theme-teal', 'theme-violet', 'theme-green', 'theme-amber', 'theme-red'];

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

  return (
    <div className="home-container">
      <div className="site-constrain">
        <TopBar mode="home" />
        <main id="main-content" className="home-wrap">
          <h1>🎭 Playwright Learning Path</h1>
          <p>
            A complete, beginner-to-lead Playwright curriculum, active-recall muscle-memory gym,
            and live-coding lab built to crack any Playwright interview.
          </p>

          {totalCount > 0 && (
            <div className="home-mastery-strip">
              <div className="home-mastery-box">
                <div style={{ fontSize: '12px', fontFamily: 'var(--mono)', color: 'var(--ink3)', marginBottom: '0.35rem' }}>
                  Topics: {completedCount} / {totalCount} ({progressPercent}%)
                </div>
                <div style={{ height: 6, background: 'var(--surface2)', borderRadius: 3, overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${progressPercent}%`, background: 'var(--green)', borderRadius: 3, transition: 'width 0.4s ease' }} />
                </div>
              </div>
              <div className="home-mastery-box">
                <div style={{ fontSize: '12px', fontFamily: 'var(--mono)', color: 'var(--ink3)', marginBottom: '0.35rem' }}>
                  🔒 Muscle Memory: {masteryStats.lockedCount} / {masteryStats.totalQuestions} ({masteryStats.masteryPercent}%) · 💻 Drills: {completedCodeDrills.length}/{codeDrills.length}
                </div>
                <div style={{ height: 6, background: 'var(--surface2)', borderRadius: 3, overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${masteryStats.masteryPercent}%`, background: 'var(--blue)', borderRadius: 3, transition: 'width 0.4s ease' }} />
                </div>
              </div>
            </div>
          )}

          <div className="home-action-buttons" style={{ flexWrap: 'wrap' }}>
            <Link to="/drill" className="home-roadmap-btn home-drill-btn" style={{ textDecoration: 'none' }}>
              <span aria-hidden="true">💪</span>
              <span className="desktop-text">Muscle-Memory Drill Gym</span>
              <span className="mobile-text">Drill Gym</span>
            </Link>
            <Link to="/interview" className="home-roadmap-btn" style={{ textDecoration: 'none' }}>
              <span aria-hidden="true">🎯</span>
              <span className="desktop-text">Mock Interview Simulator</span>
              <span className="mobile-text">Mock Interview</span>
            </Link>
            <Link
              to="/pages/pw-interview-bank.html"
              className="home-roadmap-btn home-interview-lab-btn"
              style={{ textDecoration: 'none' }}
            >
              <span aria-hidden="true">⚡</span>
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

          <div className="topic-grid">
            {filteredTopics.map((topic) => {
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
                        <span key={tag.label} className="tc-tag" style={{ background: tag.bg, color: tag.color }}>{tag.label}</span>
                      ))}
                    </div>
                  )}
                </Link>
              );
            })}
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
