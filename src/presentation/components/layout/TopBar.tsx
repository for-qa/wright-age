import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { summarizeSingleTopic } from '../../../core/use-cases/TopicQuizProgressUseCase';
import { getQuizQuestionsUseCase } from '../../../data/di/container';
import { topics } from '../../../data/static/topics';
import { useProgressStore } from '../../store/progressStore';
import { useThemeStore } from '../../store/themeStore';
import { forceAppUpdateAndReload } from '../../utils/pwaReload';
import { PlaywrightLogo } from '../icons/AppIcons';
import { CloudUserChip } from '../cloud/CloudUserChip';

interface TopBarProps {
  readonly mode?: 'home' | 'topic';
  readonly onToggleSidebar?: () => void;
  readonly children?: React.ReactNode;
  readonly topicNavFile?: string;
}

type TopicData = typeof topics[0];

interface CompactTopicNavProps {
  readonly prevTopic: TopicData | null;
  readonly nextTopic: TopicData | null;
}

function CompactTopicNav({ prevTopic, nextTopic }: CompactTopicNavProps) {
  return (
    <div className="tb-topic-nav" aria-label="Topic navigation">
      {prevTopic ? (
        <Link to={`/pages/${prevTopic.file}`} className="tb-topic-nav-btn" aria-label={`Previous topic: ${prevTopic.title}`} title={`Previous: ${prevTopic.title}`}>
          <svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"></polyline></svg>
        </Link>
      ) : (
        <span className="tb-topic-nav-btn is-disabled" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg>
        </span>
      )}
      {nextTopic ? (
        <Link to={`/pages/${nextTopic.file}`} className="tb-topic-nav-btn" aria-label={`Next topic: ${nextTopic.title}`} title={`Next: ${nextTopic.title}`}>
          <svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"></polyline></svg>
        </Link>
      ) : (
        <Link to="/" className="tb-topic-nav-btn" aria-label="Finish and back to index" title="Finish and back to index">
          <svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path><polyline points="9 22 9 12 15 12 15 22"></polyline></svg>
        </Link>
      )}
    </div>
  );
}

interface ThemeToggleBtnProps {
  readonly theme: string;
  readonly toggleTheme: () => void;
  readonly style?: React.CSSProperties;
}

function ThemeToggleBtn({ theme, toggleTheme, style }: ThemeToggleBtnProps) {
  return (
    <button className="tb-theme-btn" title="Toggle dark/light mode" onClick={toggleTheme} style={style} aria-label="Toggle dark/light mode">
      {theme === 'dark' ? (
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2"></path><path d="M12 20v2"></path><path d="m4.93 4.93 1.41 1.41"></path><path d="m17.66 17.66 1.41 1.41"></path><path d="M2 12h2"></path><path d="M20 12h2"></path><path d="m6.34 17.66-1.41 1.41"></path><path d="m19.07 4.93-1.41 1.41"></path></svg>
      ) : (
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a7 7 0 1 0 10.5 10.5Z"></path></svg>
      )}
    </button>
  );
}

interface RefreshAppBtnProps {
  readonly isUpdating: boolean;
  readonly hasUpdate: boolean;
  readonly onRefresh: () => void;
}

function RefreshAppBtn({ isUpdating, hasUpdate, onRefresh }: RefreshAppBtnProps) {
  let label = 'Update & reload app';
  if (isUpdating) label = 'Updating app...';
  else if (hasUpdate) label = 'New update ready — click to reload app';

  return (
    <button
      type="button"
      className={`tb-theme-btn tb-refresh-btn${isUpdating ? ' is-updating' : ''}${hasUpdate ? ' is-update-ready' : ''}`}
      title={label}
      aria-label={label}
      disabled={isUpdating}
      onClick={onRefresh}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M21 12a9 9 0 1 1-2.64-6.36" />
        <polyline points="21 3 21 9 15 9" />
      </svg>
      {hasUpdate && !isUpdating && <span className="tb-refresh-dot" aria-hidden="true" />}
    </button>
  );
}

interface TopicHeaderInfoProps {
  readonly backTo: string;
  readonly currentTopicCategory: string;
  readonly children: React.ReactNode;
}

function TopicHeaderInfo({ backTo, currentTopicCategory, children }: TopicHeaderInfoProps) {
  return (
    <>
      <Link to={backTo} className="tb-back" aria-label="Back to index">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5"></path><path d="m12 19-7-7 7-7"></path></svg>
        <span>Index</span>
      </Link>
      <div className="tb-topic-title">
        <span className="tb-topic-category-chip">{currentTopicCategory}</span>
        {children}
      </div>
    </>
  );
}

