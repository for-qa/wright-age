import { useState } from 'react';

interface CloudAvatarProps {
  readonly avatarUrl: string | null;
  readonly initials: string;
  readonly size?: number;
}

export function CloudAvatar({ avatarUrl, initials, size = 26 }: CloudAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (avatarUrl && !imgFailed) {
    return (
      <img
        src={avatarUrl}
        alt=""
        className="cloud-avatar-img"
        style={{ width: size, height: size }}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
      />
    );
  }

  return (
    <span
      className="cloud-avatar-fallback"
      style={{ width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.42)) }}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}
