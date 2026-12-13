export const CLOUD_TOAST_EVENT = 'pw-cloud-toast';
export const CLOUD_PROGRESS_APPLIED_EVENT = 'pw-cloud-progress-applied';
export const LEARNING_WRITE_EVENT = 'pw-learning-write';

export type CloudToastTone = 'info' | 'success' | 'warning' | 'error';

export interface CloudToastDetail {
  message: string;
  tone: CloudToastTone;
}

export type LearningWriteSource = 'progress' | 'quiz' | 'mastery' | 'drills' | 'theme' | 'shuffle';

let quietDepth = 0;

export function withLearningWriteQuiet<T>(fn: () => T): T {
  quietDepth += 1;
  try {
    return fn();
  } finally {
    quietDepth = Math.max(0, quietDepth - 1);
  }
}

export function notifyLearningWrite(source: LearningWriteSource): void {
  if (quietDepth > 0 || globalThis.window === undefined) {
    return;
  }
  globalThis.window.dispatchEvent(
    new CustomEvent<LearningWriteSource>(LEARNING_WRITE_EVENT, { detail: source }),
  );
}

export function emitCloudToast(message: string, tone: CloudToastTone = 'info'): void {
  if (globalThis.window === undefined) {
    return;
  }
  globalThis.window.dispatchEvent(
    new CustomEvent<CloudToastDetail>(CLOUD_TOAST_EVENT, {
      detail: { message, tone },
    }),
  );
}

export function emitCloudProgressApplied(): void {
  if (globalThis.window === undefined) {
    return;
  }
  globalThis.window.dispatchEvent(new CustomEvent(CLOUD_PROGRESS_APPLIED_EVENT));
}

function readErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'string') return err;
  if (err && typeof err === 'object' && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string') return msg;
  }
  return '';
}

export function friendlyAuthError(err: unknown): string {
  const raw = readErrorMessage(err);
  const lower = raw.toLowerCase();

  if (lower.includes('wright_waitlist_full') || lower.includes('waitlist')) {
    return 'Registration seats are full right now. Your progress stays safely saved on this device.';
  }
  if (lower.includes('wright_write_throttled') || lower.includes('throttl')) {
    return 'Saving too quickly — your latest changes will sync in a moment.';
  }
  if (lower.includes('network') || lower.includes('failed to fetch')) {
    return 'Network unavailable. Your changes are kept locally and will sync when back online.';
  }
  if (lower.includes('popup') || lower.includes('cancel')) {
    return 'Google sign-in was cancelled before completing.';
  }
  if (lower.includes('oauth') || lower.includes('code verifier') || lower.includes('pkce')) {
    return 'Sign-in link expired or opened in another tab. Please try signing in again.';
  }
  return raw || 'Authentication failed. Please try again.';
}
