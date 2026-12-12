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
});
