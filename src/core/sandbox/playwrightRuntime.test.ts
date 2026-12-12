import { describe, expect, it, vi } from 'vitest';
import {
  PlaywrightSandboxRuntime,
  prepareSandboxScript,
  runSandboxScript,
} from './playwrightRuntime';

function createSandboxContainer(): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = `
    <div data-testid="product-card">
      <span>Wireless Headphones</span>
      <button type="button">Add to Cart</button>
    </div>
    <div data-testid="product-card">
      <span>Mechanical Keyboard</span>
      <button type="button">Add to Cart</button>
    </div>
    <span data-testid="cart-count">0</span>
    <span data-testid="status"></span>
  `;
  // jsdom returns empty getClientRects(); mock it for visibility checks in unit tests
  for (const el of Array.from(root.querySelectorAll('*'))) {
    (el as HTMLElement).getClientRects = () =>
      [{ width: 100, height: 20, top: 0, left: 0, bottom: 20, right: 100 }] as unknown as DOMRectList;
  }
  document.body.appendChild(root);
  return root;
}

describe('PlaywrightSandboxRuntime', () => {
  it('strips imports and outer test() wrapper cleanly', () => {
    const code = `
      import { test, expect } from '@playwright/test';
      test('adds item', { tag: '@smoke' }, async ({ page }) => {
        await page.goto('/');
      });
    `;
    expect(prepareSandboxScript(code)).toBe("await page.goto('/');");
  });

  it('throws a genuine strict mode violation when locator matches two buttons', async () => {
    const root = createSandboxContainer();
    const runtime = new PlaywrightSandboxRuntime({ root });

    const res = await runSandboxScript(
      "await page.getByRole('button', { name: 'Add to Cart' }).click();",
      runtime,
    );
    expect(res.passed).toBe(false);
    expect(res.logs.some((l) => l.message.includes('strict mode violation'))).toBe(true);
    root.remove();
  });

  it('scopes with filter({ hasText }) and retries web-first assertions', async () => {
    const root = createSandboxContainer();
    const btn = root.querySelectorAll('button')[0];
    btn.addEventListener('click', () => {
      setTimeout(() => {
        const countEl = root.querySelector('[data-testid="cart-count"]')!;
        countEl.textContent = '1';
      }, 120);
    });

    const runtime = new PlaywrightSandboxRuntime({ root });
    const res = await runSandboxScript(
      `
        await page.getByTestId('product-card').filter({ hasText: 'Wireless Headphones' })
          .getByRole('button', { name: 'Add to Cart' }).click();
        await expect(page.getByTestId('cart-count')).toHaveText('1');
      `,
      runtime,
    );
    expect(res.passed).toBe(true);
    root.remove();
  });

  it('pierces open Shadow DOM and handles page.route + dialog handlers', async () => {
    const root = createSandboxContainer();
    const host = document.createElement('div');
    const shadow = host.attachShadow({ mode: 'open' });
    const shadowBtn = document.createElement('button');
    shadowBtn.textContent = 'Express Buy';
    shadowBtn.getClientRects = () =>
      [{ width: 100, height: 20, top: 0, left: 0, bottom: 20, right: 100 }] as unknown as DOMRectList;
    shadow.appendChild(shadowBtn);
    root.appendChild(host);

    const runtime = new PlaywrightSandboxRuntime({ root });
    const fetchResult = vi.fn();

    shadowBtn.addEventListener('click', async () => {
      const r = await runtime.dispatchFetch(
        { url: '/api/payments/process', method: 'POST' },
        async () => ({ status: 200, body: '{}' }),
      );
      fetchResult(r.status);
      const accepted = await runtime.dispatchDialog('confirm', 'Confirm order?');
      if (accepted) {
        root.querySelector('[data-testid="status"]')!.textContent = 'Done';
      }
    });

    const res = await runSandboxScript(
      `
        await page.route('**/api/payments/process', (route) => route.fulfill({ status: 400, json: { ok: false } }));
        page.once('dialog', async (d) => { await d.accept(); });
        await page.getByRole('button', { name: 'Express Buy' }).click();
        await expect(page.getByTestId('status')).toHaveText('Done');
      `,
      runtime,
    );

    expect(res.passed).toBe(true);
    expect(fetchResult).toHaveBeenCalledWith(400);
    root.remove();
  });
});
