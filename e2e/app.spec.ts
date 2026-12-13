import { test, expect } from '@playwright/test';

test.describe('Playwright Learning Path', () => {
  test('home page loads topic grid', async ({ page }) => {
    await page.goto('/#/');
    await expect(page.getByRole('heading', { name: /Playwright Learning Path/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /Why Playwright/i }).first()).toBeVisible();
  });

  test('topic page loads migrated content and quiz', async ({ page }) => {
    await page.goto('/#/pages/pw-why-playwright.html');
    await expect(page.getByRole('heading', { level: 1, name: /Why Playwright/i })).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('#self-test')).toBeVisible();
    const quizOption = page.locator('.quiz-opt').first();
    await expect(quizOption).toBeVisible();
    await quizOption.click();
    await expect(page.locator('.quiz-fb')).toBeVisible();
  });

  test('skip link targets main content', async ({ page }) => {
    await page.goto('/#/');
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: /skip to main content/i });
    await expect(skip).toBeFocused();
    await skip.click();
    await expect(page.locator('#main-content')).toBeVisible();
  });

  test('home page filters senior topics and launches mock interview simulator', async ({ page }) => {
    await page.goto('/#/');
    await page.getByRole('button', { name: /Senior & Interview/i }).click();
    await expect(page.getByRole('link', { name: /Custom Fixtures/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /Why Playwright in 2026/i })).toBeHidden();

    await page.getByRole('link', { name: /Mock Interview Simulator/i }).click();
    await expect(page.getByRole('heading', { name: /Playwright Mock Interview/i })).toBeVisible();

    await page.getByRole('radio', { name: /Senior & Lead SDET/i }).click();
    const firstOpt = page.locator('.quiz-opt').first();
    await expect(firstOpt).toBeVisible();
    await firstOpt.click();
    await expect(page.getByRole('heading', { name: /Readiness Breakdown by Topic/i })).toBeVisible();
  });

  test('interview lab topic loads expandable Q&A cards and quiz', async ({ page }) => {
    await page.goto('/#/pages/pw-interview-bank.html');
    await expect(page.getByRole('heading', { level: 1, name: /Ultimate Playwright/i })).toBeVisible({ timeout: 20_000 });
    const firstSummary = page.locator('.interview-qa summary').first();
    await expect(firstSummary).toBeVisible();
    await firstSummary.click();
    await expect(page.locator('.interview-qa[open]').first()).toBeVisible();
  });

  test('muscle-memory drill gym supports blind recall and code drills', async ({ page }) => {
    await page.goto('/#/');
    await page.getByRole('link', { name: /Muscle-Memory Drill Gym/i }).click();
    await expect(page.getByRole('heading', { name: /Muscle-Memory Drill Gym/i })).toBeVisible();

    await page.getByRole('button', { name: /Reveal Options & Lock Answer/i }).click();
    const firstOpt = page.locator('.quiz-opt').first();
    await expect(firstOpt).toBeVisible();
    await firstOpt.click();
    await expect(page.getByRole('button', { name: /Next Card/i })).toBeVisible();

    await page.getByRole('tab', { name: /Type-the-Code Lab/i }).click();
    await page.locator('#code-drill-editor').fill("await page.getByRole('button', { name: 'Add to Cart' }).click();");
    await page.getByRole('button', { name: 'Check Code' }).click();
    await expect(page.getByText(/Nailed it!/i)).toBeVisible();
  });

  test('phase 8 live coding topic loads cleanly', async ({ page }) => {
    await page.goto('/#/pages/pw-ts-live-coding.html');
    await expect(page.getByRole('heading', { level: 1, name: /TypeScript Async/i })).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('#self-test')).toBeVisible();
  });

  test('update and reload app button refreshes cleanly while keeping progress', async ({ page }) => {
    await page.goto('/#/');
    await page.evaluate(() => localStorage.setItem('pw-learning-progress', JSON.stringify({ 'pw-why-playwright.html': Date.now() })));

    const reloadBtn = page.getByRole('button', { name: /Update & reload app/i });
    await expect(reloadBtn).toBeVisible();
    await Promise.all([
      page.waitForEvent('load'),
      reloadBtn.click(),
    ]);

    await expect(page.getByRole('heading', { name: /Playwright Learning Path/i })).toBeVisible();
    await expect(page.getByText(/Topics:\s*1 \/ 20/i)).toBeVisible();
  });

  test('live playwright sandbox demonstrates strict mode violation and passes after loading solution', async ({ page }) => {
    await page.goto('/#/');
    await page.getByRole('link', { name: /Live Playwright Sandbox/i }).click();
    await expect(page.getByRole('heading', { name: /Live Playwright Sandbox/i })).toBeVisible();

    // Starter code on Scenario 1 intentionally triggers a strict mode violation
    await page.getByRole('button', { name: /Run Test/i }).click();
    await expect(page.locator('.sandbox-logs-panel').getByText(/strict mode violation/i)).toBeVisible();

    // Load solution and verify real DOM cart count updates to 1 and passes
    await page.getByRole('button', { name: /Load Solution/i }).click();
    await page.getByRole('button', { name: /Run Test/i }).click();
    await expect(page.locator('.sandbox-run-banner').getByText('PASSED')).toBeVisible();
    await expect(page.locator('.sandbox-cart-pill [data-testid="cart-count"]')).toHaveText('1');

    // Switch to Scenario 4 (iframe frameLocator) and verify it passes against real embedded iframe
    await page.getByRole('tab', { name: /4\. Payment iframe/i }).click();
    await page.getByRole('button', { name: /Load Solution/i }).click();
    await page.getByRole('button', { name: /Run Test/i }).click();
    await expect(page.locator('.sandbox-run-banner').getByText('PASSED')).toBeVisible();
    await expect(page.locator('.sandbox-store').getByText('Order Confirmed')).toBeVisible();
  });

  test('phase groupings, topic topbar title, topic-to-sandbox deep link, and mobile layout alignment hold', async ({ page }) => {
    await page.goto('/#/');
    await expect(page.getByText(/Phase 1/i)).toBeVisible();
    await expect(page.getByText(/Phase 4/i)).toBeVisible();
    await expect(page.getByRole('link', { name: /#1 Why Playwright in 2026/i }).first()).toBeVisible();

    await page.goto('/#/pages/pw-dom-edge-cases.html');
    await expect(page.locator('#topbar .tb-topic-name')).toContainText('#12 iframes, Shadow DOM, Files & Dialogs', { timeout: 20_000 });

    const sandboxLink = page.getByRole('link', { name: /4\. Payment iframe/i });
    await expect(sandboxLink).toBeVisible();
    await sandboxLink.click();
    await expect(page.getByRole('heading', { level: 2, name: /4\. Payment iframe/i })).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    for (const url of ['/#/', '/#/pages/pw-dom-edge-cases.html', '/#/sandbox', '/#/interview']) {
      await page.goto(url);
      await expect(page.locator('#main-content')).toBeVisible({ timeout: 20_000 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    }
  });

  test('mock interview oral STAR & whiteboard rubric trainer grades signals', async ({ page }) => {
    await page.goto('/#/interview');
    await page.getByRole('tab', { name: /STAR & Whiteboard Oral Prep/i }).click();
    await expect(page.getByText(/300 e-commerce tests/i)).toBeVisible();

    const boxes = page.locator('.oral-signal-item input[type="checkbox"]');
    for (let i = 0; i < 4; i++) {
      await boxes.nth(i).check();
    }
    await expect(page.getByText(/Strong Lead\/Senior Signal/i)).toBeVisible();
    await page.getByRole('button', { name: /Reveal Senior Model Answer/i }).click();
    await expect(page.getByText(/Model Lead SDET Spoken Structure/i)).toBeVisible();
  });
});
