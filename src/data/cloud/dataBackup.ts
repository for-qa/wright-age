import {
  CLOUD_SCHEMA_VERSION,
  containsSecretFields,
  normalizeCloudMastery,
  normalizeCloudPrefs,
  normalizeCloudProgress,
  normalizeCloudQuizAnswers,
  payloadTooLarge,
} from '../../core/use-cases/CloudSyncMergeUseCase';
import { emitCloudToast, notifyLearningWrite } from './cloudEvents';
import { applySnapshotToLocalStorage, readLocalSnapshot } from './cloudStorageBridge';

export interface LearningBackupFile {
  app: 'wright-age';
  schemaVersion: number;
  exportedAt: string;
  progress: ReturnType<typeof normalizeCloudProgress>;
  quizAnswers: ReturnType<typeof normalizeCloudQuizAnswers>;
  mastery: ReturnType<typeof normalizeCloudMastery>;
  prefs: NonNullable<ReturnType<typeof normalizeCloudPrefs>>;
}

export interface ImportBackupSummary {
  completedTopics: number;
  quizTopics: number;
  masteryRecords: number;
  completedDrills: number;
}

export function buildLocalBackupPayload(): LearningBackupFile {
  const snapshot = readLocalSnapshot();
  return {
    app: 'wright-age',
    schemaVersion: CLOUD_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    progress: snapshot.progress,
    quizAnswers: snapshot.quizAnswers,
    mastery: snapshot.mastery,
    prefs: snapshot.prefs,
  };
}

export function exportLocalBackupJson(): string {
  return JSON.stringify(buildLocalBackupPayload(), null, 2);
}

export function downloadLocalBackupFile(): void {
  const json = exportLocalBackupJson();
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const link = document.createElement('a');
  link.href = url;
  link.download = `playwright-learning-backup-${dateStamp}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  emitCloudToast('Exported learning backup JSON.', 'success');
}

export function importLocalBackupJson(rawJson: string): ImportBackupSummary {
  if (payloadTooLarge(rawJson)) {
    throw new Error('Backup file exceeds maximum allowed size (1.5 MB).');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Selected file is not valid JSON.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid backup structure.');
  }

  if (containsSecretFields(parsed)) {
    throw new Error('Backup rejected: unexpected secret or credential fields found.');
  }

  const record = parsed as Record<string, unknown>;
  if (record.app !== 'wright-age') {
    throw new Error('Backup rejected: file does not match Playwright Learning Path.');
  }

  const version = Number(record.schemaVersion ?? 1);
  if (!Number.isFinite(version) || version > CLOUD_SCHEMA_VERSION) {
    throw new Error(`Backup schema v${version} is newer than this app.`);
  }

  const progress = normalizeCloudProgress(record.progress);
  const quizAnswers = normalizeCloudQuizAnswers(record.quizAnswers);
  const mastery = normalizeCloudMastery(record.mastery);
  const prefs = normalizeCloudPrefs(record.prefs);

  applySnapshotToLocalStorage(
    { progress, quizAnswers, mastery, prefs },
    { applyPrefs: Boolean(prefs) },
  );
  notifyLearningWrite('backup');

  return {
    completedTopics: Object.keys(progress.completedTopics).length,
    quizTopics: Object.keys(quizAnswers).length,
    masteryRecords: Object.keys(mastery.records).length,
    completedDrills: mastery.completedCodeDrills.length,
  };
}
