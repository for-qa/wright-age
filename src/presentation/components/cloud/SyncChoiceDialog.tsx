import { useState } from 'react';
import {
  normalizeCloudMastery,
  normalizeCloudProgress,
  normalizeCloudQuizAnswers,
  summarizeLearningCounts,
  type LearningCountsSummary,
} from '../../../core/use-cases/CloudSyncMergeUseCase';
import { readLocalSnapshot } from '../../../data/cloud/cloudStorageBridge';
import { useCloudSessionContext } from '../../hooks/useCloudSession';

function formatSavedTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return 'Previously saved';
  return `Saved ${parsed.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })}`;
}

function formatSummaryLine(summary: LearningCountsSummary): string {
  const parts = [
    `${summary.completedTopics} completed topic${summary.completedTopics === 1 ? '' : 's'}`,
    `${summary.quizAnswers} quiz answer${summary.quizAnswers === 1 ? '' : 's'}`,
    `${summary.masteredQuestions} mastered Q${summary.masteredQuestions === 1 ? '' : 's'}`,
  ];
  if (summary.completedDrills > 0) {
    parts.push(`${summary.completedDrills} code drill${summary.completedDrills === 1 ? '' : 's'}`);
  }
  return parts.join(' · ');
}

export function SyncChoiceDialog() {
  const cloud = useCloudSessionContext();
  const [dismissedAt, setDismissedAt] = useState<string | null>(null);

  const row = cloud.sync.conflictRow;
  if (!cloud.sync.hasConflict || !row || dismissedAt === row.updated_at) {
    return null;
  }

  const local = readLocalSnapshot();
  const localSummary = summarizeLearningCounts(local.progress, local.quizAnswers, local.mastery);
  const cloudSummary = summarizeLearningCounts(
    normalizeCloudProgress(row.progress),
    normalizeCloudQuizAnswers(row.quiz_answers),
    normalizeCloudMastery(row.mastery),
  );

  const isInitialLink = cloud.sync.conflictReason !== 'diverged';
  const description = isInitialLink
    ? 'You practiced on this device before signing in, and this account already has saved progress in the database. Which progress would you like to keep?'
    : 'Both this device and your saved cloud account have newer changes since your last sync. Choose which copy to keep:';

  return (
    <dialog className="sync-choice-backdrop" open aria-labelledby="sync-choice-title">
      <button
        type="button"
        className="sync-choice-scrim"
        aria-label="Decide later"
        onClick={() => setDismissedAt(row.updated_at)}
      />
      <div className="sync-choice-card">
        <div className="sync-choice-head">
          <span className="sync-choice-badge">Cloud Sync Choice</span>
          <h2 id="sync-choice-title" className="sync-choice-title">
            Choose Which Progress to Use
          </h2>
          <p className="sync-choice-desc">{description}</p>
        </div>

        <div className="sync-choice-options">
          <div className="sync-choice-option is-cloud">
            <div className="sync-choice-option-top">
              <span className="sync-choice-option-name">Saved Account Data</span>
              <span className="sync-choice-option-meta">{formatSavedTime(row.updated_at)}</span>
            </div>
            <p className="sync-choice-option-stats">{formatSummaryLine(cloudSummary)}</p>
            <button
              type="button"
              className="sync-choice-btn is-primary"
              disabled={cloud.busy}
              onClick={cloud.useCloud}
            >
              Use Saved Data
            </button>
          </div>

          <div className="sync-choice-option">
            <div className="sync-choice-option-top">
              <span className="sync-choice-option-name">This Device (Local)</span>
              <span className="sync-choice-option-meta">Unsynced browser data</span>
            </div>
            <p className="sync-choice-option-stats">{formatSummaryLine(localSummary)}</p>
            <button
              type="button"
              className="sync-choice-btn"
              disabled={cloud.busy}
              onClick={() => void cloud.keepLocal()}
            >
              {cloud.busy ? 'Uploading...' : 'Use Local Data'}
            </button>
          </div>
        </div>

        <div className="sync-choice-foot">
          <button
            type="button"
            className="sync-choice-later"
            disabled={cloud.busy}
            onClick={() => setDismissedAt(row.updated_at)}
          >
            Decide later (from profile menu)
          </button>
        </div>
      </div>
    </dialog>
  );
}