function getTopbarClass(mode: TopBarProps['mode']): string {
  if (mode === 'topic') return 'is-topic-topbar';
  if (mode === 'home') return 'home-topbar';
  return '';
}

export function TopBar({ mode = 'home', onToggleSidebar, children, topicNavFile }: TopBarProps) {
  const { theme, toggleTheme } = useThemeStore();
  const { progress, quizAnswersByTopic } = useProgressStore();
  const { topicFile } = useParams<{ topicFile: string }>();
  const [isUpdating, setIsUpdating] = useState(false);
  const [hasUpdate, setHasUpdate] = useState(false);

  const topicQuizProgress = useMemo(() => {
    if (!topicFile) return null;
    const questions = getQuizQuestionsUseCase.execute(topicFile);
    if (questions.length === 0) return null;
    return summarizeSingleTopic(topicFile, questions, quizAnswersByTopic[topicFile] ?? {});
  }, [quizAnswersByTopic, topicFile]);

  const completedTopicsCount = Object.keys(progress.completedTopics).length;
  const completedTopicsPct = topics.length > 0 ? Math.round((completedTopicsCount / topics.length) * 100) : 0;

  useEffect(() => {
    const onSwUpdate = () => setHasUpdate(true);
    window.addEventListener('pw-sw-update', onSwUpdate);
    return () => window.removeEventListener('pw-sw-update', onSwUpdate);
  }, []);

  const handleRefresh = () => {
    if (isUpdating) return;
    setIsUpdating(true);
    void forceAppUpdateAndReload();
  };

  const currentTopic = topics.find(t => t.file === topicFile);

  const navIdx = topicNavFile ? topics.findIndex(t => t.file === topicNavFile) : -1;
  const prevTopic = navIdx > 0 ? topics[navIdx - 1] : null;
  const nextTopic = navIdx !== -1 && navIdx < topics.length - 1 ? topics[navIdx + 1] : null;
  const showTopicNav = navIdx !== -1;

  const topbarClass = getTopbarClass(mode);

  return (
    <div id="topbar" className={topbarClass}>
      {mode === 'topic' && onToggleSidebar && (
        <button className="tb-hamburger" title="Open menu" onClick={onToggleSidebar} aria-label="Open menu">
          <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round"><line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="18" x2="21" y2="18"></line></svg>
        </button>
      )}

      {/* Brand — always shown */}
      <div className="tb-brand">
        <PlaywrightLogo size={26} className="tb-brand-logo" />
        <div>
          <div className="tb-brand-name">Playwright Learning Path</div>
          <div className="tb-brand-sub">E2E Testing Guide</div>
        </div>
      </div>

      {mode === 'topic' && (
        <TopicHeaderInfo
          backTo="/"
          currentTopicCategory={currentTopic?.category ?? ''}
        >
          {children}
        </TopicHeaderInfo>
      )}

      {/* Compact prev/next topic navigation (mobile header bar only) */}
      {showTopicNav && <CompactTopicNav prevTopic={prevTopic} nextTopic={nextTopic} />}

      {mode === 'topic' && (
        <div
          className="tb-progress"
          title={
            topicQuizProgress && topicQuizProgress.answeredCount > 0
              ? `Topic quiz accuracy: ${topicQuizProgress.correctCount}/${topicQuizProgress.answeredCount} (${topicQuizProgress.accuracyPercent}%)`
              : `Completed ${completedTopicsCount} of ${topics.length} topics`
          }
        >
          <span className="tb-prog-bar" aria-hidden="true">
            <span
              className="tb-prog-fill"
              style={{
                width: `${topicQuizProgress && topicQuizProgress.answeredCount > 0 ? topicQuizProgress.coveragePercent : completedTopicsPct}%`,
              }}
            />
          </span>
          <span className="tb-prog-text">
            {topicQuizProgress && topicQuizProgress.answeredCount > 0
              ? `Quiz ${topicQuizProgress.accuracyPercent}% (${topicQuizProgress.correctCount}/${topicQuizProgress.answeredCount})`
              : `${completedTopicsCount}/${topics.length} done`}
          </span>
        </div>
      )}

      {/* Account/Backup + App Update/Reload + Theme toggle — always on the far right */}
      <div className="tb-actions">
        <CloudUserChip />
        <RefreshAppBtn
          isUpdating={isUpdating}
          hasUpdate={hasUpdate}
          onRefresh={handleRefresh}
        />
        <ThemeToggleBtn theme={theme} toggleTheme={toggleTheme} />
      </div>
    </div>
  );
}
