import type { ReactNode } from 'react';
import { IconAlertTriangle, IconCheck, IconInfo } from '../icons/AppIcons';

type NoteType = 'tip' | 'info' | 'warn';

interface NoteCalloutProps {
  type: NoteType;
  children: ReactNode;
  icon?: string;
}

function renderDefaultIcon(type: NoteType) {
  if (type === 'tip') return <IconCheck size={12} strokeWidth={2.75} />;
  if (type === 'warn') return <IconAlertTriangle size={12} strokeWidth={2.3} />;
  return <IconInfo size={12} strokeWidth={2.5} />;
}

export function NoteCallout({ type, children, icon }: Readonly<NoteCalloutProps>) {
  return (
    <div className={`note note-${type}`}>
      <span className="note-i">{icon ?? renderDefaultIcon(type)}</span>
      <p>{children}</p>
    </div>
  );
}
