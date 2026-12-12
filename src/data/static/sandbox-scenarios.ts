import type { SandboxScenario } from '../../core/sandbox/sandboxTypes';

export const sandboxScenarios: readonly SandboxScenario[] = [
  {
    id: 'sb-strict-filter',
    title: '1. Strict Mode & .filter() Scoping',
    category: 'Locators',
    description:
      'There are TWO "Add to Cart" buttons in the store. Run the starter code first to see Playwright throw a real strict mode violation—then fix it by filtering to the "Wireless Headphones" card.',
    starterCode: `// Try running this as-is to trigger a Strict Mode Violation!
await page.getByRole('button', { name: 'Add to Cart' }).click();
await expect(page.getByTestId('cart-count')).toHaveText('1');`,
    solutionCode: `const card = page.getByTestId('product-card').filter({ hasText: 'Wireless Headphones' });
await card.getByRole('button', { name: 'Add to Cart' }).click();
await expect(page.getByTestId('cart-count')).toHaveText('1');`,
    hint: "Scope with page.getByTestId('product-card').filter({ hasText: 'Wireless Headphones' }) before .getByRole('button', { name: 'Add to Cart' }).",
    topicFile: 'pw-browser-contexts.html',
  },
  {
    id: 'sb-race-webfirst',
    title: '2. Race Condition vs Web-First Expect',
    category: 'Auto-Wait',
    description:
      'Adding to cart takes ~280ms via an async API call. Run the buggy starter code to watch a non-retrying textContent() assertion fail with "0"—then switch to web-first toHaveText("1").',
    starterCode: `await page.getByTestId('product-card').filter({ hasText: 'Mechanical Keyboard' })
  .getByRole('button', { name: 'Add to Cart' }).click();

// BUG: reads once immediately before the 280ms cart API finishes!
const count = await page.getByTestId('cart-count').textContent();
expect(count).toBe('1');`,
    solutionCode: `await page.getByTestId('product-card').filter({ hasText: 'Mechanical Keyboard' })
  .getByRole('button', { name: 'Add to Cart' }).click();

// Web-first assertion polls until the DOM updates to '1'
await expect(page.getByTestId('cart-count')).toHaveText('1');`,
    hint: "Replace textContent() + toBe('1') with await expect(page.getByTestId('cart-count')).toHaveText('1').",
    topicFile: 'pw-auto-wait.html',
  },
  {
    id: 'sb-network-mock',
    title: '3. Mock Declined Payment (page.route)',
    category: 'Network',
    description:
      'Intercept **/api/payments/process BEFORE clicking "Pay Now" to return HTTP 400 with `{ message: "Your card was declined." }`, then assert the alert message.',
    starterCode: `// Register route BEFORE triggering Pay Now
await page.route('**/api/payments/process', async (route) => {
  // TODO: fulfill with status 400 and JSON error message
});

await page.getByRole('button', { name: 'Pay Now' }).click();
await expect(page.getByRole('alert')).toContainText('card was declined');`,
    solutionCode: `await page.route('**/api/payments/process', async (route) => {
  await route.fulfill({
    status: 400,
    json: { success: false, message: 'Your card was declined.' },
  });
});

await page.getByRole('button', { name: 'Pay Now' }).click();
await expect(page.getByRole('alert')).toContainText('card was declined');`,
    hint: "Inside page.route, call await route.fulfill({ status: 400, json: { message: 'Your card was declined.' } }).",
    topicFile: 'pw-network-mocking.html',
  },
  {
    id: 'sb-iframe',
    title: '4. Payment iframe (frameLocator)',
    category: 'DOM Edge Cases',
    description:
      'The card number input lives inside <iframe title="Stripe">. Fill "4242424242424242" inside the iframe using frameLocator(), then click "Pay Now" on the main page.',
    starterCode: `// Target the embedded Stripe iframe without switchTo()
const cardFrame = page.frameLocator('iframe[title="Stripe"]');
// TODO: fill placeholder 'Card number' with '4242424242424242'

await page.getByRole('button', { name: 'Pay Now' }).click();
await expect(page.getByText('Order Confirmed')).toBeVisible();`,
    solutionCode: `const cardFrame = page.frameLocator('iframe[title="Stripe"]');
await cardFrame.getByPlaceholder('Card number').fill('4242424242424242');

await page.getByRole('button', { name: 'Pay Now' }).click();
await expect(page.getByText('Order Confirmed')).toBeVisible();`,
    hint: "Use await cardFrame.getByPlaceholder('Card number').fill('4242424242424242').",
    topicFile: 'pw-dom-edge-cases.html',
  },
  {
    id: 'sb-shadow-dom',
    title: '5. Open Shadow DOM Piercing',
    category: 'DOM Edge Cases',
    description:
      'The "Express Buy" button lives inside an open Shadow DOM web component (<quick-buy-widget>). Click it directly with getByRole—Playwright pierces open Shadow DOM automatically!',
    starterCode: `// No .shadowRoot traversal needed in Playwright!
await page.getByRole('button', { name: 'Express Buy' }).click();
await expect(page.getByTestId('cart-count')).toHaveText('1');`,
    solutionCode: `await page.getByRole('button', { name: 'Express Buy' }).click();
await expect(page.getByTestId('cart-count')).toHaveText('1');`,
    hint: "Run it directly! Playwright's semantic locators pierce open Shadow DOM automatically.",
    topicFile: 'pw-dom-edge-cases.html',
  },
  {
    id: 'sb-dialog',
    title: '6. Native confirm() Dialog Handling',
    category: 'DOM Edge Cases',
    description:
      'Clicking "Clear Cart" opens a confirm() dialog. Without a listener, Playwright auto-dismisses it and the cart stays at 1. Arm page.once("dialog") BEFORE clicking!',
    starterCode: `await page.getByRole('button', { name: 'Express Buy' }).click();
await expect(page.getByTestId('cart-count')).toHaveText('1');

// TODO: register page.once('dialog', ...) to accept BEFORE clicking Clear Cart
await page.getByRole('button', { name: 'Clear Cart' }).click();
await expect(page.getByTestId('cart-count')).toHaveText('0');`,
    solutionCode: `await page.getByRole('button', { name: 'Express Buy' }).click();
await expect(page.getByTestId('cart-count')).toHaveText('1');

page.once('dialog', async (dialog) => {
  await dialog.accept();
});
await page.getByRole('button', { name: 'Clear Cart' }).click();
await expect(page.getByTestId('cart-count')).toHaveText('0');`,
    hint: "Call page.once('dialog', async (d) => { await d.accept(); }) BEFORE clicking Clear Cart.",
    topicFile: 'pw-dom-edge-cases.html',
  },
  {
    id: 'sb-promo-response',
    title: '7. Promo Code + waitForResponse()',
    category: 'Network & Waits',
    description:
      'Fill promo code "SAVE20", click "Apply" while awaiting the `/api/promo` response via Promise.all, and assert `-$25.99` appears.',
    starterCode: `await page.getByPlaceholder('Promo code').fill('SAVE20');

await Promise.all([
  page.waitForResponse((r) => r.url().includes('/api/promo') && r.status() === 200),
  page.getByRole('button', { name: 'Apply' }).click(),
]);

await expect(page.getByTestId('discount-amount')).toHaveText('-$25.99');`,
    solutionCode: `await page.getByPlaceholder('Promo code').fill('SAVE20');

await Promise.all([
  page.waitForResponse((r) => r.url().includes('/api/promo') && r.status() === 200),
  page.getByRole('button', { name: 'Apply' }).click(),
]);

await expect(page.getByTestId('discount-amount')).toHaveText('-$25.99');`,
    hint: 'Use Promise.all around page.waitForResponse and the Apply button click, then assert toHaveText("-$25.99").',
    topicFile: 'pw-auto-wait.html',
  },
  {
    id: 'sb-clock',
    title: '8. Virtual Timer with page.clock',
    category: 'Modern APIs',
    description:
      'Checkout shows a 15:00 reservation countdown. Install page.clock and fast-forward "15:00" instantly to verify "Reservation expired" appears without waiting.',
    starterCode: `await page.clock.install();
await expect(page.getByTestId('countdown')).toHaveText('15:00');

// TODO: fastForward '15:00' and assert 'Reservation expired' is visible`,
    solutionCode: `await page.clock.install();
await expect(page.getByTestId('countdown')).toHaveText('15:00');

await page.clock.fastForward('15:00');
await expect(page.getByText('Reservation expired')).toBeVisible();`,
    hint: "Call await page.clock.fastForward('15:00') then await expect(page.getByText('Reservation expired')).toBeVisible().",
    topicFile: 'pw-modern-features.html',
  },
];
