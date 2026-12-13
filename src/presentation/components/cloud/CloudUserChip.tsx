import { useState } from 'react';
import { displayUser } from '../../../data/cloud/cloudAuth';
import { useCloudSessionContext } from '../../hooks/useCloudSession';
import { CloudAvatar } from './CloudAvatar';
import { AccountModal } from './AccountModal';

function getChipLabel(firstName: string | null, configured: boolean): string {
  if (firstName) return firstName;
  return configured ? 'Sign In' : 'Backup';
}

export function CloudUserChip() {
  const cloud = useCloudSessionContext();
  const [modalOpen, setModalOpen] = useState(false);

  const profile = displayUser(cloud.user);
  const firstName = cloud.user ? profile.name.split(' ')[0] : null;
  const label = getChipLabel(firstName, cloud.configured);

  let ariaLabel = 'Progress Backup & Account';
  if (cloud.user) {
    ariaLabel = `Account (${profile.name}) — ${cloud.sync.status}`;
  } else if (cloud.configured) {
    ariaLabel = 'Sign in & Backup';
  }

  const dotClass = cloud.user
    ? `cloud-sync-dot is-${cloud.sync.status}`
    : 'cloud-sync-dot is-local';

  return (
    <>
      <button
        type="button"
        className="tb-account-btn"
        onClick={() => setModalOpen(true)}
        aria-label={ariaLabel}
        title={ariaLabel}
      >
        {cloud.user ? (
          <CloudAvatar avatarUrl={profile.avatarUrl} initials={profile.initials} size={22} />
        ) : (
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            width="15"
            height="15"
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
        <span className="tb-account-label">{label}</span>
        <span className={dotClass} aria-hidden="true" />
      </button>

      {modalOpen && <AccountModal onClose={() => setModalOpen(false)} cloud={cloud} />}
    </>
  );
}
