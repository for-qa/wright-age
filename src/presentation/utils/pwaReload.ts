/** Registers the PWA service worker in production and notifies when an update is waiting. */
export function registerPwaServiceWorker(onUpdateAvailable?: () => void): () => void {
  if (
    !import.meta.env.PROD ||
    typeof window === 'undefined' ||
    !('serviceWorker' in navigator)
  ) {
    return () => {};
  }

  let active = true;
  const swUrl = `${import.meta.env.BASE_URL}sw.js`;

  navigator.serviceWorker
    .register(swUrl)
    .then((registration) => {
      if (!active) return;
      if (registration.waiting) {
        onUpdateAvailable?.();
      }
      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            onUpdateAvailable?.();
          }
        });
      });
    })
    .catch(() => {
      /* Service worker registration is best-effort */
    });

  return () => {
    active = false;
  };
}

/**
 * Checks for service-worker updates, clears Cache Storage (preserving localStorage
 * user progress/mastery), and performs a clean reload like refreshing a PWA app.
 */
export async function forceAppUpdateAndReload(
  onReload: () => void = () => window.location.reload(),
): Promise<void> {
  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        registrations.map(async (reg) => {
          try {
            await reg.update();
            if (reg.waiting) {
              reg.waiting.postMessage({ type: 'SKIP_WAITING' });
            }
          } catch {
            /* ignore offline update failure */
          }
        }),
      );
    }

    if (typeof window !== 'undefined' && 'caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((key) => window.caches.delete(key)));
    }
  } catch {
    /* Best-effort cache/SW cleanup — always proceed to reload */
  } finally {
    onReload();
  }
}
