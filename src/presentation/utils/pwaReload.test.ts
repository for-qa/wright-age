import { describe, expect, it, vi } from 'vitest';
import { forceAppUpdateAndReload } from './pwaReload';

describe('forceAppUpdateAndReload', () => {
  it('updates service workers, clears Cache Storage, and triggers reload', async () => {
    const postMessage = vi.fn();
    const update = vi.fn().mockResolvedValue(undefined);
    const getRegistrations = vi.fn().mockResolvedValue([
      { update, waiting: { postMessage } },
    ]);
    const deleteCache = vi.fn().mockResolvedValue(true);
    const keys = vi.fn().mockResolvedValue(['pw-learning-path-v1', 'legacy-cache']);

    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { getRegistrations },
    });
    Object.defineProperty(window, 'caches', {
      configurable: true,
      value: { keys, delete: deleteCache },
    });

    const reload = vi.fn();
    await forceAppUpdateAndReload(reload);

    expect(getRegistrations).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledTimes(1);
    expect(postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    expect(keys).toHaveBeenCalledTimes(1);
    expect(deleteCache).toHaveBeenCalledWith('pw-learning-path-v1');
    expect(deleteCache).toHaveBeenCalledWith('legacy-cache');
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('still reloads cleanly if serviceWorker update fails', async () => {
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        getRegistrations: vi.fn().mockRejectedValue(new Error('offline')),
      },
    });

    const reload = vi.fn();
    await forceAppUpdateAndReload(reload);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
