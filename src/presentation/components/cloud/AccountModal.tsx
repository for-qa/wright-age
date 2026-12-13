import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import type { CloudSessionState } from '../../hooks/useCloudSession';
import { displayUser } from '../../../data/cloud/cloudAuth';
import {
  downloadLocalBackupFile,
  importLocalBackupJson,
} from '../../../data/cloud/dataBackup';
import { emitCloudToast } from '../../../data/cloud/cloudEvents';
import { CloudAvatar } from './CloudAvatar';

interface AccountModalProps {
  readonly onClose: () => void;
  readonly cloud: CloudSessionState;
}

function formatSyncTimestamp(iso: string | null): string {
  if (!iso) return 'Not synced yet';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return 'Not synced yet';
  return parsed.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function getStatusBadgeText(cloud: CloudSessionState): string {
  if (!cloud.configured) return 'Local-only mode';
  if (!cloud.user) return 'Not signed in';
  const map: Record<CloudSessionState['sync']['status'], string> = {
    local: 'Ready to sync',
    syncing: 'Syncing...',
    synced: 'Synced',
    offline: 'Offline queued',
    error: 'Sync error',
    conflict: 'Conflict detected',
  };
  return map[cloud.sync.status];
}

interface AuthSectionProps {
  readonly cloud: CloudSessionState;
  readonly statusBadge: string;
  readonly confirmDelete: boolean;
  readonly setConfirmDelete: (v: boolean) => void;
  readonly onConfirmDelete: () => Promise<void>;
}

function AccountAuthSection({
  cloud,
  statusBadge,
  confirmDelete,
  setConfirmDelete,
  onConfirmDelete,
}: AuthSectionProps) {
  if (!cloud.configured) {
    return (
      <div className="account-card">
        <div className="account-profile-row">
          <span className="account-profile-name">Local-Only Storage</span>
          <span className="account-status-pill is-local">Local-only mode</span>
        </div>
        <p className="account-card-desc">
          Your progress is saved locally in this browser. To enable Google login and Postgres cloud
          sync, add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> in{' '}
          <code>.env.local</code> and apply <code>supabase/LATEST_FULL.sql</code>.
        </p>
      </div>
    );
  }

  if (!cloud.user) {
    return (
      <div className="account-card">
        <div className="account-profile-row">
          <span className="account-profile-name">Cloud Sync via Google</span>
          <span className="account-status-pill is-local">{statusBadge}</span>
        </div>
        <p className="account-card-desc">
          Sign in with Google to save your progress in Supabase Postgres and keep desktop &amp;
          mobile PWA synced automatically.
        </p>
        {cloud.seatInfo && (
          <div className="account-meta-line">
            Beta seats:{' '}
            <strong>
              {cloud.seatInfo.current} / {cloud.seatInfo.max}
            </strong>{' '}
            used
          </div>
        )}
        <div className="account-btn-row">
          <button
            type="button"
            className="account-btn account-btn-primary"
            disabled={cloud.busy || cloud.seatInfo?.open === false}
            onClick={() => void cloud.signIn()}
          >
            Continue with Google
          </button>
        </div>
      </div>
    );
  }

  const profile = displayUser(cloud.user);

  return (
    <div className="account-card">
      <div className="account-profile-row">
        <CloudAvatar avatarUrl={profile.avatarUrl} initials={profile.initials} size={40} />
        <div className="account-profile-meta">
          <div className="account-profile-name">{profile.name}</div>
          {profile.email && <div className="account-profile-email">{profile.email}</div>}
        </div>
        <span className={`account-status-pill is-${cloud.sync.status}`}>{statusBadge}</span>
      </div>

      <div className="account-meta-line">
        Last synced: <strong>{formatSyncTimestamp(cloud.sync.lastSyncedAt)}</strong>
      </div>

      {cloud.sync.errorMessage && (
        <div className="account-inline-error">{cloud.sync.errorMessage}</div>
      )}

      <div className="account-btn-row">
        <button
          type="button"
          className="account-btn account-btn-primary"
          disabled={cloud.busy || cloud.sync.hasConflict}
          onClick={() => void cloud.syncNow()}
        >
          {cloud.sync.status === 'syncing' ? 'Syncing...' : 'Sync Now'}
        </button>
        <button
          type="button"
          className="account-btn account-btn-secondary"
          disabled={cloud.busy}
          onClick={() => void cloud.handleSignOut()}
        >
          Sign Out
        </button>
      </div>

      <div className="account-danger-zone">
        {!confirmDelete ? (
          <button
            type="button"
            className="account-link-danger"
            onClick={() => setConfirmDelete(true)}
          >
            Delete Cloud Account &amp; Saved Data
          </button>
        ) : (
          <div className="account-danger-confirm">
            <span>Permanently delete your cloud profile and saved progress?</span>
            <div className="account-btn-row">
              <button
                type="button"
                className="account-btn account-btn-danger"
                disabled={cloud.busy}
                onClick={() => void onConfirmDelete()}
              >
                Yes, Delete Account
              </button>
              <button
                type="button"
                className="account-btn account-btn-secondary"
                disabled={cloud.busy}
                onClick={() => setConfirmDelete(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function AccountModal({ onClose, cloud }: AccountModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const statusBadge = getStatusBadgeText(cloud);

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImportError(null);
    try {
      const text = await file.text();
      const summary = importLocalBackupJson(text);
      emitCloudToast(
        `Restored ${summary.completedTopics} completed topics and ${summary.quizTopics} topic quizzes.`,
        'success',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to import backup.';
      setImportError(msg);
      emitCloudToast(msg, 'error');
    }
  };

  const handleConfirmDelete = async () => {
    const ok = await cloud.deleteAccount();
    if (ok) {
      setConfirmDelete(false);
      onClose();
    }
  };

  return (
    <dialog className="account-modal-backdrop" open aria-labelledby="account-modal-title">
      <button
        type="button"
        className="account-modal-scrim"
        aria-label="Dismiss modal backdrop"
        onClick={onClose}
      />
      <div className="account-modal">
        <div className="account-modal-head">
          <div>
            <h2 id="account-modal-title" className="account-modal-title">
              Account &amp; Progress Backup
            </h2>
            <p className="account-modal-sub">
              Sync topic completion, quiz accuracy, muscle-memory mastery, and drills across devices.
            </p>
          </div>
          <button
            type="button"
            className="account-modal-close"
            onClick={onClose}
            aria-label="Close account modal"
          >
            ✕
          </button>
        </div>

        <div className="account-modal-body">
          {cloud.sync.hasConflict && (
            <div className="account-conflict-card" role="alert">
              <div className="account-conflict-title">Sync Conflict Detected</div>
              <p className="account-conflict-desc">
                Both this device and your cloud backup have newer changes. Pick which version to keep:
              </p>
              <div className="account-btn-row">
                <button
                  type="button"
                  className="account-btn account-btn-primary"
                  disabled={cloud.busy}
                  onClick={() => void cloud.keepLocal()}
                >
                  Keep This Device
                </button>
                <button
                  type="button"
                  className="account-btn account-btn-secondary"
                  disabled={cloud.busy}
                  onClick={cloud.useCloud}
                >
                  Use Cloud Backup
                </button>
              </div>
            </div>
          )}

          <AccountAuthSection
            cloud={cloud}
            statusBadge={statusBadge}
            confirmDelete={confirmDelete}
            setConfirmDelete={setConfirmDelete}
            onConfirmDelete={handleConfirmDelete}
          />

          <div className="account-card">
            <div className="account-profile-row">
              <span className="account-profile-name">Portable JSON Backup</span>
              <span className="account-status-pill is-synced">Offline-Ready</span>
            </div>
            <p className="account-card-desc">
              Download a backup file of your completed topics, quiz accuracy, muscle-memory mastery,
              and code drills, or restore from any device.
            </p>
            {importError && <div className="account-inline-error">{importError}</div>}
            <div className="account-btn-row">
              <button
                type="button"
                className="account-btn account-btn-secondary"
                onClick={downloadLocalBackupFile}
              >
                Export Backup (.json)
              </button>
              <button
                type="button"
                className="account-btn account-btn-secondary"
                onClick={() => fileInputRef.current?.click()}
              >
                Import Backup (.json)
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                className="account-hidden-file"
                aria-label="Import learning backup JSON file"
                onChange={(e) => void handleImportFile(e)}
              />
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}
