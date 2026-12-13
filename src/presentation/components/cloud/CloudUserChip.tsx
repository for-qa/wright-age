import { useEffect, useRef, useState } from 'react';
import { displayUser } from '../../../data/cloud/cloudAuth';
import { emitCloudToast } from '../../../data/cloud/cloudEvents';
import { useCloudSessionContext } from '../../hooks/useCloudSession';
import { CloudAvatar } from './CloudAvatar';

function getSyncLabel(status: ReturnType<typeof useCloudSessionContext>['sync']['status']): string {
  const labels = {
    local: 'Ready',
    syncing: 'Syncing...',
    synced: 'Synced',
    offline: 'Offline queued',
    error: 'Sync error',
    conflict: 'Conflict',
  };
  return labels[status];
}

export function CloudUserChip() {
  const cloud = useCloudSessionContext();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;

    const handleOutsideClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setConfirmDelete(false);
      }
    };

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setConfirmDelete(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    globalThis.window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      globalThis.window.removeEventListener('keydown', handleEscape);
    };
  }, [menuOpen]);

  const profile = displayUser(cloud.user);
  const dotClass = cloud.user
    ? `cloud-sync-dot is-${cloud.sync.status}`
    : 'cloud-sync-dot is-local';

  let buttonLabel = 'Sign in with Google';
  if (cloud.user) {
    buttonLabel = `${profile.name} (${getSyncLabel(cloud.sync.status)})`;
  } else if (cloud.busy) {
    buttonLabel = 'Signing in...';
  }

  const handleProfileClick = () => {
    if (cloud.user) {
      setMenuOpen((prev) => {
        if (prev) setConfirmDelete(false);
        return !prev;
      });
      return;
    }
    if (!cloud.configured) {
      emitCloudToast('Google login requires Supabase environment keys.', 'info');
      return;
    }
    void cloud.signIn();
  };

  return (
    <div ref={wrapRef} className="cloud-chip-wrap">
      <button
        type="button"
        className="tb-theme-btn tb-account-btn"
        onClick={handleProfileClick}
        disabled={cloud.busy || cloud.loading}
        aria-label={buttonLabel}
        title={buttonLabel}
        aria-expanded={cloud.user ? menuOpen : undefined}
      >
        {cloud.user ? (
          <CloudAvatar avatarUrl={profile.avatarUrl} initials={profile.initials} size={22} />
        ) : (
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            width="16"
            height="16"
            stroke="currentColor"
            strokeWidth="2.1"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
            <circle cx="12" cy="7" r="4" />
          </svg>
        )}
        {cloud.user && <span className={dotClass} aria-hidden="true" />}
      </button>

      {cloud.user && menuOpen && (
        <div className="cloud-menu">
          <div className="cloud-menu-head">
            <CloudAvatar avatarUrl={profile.avatarUrl} initials={profile.initials} size={36} />
            <div className="cloud-menu-meta">
              <div className="cloud-menu-name">{profile.name}</div>
              {profile.email && <div className="cloud-menu-email">{profile.email}</div>}
            </div>
            <span className={`account-status-pill is-${cloud.sync.status}`}>
              <span className="account-status-dot" aria-hidden="true" />
              {getSyncLabel(cloud.sync.status)}
            </span>
          </div>

          {cloud.sync.hasConflict && (
            <div className="cloud-menu-conflict">
              <span>Sync conflict detected</span>
              <div className="cloud-menu-actions">
                <button
                  type="button"
                  className="cloud-menu-btn is-primary"
                  disabled={cloud.busy}
                  onClick={() => void cloud.keepLocal()}
                >
                  Keep Local
                </button>
                <button
                  type="button"
                  className="cloud-menu-btn"
                  disabled={cloud.busy}
                  onClick={() => {
                    cloud.useCloud();
                    setMenuOpen(false);
                  }}
                >
                  Use Cloud
                </button>
              </div>
            </div>
          )}

          <div className="cloud-menu-list">
            <button
              type="button"
              className="cloud-menu-item"
              disabled={cloud.busy || cloud.sync.hasConflict}
              onClick={() => void cloud.syncNow()}
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="23 4 23 10 17 10" />
                <polyline points="1 20 1 14 7 14" />
                <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
              </svg>
              <span>{cloud.sync.status === 'syncing' ? 'Syncing now...' : 'Sync now'}</span>
            </button>

            <button
              type="button"
              className="cloud-menu-item"
              disabled={cloud.busy}
              onClick={() => {
                setMenuOpen(false);
                void cloud.handleSignOut();
              }}
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
              <span>Sign out</span>
            </button>
          </div>

          <div className="cloud-menu-footer">
            {!confirmDelete ? (
              <button
                type="button"
                className="cloud-menu-item is-danger-item"
                onClick={() => setConfirmDelete(true)}
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="3 6 5 6 21 6" />
                  <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                  <path d="M10 11v6" />
                  <path d="M14 11v6" />
                </svg>
                <span>Delete cloud account</span>
              </button>
            ) : (
              <div className="cloud-menu-confirm">
                <span className="cloud-menu-confirm-text">Delete cloud backup permanently?</span>
                <div className="cloud-menu-actions">
                  <button
                    type="button"
                    className="cloud-menu-btn is-danger"
                    disabled={cloud.busy}
                    onClick={async () => {
                      const ok = await cloud.deleteAccount();
                      if (ok) {
                        setConfirmDelete(false);
                        setMenuOpen(false);
                      }
                    }}
                  >
                    Delete
                  </button>
                  <button
                    type="button"
                    className="cloud-menu-btn"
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
      )}
    </div>
  );
}
