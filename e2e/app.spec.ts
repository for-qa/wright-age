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

    await page.getByRole('button', { name: 'Model Solution' }).click();
    await expect(page.locator('.quiz-example .code-frame .tok-explainable[data-token="getByRole"]')).toBeVisible();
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
    await expect(page.getByText(/Topics:\s*1 \/ 21/i)).toBeVisible();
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
    await expect(page.getByText(/Phase 0/i)).toBeVisible();
    await expect(page.getByText(/Phase 4/i)).toBeVisible();
    await expect(page.getByRole('link', { name: /#0 JS & TS Coding Rules/i }).first()).toBeVisible();

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/#/pages/pw-dom-edge-cases.html');
    await expect(page.locator('#topbar .tb-topic-name')).toContainText('#12 iframes, Shadow DOM, Files & Dialogs', { timeout: 20_000 });
    const brandRight = await page.locator('#topbar .tb-brand').evaluate((el) => el.getBoundingClientRect().right);
    const navRight = await page.locator('.wrap > nav').evaluate((el) => el.getBoundingClientRect().right);
    expect(Math.abs(brandRight - navRight)).toBeLessThanOrEqual(1);

    const sandboxLink = page.getByRole('link', { name: /4\. Payment iframe/i });
    await expect(sandboxLink).toBeVisible();
    await sandboxLink.click();
    await expect(page.getByRole('heading', { level: 2, name: /4\. Payment iframe/i })).toBeVisible();

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/#/');
    const desktopBoxes = await page.locator('.home-action-buttons .home-roadmap-btn').evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        return { top: Math.round(r.top), height: Math.round(r.height), overflowX: el.scrollWidth > el.clientWidth + 1 };
      }),
    );
    expect(desktopBoxes).toHaveLength(4);
    expect(new Set(desktopBoxes.map((b) => b.top)).size).toBe(1);
    expect(desktopBoxes.every((b) => !b.overflowX)).toBe(true);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/#/');
    const mobileBoxes = await page.locator('.home-action-buttons .home-roadmap-btn').evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        return { top: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height), overflowX: el.scrollWidth > el.clientWidth + 1 };
      }),
    );
    expect(mobileBoxes).toHaveLength(4);
    expect(new Set(mobileBoxes.map((b) => b.top)).size).toBe(2);
    expect(new Set(mobileBoxes.map((b) => b.height)).size).toBe(1);
    expect(mobileBoxes.every((b) => !b.overflowX)).toBe(true);

    for (const url of ['/#/', '/#/pages/pw-js-ts-essentials.html', '/#/pages/pw-dom-edge-cases.html', '/#/sandbox', '/#/interview']) {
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

  test('tiered topic quiz keeps full count, paginates cleanly, and never leaks last-page questions onto Page 1 on reshuffle', async ({ page }) => {
    await page.goto('/#/pages/pw-why-playwright.html');
    await expect(page.getByRole('heading', { name: /Quick Quiz \(36 questions\)/i })).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('#self-test .quiz-card')).toHaveCount(12);

    const readVisibleQuestions = () =>
      page.locator('#self-test .quiz-q-text').allInnerTexts();

    const page1Before = await readVisibleQuestions();

    await page.getByRole('tab', { name: /Page 3: Same-Pattern/i }).click();
    await expect(page.locator('#self-test .quiz-card')).toHaveCount(12);
    const page3Questions = await readVisibleQuestions();

    await page.getByRole('tab', { name: /Page 1: Most Important/i }).click();
    await page.getByRole('button', { name: /Shuffle quiz/i }).click();
    const page1AfterReshuffle = await readVisibleQuestions();

    expect(new Set(page1AfterReshuffle)).toEqual(new Set(page1Before));
    for (const qText of page3Questions) {
      expect(page1AfterReshuffle).not.toContain(qText);
    }
  });

  test('tracks quiz accuracy percentage on topic and home index, highlights touched topics, and resets on clear answers', async ({ page }) => {
    await page.goto('/#/pages/pw-why-playwright.html');
    await expect(page.getByRole('heading', { name: /Quick Quiz/i })).toBeVisible({ timeout: 20_000 });

    await page.locator('#self-test .quiz-opt').first().click();
    await expect(page.locator('.pg-quiz-pill')).toContainText(/Quiz:\s*\d+\/1 correct/i);
    await expect(page.locator('#topbar .tb-prog-text')).toContainText(/Quiz \d+%/i);

    await page.goto('/#/');
    await page.setViewportSize({ width: 390, height: 844 });
    const accuracyBox = page.getByTestId('home-quiz-accuracy-box');
    await expect(accuracyBox).toContainText(/Quiz Accuracy:\s*\d+%\s*\(\d+\/1/i);

    const topicCard = page.locator('.topic-card.is-touched', { hasText: /Why Playwright/i }).first();
    await expect(topicCard).toBeVisible();
    await expect(topicCard).toContainText('In Progress');
    await expect(topicCard).toContainText(/Quiz:\s*\d+% correct \(\d+\/1\)/i);

    const badgeBottom = await topicCard.locator('.tc-touched-badge').evaluate((el) => el.getBoundingClientRect().bottom);
    const titleTop = await topicCard.locator('.tc-title').evaluate((el) => el.getBoundingClientRect().top);
    expect(badgeBottom).toBeLessThanOrEqual(titleTop);

    await page.getByRole('button', { name: /Started \(1\)/i }).click();
    await expect(page.locator('.topic-card')).toHaveCount(1);

    await page.goto('/#/pages/pw-why-playwright.html');
    await page.getByRole('button', { name: /Clear saved quiz answers/i }).click();

    await page.goto('/#/');
    await expect(accuracyBox).toContainText(/Quiz Accuracy:\s*0%\s*\(0\/0/i);
    await expect(topicCard).toContainText(/Visited · Quiz 0\//i);
  });

  test('shows compact profile sign-in button in topbar, aligns mastery tracks, and fits 390px mobile', async ({ page }) => {
    await page.goto('/#/');

    const accountBtn = page.getByRole('button', { name: 'Sign in with Google' });
    await expect(accountBtn).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    const trackTops = await page.locator('.home-mastery-strip .home-progress-track').evaluateAll((els) =>
      els.map((el) => Math.round(el.getBoundingClientRect().top)),
    );
    expect(trackTops).toHaveLength(3);
    expect(Math.max(...trackTops) - Math.min(...trackTops)).toBeLessThanOrEqual(2);

    await page.setViewportSize({ width: 390, height: 844 });
    const overflowPx = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflowPx).toBeLessThanOrEqual(1);

    let oauthAuthorizeUrl = '';
    await page.route('**/rest/v1/rpc/registration_seat_info', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ used: 1, cap: 50, open: true }),
      }),
    );
    await page.route('**/auth/v1/authorize*', (route) => {
      oauthAuthorizeUrl = route.request().url();
      return route.fulfill({ status: 200, contentType: 'text/plain', body: 'ok' });
    });

    await accountBtn.click();

    await expect
      .poll(async () => {
        if (oauthAuthorizeUrl) return 'oauth';
        if ((await page.locator('.cloud-toast').count()) > 0) {
          const toastText = await page.locator('.cloud-toast').textContent({ timeout: 250 });
          return toastText?.includes('Supabase environment keys') ? 'toast' : '';
        }
        return '';
      })
      .toMatch(/^(oauth|toast)$/);

    if (oauthAuthorizeUrl) {
      expect(oauthAuthorizeUrl).toContain('provider=google');
      expect(oauthAuthorizeUrl).toContain('code_challenge=');
    }
  });

  test('Phase 0 JS/TS Coding Rules topic has clickable syntax rules, Explain panel, and Sandbox error coach', async ({ page }) => {
    await page.goto('/#/pages/pw-js-ts-essentials.html');
    await expect(page.getByRole('heading', { name: /JS & TS Coding Rules/i })).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('.note-tip .note-i svg').first()).toBeVisible();
    await expect(page.locator('.sec-label .sec-label-icon svg').first()).toBeVisible();
    await expect(page.locator('.inline-status-icon.is-pass svg').first()).toBeVisible();
    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(desktopOverflow).toBeLessThanOrEqual(0);

    const firstFrame = page.locator('.code-frame').first();
    const asyncTok = firstFrame.locator('.tok-explainable[data-token="async"]').first();
    await asyncTok.click();
    const popover = page.locator('#code-token-inspector');
    await expect(popover).toBeVisible();
    await expect(popover).toContainText(/Writing rule:/i);

    const insideViewport = await popover.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= window.innerHeight && r.right <= window.innerWidth;
    });
    expect(insideViewport).toBe(true);

    // Click subsequent tokens directly without needing to close first
    await firstFrame.locator('.tok-explainable[data-token="getByRole"]').first().click();
    await expect(popover).toContainText(/accessibility role/i);

    await firstFrame.locator('.tok-explainable[data-token="/dashboard/"]').first().click();
    await expect(popover).toContainText(/Regex Pattern/i);

    await firstFrame.locator('.tok-explainable[data-token="emailBox"]').first().click();
    await expect(popover).toContainText(/Variable Name You Chose/i);

    await firstFrame.locator('.tok-explainable[data-token="\'Email\'"]').first().click();
    await expect(popover).toContainText(/Text Value \(String\)/i);

    const progressBefore = (await popover.locator('.code-token-progress').innerText()).trim();
    await popover.getByRole('button', { name: 'Next code token' }).click();
    await expect(popover.locator('.code-token-progress')).not.toHaveText(progressBefore);
    await popover.getByRole('button', { name: 'Previous code token' }).click();
    await expect(popover.locator('.code-token-progress')).toHaveText(progressBefore);

    await popover.getByRole('button', { name: 'Close token guide' }).click();
    await expect(popover).toBeHidden();

    await firstFrame.getByRole('button', { name: /Explain code line by line/i }).click();
    await expect(firstFrame.locator('.code-explain-panel')).toBeVisible();
    await expect(firstFrame.locator('.code-explain-panel')).toContainText(/Plain-English Breakdown/i);

    const firstExplainItem = firstFrame.locator('.code-explain-item').first();
    const targetLine = await firstExplainItem.getAttribute('data-line');
    await firstExplainItem.click();
    await expect(firstExplainItem).toHaveClass(/is-active/);
    await expect(firstFrame.locator(`.code-line[data-line="${targetLine}"]`)).toHaveClass(/is-highlighted/);

    await page.goto('/#/pages/pw-why-playwright.html');
    await expect(page.getByRole('heading', { level: 1, name: /Why Playwright in 2026/i })).toBeVisible({ timeout: 20_000 });
    const cssSelectorTok = page.locator('.tok-explainable', { hasText: '[data-testid="search-input"]' }).first();
    await cssSelectorTok.click();
    await expect(page.locator('#code-token-inspector')).toBeVisible();
    await expect(page.locator('#code-token-inspector')).toContainText(/CSS Selector String/i);
    await page.locator('#code-token-inspector').getByRole('button', { name: 'Close token guide' }).click();

    await page.goto('/#/sandbox');
    await page.getByRole('button', { name: /Writing Rules/i }).click();
    await expect(page.getByText(/Quick Writing Rules:/i)).toBeVisible();

    await page.locator('#sandbox-code-editor').fill("await page.getByRole('button', { name = 'Save' }).click();");
    await page.getByRole('button', { name: /Run Test/i }).click();
    await expect(page.locator('.sandbox-logs-panel')).toContainText(/use a colon \(:\) instead of equals \(=\)/i);
  });
});
