import { describe, expect, it } from 'vitest';
import { explainCodeLines, getTokenGuide } from './codeExplainer';

describe('codeExplainer', () => {
  it('explains locator definition vs awaited actions, chains, options, and assertions in plain English', () => {
    const sample = [
      "import { test, expect } from '@playwright/test';",
      "test('checkout', async ({ page }) => {",
      "  const buyBtn = page.getByRole('button', { name: 'Buy' });",
      "  await page.locator('.card')",
      "    .filter({ hasText: 'Headphones' })",
      '    .click();',
      '  await expect(buyBtn).toBeVisible();',
      '});',
    ].join('\n');

    const lines = explainCodeLines(sample);
    expect(lines).toHaveLength(7);
    expect(lines[0].summary).toContain('Brings reusable helpers');
    expect(lines[1].rule).toContain('Wrap ready-made test helpers in curly braces');
    expect(lines[2].summary).toContain('reusable element finder');
    expect(lines[3].summary).toContain('command');
    expect(lines[4].summary).toContain('Chained step');
    expect(lines[5].summary).toContain('clicks it');
    expect(lines[6].summary).toContain('shows up visibly');
  });

  it('returns plain-English syntax guides across Playwright methods, TS types, operators, and regexes', () => {
    expect(getTokenGuide('async')?.writingRule).toContain('await');
    expect(getTokenGuide('=>')?.category).toContain('Arrow Function');
    expect(getTokenGuide('===')?.category).toContain('Strict Equality');
    expect(getTokenGuide('getByRole')?.writingRule).toContain('colon');
    expect(getTokenGuide('toBeVisible')?.category).toContain('Web-First Matcher');
    expect(getTokenGuide('readonly')?.meaning).toContain('Locks a class property');
    expect(getTokenGuide('/checkout/i')?.category).toBe('Regex Pattern');
    expect(getTokenGuide('`/orders/${id}`')?.category).toBe('Template String');
    expect(getTokenGuide('name')?.category).toBe('Playwright Option Key');
    expect(getTokenGuide('process')?.category).toBe('Node.js Tool');
    expect(getTokenGuide('?.')?.category).toBe('Optional Chaining');
    expect(getTokenGuide('??')?.category).toBe('Nullish Coalescing');
    expect(getTokenGuide('toHaveProperty')?.writingRule).toContain('price');
    expect(getTokenGuide('frameLocator')?.meaning).toContain('<iframe>');
    expect(getTokenGuide('waitForTimeout')?.category).toContain('Anti-Pattern');
    expect(getTokenGuide('routeFromHAR')?.meaning).toContain('HAR file');
    expect(getTokenGuide('toMatchAriaSnapshot')?.category).toBe('Accessibility Snapshot');
    expect(getTokenGuide('toPass')?.category).toBe('Retry Block Assertion');
    expect(getTokenGuide('emailBox', "const emailBox = page.getByLabel('Email');", 6)?.category).toBe('Variable Name You Chose');
    expect(getTokenGuide("'Email'", "await page.getByLabel('Email');", 22)?.category).toBe('Text Value (String)');
    expect(getTokenGuide("'/login'", "await page.goto('/login');", 16)?.category).toBe('URL / Route String');
    expect(
      getTokenGuide('\'[data-testid="search-input"]\'', "By.css('[data-testid=\"search-input\"]')", 7)?.category,
    ).toBe('CSS Selector String');
    expect(getTokenGuide('200', 'expect(res.status()).toBe(200);', 26)?.category).toBe('HTTP Status Code');
    expect(getTokenGuide('')).toBeNull();
    expect(getTokenGuide(';')).toBeNull();
  });

  it('explains CLI flags, API matchers, reassignments, and setup blocks line by line', () => {
    const cli = explainCodeLines('npx playwright test --grep @smoke');
    expect(cli[0].summary).toContain('@smoke');

    const block = explainCodeLines([
      "test.describe.configure({ mode: 'parallel' });",
      "setup('authenticate', async ({ request }) => {",
      '  expect(response.ok()).toBeTruthy();',
      "  await page.getByLabel('Avatar').setInputFiles('a.png');",
      "  otpCode = match?.[1] ?? '';",
      '});',
    ].join('\n'));
    expect(block[0].summary).toContain('parallel');
    expect(block[1].summary).toContain('pre-test setup');
    expect(block[2].summary).toContain('2xx success');
    expect(block[3].summary).toContain('Uploads files');
    expect(block[4].summary).toContain('existing let variable');
  });

  it('explains config options, test modifiers, utility types, and destructured aliases', () => {
    expect(getTokenGuide('only')?.category).toBe('Playwright Modifier · Local Debug Only');
    expect(getTokenGuide('Record')?.category).toBe('TypeScript Key-Value Helper');
    expect(getTokenGuide('APIResponse')?.meaning).toContain('server reply');
    const destructuredSample = 'const { data: orderData } = body;';
    expect(getTokenGuide('orderData', destructuredSample, destructuredSample.indexOf('orderData'))?.category).toBe(
      'Destructured Alias Name',
    );

    const config = explainCodeLines([
      "test.use({ storageState: 'auth.json' });",
      "test.only('focused checkout check', async () => {",
      "  baseURL: 'https://example.com',",
      "  trace: 'on-first-retry',",
      '  retries: 2,',
      '});',
    ].join('\n'));
    expect(config[0].summary).toContain('Changes browser settings');
    expect(config[1].summary).toContain('Runs ONLY this single test');
    expect(config[2].summary).toContain('main website address');
    expect(config[3].summary).toContain('Trace recording');
    expect(config[4].summary).toContain('automatic extra tries');
  });
});
