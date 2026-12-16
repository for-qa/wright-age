export interface LineExplanation {
  readonly lineNumber: number;
  readonly code: string;
  readonly summary: string;
  readonly rule?: string;
}

export interface TokenGuide {
  readonly token: string;
  readonly category: string;
  readonly meaning: string;
  readonly writingRule: string;
  readonly mistake?: string;
}

interface LineRule {
  readonly match: (trimmed: string) => boolean;
  readonly explain: (trimmed: string) => { summary: string; rule?: string };
}

const TOKEN_GUIDES: Record<string, TokenGuide> = {
  // ── Keywords & Control Flow ──
  async: {
    token: 'async',
    category: 'Keyword · Waiting Flow',
    meaning: 'Does two things on a function: 1) lets await work inside it, and 2) makes the function return a Promise so other code can await it too.',
    writingRule: 'Put async right before ({ page }) => or function name whenever await is used inside.',
    mistake: 'Using await without async causes a syntax error (except top-level await in ES modules).',
  },
  await: {
    token: 'await',
    category: 'Keyword · Async Flow',
    meaning: 'Pauses your function until a Playwright Promise finishes (needed because Playwright commands run in a separate browser process and return a Promise right away).',
    writingRule: 'Use await on actions (goto, click, fill) and web checks (expect). Never await locator creation.',
    mistake: 'Without await, every line fires at once so click() runs before goto() finishes loading — causing failures or flakes.',
  },
  const: {
    token: 'const',
    category: 'Keyword · Variable',
    meaning: 'Creates a named container whose label cannot be reassigned later.',
    writingRule: 'Default to const for locators, responses, and test data: const btn = ...',
    mistake: 'Reassigning a const variable with = throws a TypeError.',
  },
  let: {
    token: 'let',
    category: 'Keyword · Variable',
    meaning: 'Creates a named variable whose value can be reassigned later.',
    writingRule: 'Use let only when a value changes (like let retries = 0; retries += 1;).',
  },
  var: {
    token: 'var',
    category: 'Legacy Keyword · Avoid',
    meaning: 'Old JavaScript variable keyword with leaky function-wide scope.',
    writingRule: 'Avoid var in modern Playwright tests; always use const or let instead.',
  },
  import: {
    token: 'import',
    category: 'Keyword · Module',
    meaning: 'Loads tools, types, or Page Objects from another package or file.',
    writingRule: "Place imports at the top: import { test, expect } from '@playwright/test';",
  },
  export: {
    token: 'export',
    category: 'Keyword · Module',
    meaning: 'Shares a class, helper, or tool from this file so other files can import and use it.',
    writingRule: 'Put export before class/function/const definitions you want to reuse.',
  },
  from: {
    token: 'from',
    category: 'Keyword · Module',
    meaning: 'Tells JavaScript which package name or file path the imported tools come from.',
    writingRule: "Packages use '@playwright/test'; your own local files start with './' or '../'.",
  },
  default: {
    token: 'default',
    category: 'Keyword · Module',
    meaning: 'Marks the main value exported by a file (standard for playwright.config.ts).',
    writingRule: 'Config files use export default defineConfig({ ... });',
  },
  function: {
    token: 'function',
    category: 'Keyword · Helper',
    meaning: 'Declares a reusable named sequence of steps.',
    writingRule: 'Mark helper functions async function stepName(page: Page) when they use await.',
  },
  class: {
    token: 'class',
    category: 'OOP · Blueprint',
    meaning: 'Defines a reusable Page Object template combining locators and actions for one screen.',
    writingRule: 'Name classes with PascalCase (LoginPage, CartPage) and pass page into constructor.',
  },
  constructor: {
    token: 'constructor',
    category: 'Class Setup',
    meaning: 'Runs once by itself when new YourPage(page) creates a fresh Page Object.',
    writingRule: 'Set up reusable Locator properties inside constructor(private readonly page: Page).',
  },
  this: {
    token: 'this',
    category: 'Class Self-Link',
    meaning: 'Points to the current Page Object copy you are inside (its own saved tab and buttons).',
    writingRule: 'Use this.page or this.saveBtn inside class methods.',
  },
  new: {
    token: 'new',
    category: 'Create From Blueprint',
    meaning: 'Builds a fresh working copy from a class blueprint like LoginPage.',
    writingRule: 'Pass setup inputs in parentheses: const login = new LoginPage(page);',
  },
  extends: {
    token: 'extends',
    category: 'Class Reuse',
    meaning: 'Lets one class copy properties and helper actions from a shared BasePage class.',
    writingRule: 'Call super(page) first inside the child constructor when using extends.',
  },
  return: {
    token: 'return',
    category: 'Keyword · Output',
    meaning: 'Sends a result back from a helper function.',
    writingRule: 'Code stops at return — any lines below it in the same block will not run.',
  },
  if: {
    token: 'if',
    category: 'Condition Check',
    meaning: 'Runs the steps inside { ... } only when the check inside ( ... ) is true.',
    writingRule: 'Keep tests predictable (same input, same result) instead of random if branches.',
  },
  else: {
    token: 'else',
    category: 'Fallback Branch',
    meaning: 'Runs backup steps when the matching if (...) check was false.',
    writingRule: 'Keep conditional UI cleanup rare and tucked away in small helper functions.',
  },
  for: {
    token: 'for',
    category: 'Loop',
    meaning: 'Repeats the steps inside { ... } once for each item in a list or count.',
    writingRule: 'Prefer for (const item of items) when running awaited steps one after another.',
  },
  of: {
    token: 'of',
    category: 'Loop Helper',
    meaning: 'Picks each item one by one out of a list (for example: for (const row of rows)).',
    writingRule: 'Use for...of for lists; do not confuse it with for...in (object key names).',
  },
  try: {
    token: 'try',
    category: 'Error Handling',
    meaning: 'Tries running steps that might throw an error so catch { ... } can handle it.',
    writingRule: 'Do not wrap normal Playwright assertions in try/catch unless doing best-effort cleanup.',
  },
  catch: {
    token: 'catch',
    category: 'Error Handling',
    meaning: 'Catches and handles an error thrown inside the matching try { ... } block.',
    writingRule: 'Log context or rethrow unexpected errors instead of silently ignoring them.',
  },
  throw: {
    token: 'throw',
    category: 'Error Handling',
    meaning: 'Stops the code right away and raises a custom error message so CI shows what broke.',
    writingRule: "Give clear details: throw new Error('Missing AUTH_TOKEN');",
  },

  // ── Operators & Booleans ──
  '=>': {
    token: '=>',
    category: 'Arrow Function',
    meaning: 'Short way to write an inline function ("take inputs on the left => run steps on the right").',
    writingRule: 'Inputs go inside ( ) on the left; steps go inside { } (or a short value) on the right.',
    mistake: 'Confusing => (arrow function) with >= (greater than or equal to).',
  },
  '===': {
    token: '===',
    category: 'Strict Equality (Exact Match)',
    meaning: 'Asks whether left and right have the exact same value AND the same type (returns true or false).',
    writingRule: 'Always use === instead of == so JavaScript never surprises you with hidden type conversions.',
    mistake: 'Writing a single = inside if (...) assigns a new value instead of comparing.',
  },
  '!==': {
    token: '!==',
    category: 'Operator · Strict Inequality',
    meaning: 'Asks whether left and right are NOT equal in value or type.',
    writingRule: 'Prefer !== over != for reliable comparisons.',
  },
  '...': {
    token: '...',
    category: 'Spread Operator (Copy Properties)',
    meaning: 'Copies all items or settings from an existing object or list into a new one.',
    writingRule: "Copy ready-made device settings cleanly: use: { ...devices['Desktop Chrome'] }",
  },
  '&&': {
    token: '&&',
    category: 'Logical AND',
    meaning: 'Returns true only when BOTH left and right conditions are true.',
    writingRule: 'Left side runs first; if false, JavaScript stops early (short-circuit).',
  },
  '||': {
    token: '||',
    category: 'Logical OR',
    meaning: 'Returns true if EITHER side is true, or falls back to the right value when left is falsy.',
    writingRule: "Wait for fallback config cleanly: process.env.BASE_URL ?? 'http://localhost:3000'",
  },
  true: {
    token: 'true',
    category: 'Yes / No Value (Boolean)',
    meaning: 'Means "Yes / On / Enabled".',
    writingRule: 'Write lowercase true with no quotes; "true" in quotes is treated as plain text.',
  },
  false: {
    token: 'false',
    category: 'Yes / No Value (Boolean)',
    meaning: 'Means "No / Off / Disabled".',
    writingRule: 'Write lowercase false with no quotes.',
  },
  null: {
    token: 'null',
    category: 'Empty Value',
    meaning: 'Intentional empty or missing value (for example, element textContent when empty).',
    writingRule: 'Guard or use ?? fallback before calling string methods on nullable values.',
  },
  undefined: {
    token: 'undefined',
    category: 'Unset Value',
    meaning: 'Indicates a variable or option setting was never given a value.',
    writingRule: 'Pass undefined to let Playwright pick its built-in default.',
  },

  // ── TypeScript ──
  interface: {
    token: 'interface',
    category: 'TypeScript Blueprint',
    meaning: 'Describes the exact property names and types an object must provide.',
    writingRule: 'Separate field name and type with a colon (:), e.g. email: string;',
  },
  type: {
    token: 'type',
    category: 'TypeScript Alias',
    meaning: 'Names a reusable type shape, object schema, or union of allowed values.',
    writingRule: "Restrict valid inputs with unions: type Role = 'admin' | 'buyer';",
  },
  readonly: {
    token: 'readonly',
    category: 'TypeScript Modifier',
    meaning: 'Locks a class property after constructor setup so methods cannot reassign it.',
    writingRule: 'Mark Page Object locators and injected page as readonly.',
  },
  string: {
    token: 'string',
    category: 'TypeScript Type',
    meaning: 'Represents text data inside quotes or backticks.',
    writingRule: 'Annotate text helper params like email: string so numbers cannot slip in.',
  },
  number: {
    token: 'number',
    category: 'TypeScript Type',
    meaning: 'Represents integers or decimals (ports, timeouts, counts, status codes).',
    writingRule: 'Use unquoted digits for numbers: retries: 2 (not "2").',
  },
  boolean: {
    token: 'boolean',
    category: 'TypeScript Type',
    meaning: 'Allows only true or false (a simple yes/no switch).',
    writingRule: 'True/false settings in options never use quotes.',
  },
  void: {
    token: 'void',
    category: 'TypeScript Return Type',
    meaning: 'Means this function runs steps and does not send any value back.',
    writingRule: 'Async Page Object actions usually return Promise<void>.',
  },
  Promise: {
    token: 'Promise',
    category: 'Pending Future Result',
    meaning: 'An "I will finish later" ticket returned right away by separate browser steps (like page.click()) — await waits until it finishes.',
    writingRule: 'Put await before a Promise to wait for it (and get any return value like text or an API reply).',
  },
  Page: {
    token: 'Page',
    category: 'TypeScript · Playwright',
    meaning: 'TypeScript type for a Playwright browser tab, enabling autocomplete for page.*',
    writingRule: "Import with type keyword: import { type Page } from '@playwright/test';",
  },
  Locator: {
    token: 'Locator',
    category: 'TypeScript · Playwright',
    meaning: 'TypeScript type for a reusable Playwright element pointer.',
    writingRule: 'Type Page Object element fields as readonly submitBtn: Locator;',
  },
  BrowserContext: {
    token: 'BrowserContext',
    category: 'TypeScript · Playwright',
    meaning: 'TypeScript type for a separate browser profile with its own cookies and saved login.',
    writingRule: 'Use separate contexts when testing two logged-in users or multiple tabs.',
  },

  // ── Playwright Runner & Fixtures ──
  test: {
    token: 'test',
    category: 'Playwright Runner',
    meaning: 'Defines one isolated Playwright test case with its own clean browser context.',
    writingRule: "Pass a descriptive string title and async ({ page }) => { ... } callback.",
  },
  describe: {
    token: 'describe',
    category: 'Playwright Runner',
    meaning: 'Groups related tests together under one shared feature block.',
    writingRule: "Syntax: test.describe('Checkout Flow', () => { ... });",
  },
  beforeEach: {
    token: 'beforeEach',
    category: 'Playwright Hook',
    meaning: 'Runs common setup steps (opening a URL, adding test data, signing in) on its own before each test.',
    writingRule: 'Write async ({ page }) => { ... } so you do not repeat the same setup in every test.',
  },
  afterEach: {
    token: 'afterEach',
    category: 'Playwright Hook',
    meaning: 'Runs cleanup by itself after every test finishes (even if the test fails).',
    writingRule: 'Use afterEach to delete temporary data created during a test.',
  },
  beforeAll: {
    token: 'beforeAll',
    category: 'Playwright Hook',
    meaning: 'Runs one-time setup once per worker before tests in the group begin.',
    writingRule: 'Each beforeAll cannot request per-test { page }; use { request } or browser instead.',
  },
  afterAll: {
    token: 'afterAll',
    category: 'Playwright Hook',
    meaning: 'Runs one-time cleanup after all tests in the worker/group complete.',
    writingRule: 'Close manually created browser contexts or DB connections here.',
  },
  step: {
    token: 'step',
    category: 'Playwright Reporting',
    meaning: 'Groups sub-steps under a readable label inside HTML reports and Trace Viewer.',
    writingRule: "Always await test.step('Submit order', async () => { ... });",
  },
  extend: {
    token: 'extend',
    category: 'Custom Test Helpers',
    meaning: 'Lets you build your own ready-made test helpers (like loggedInPage or apiClient) on top of base test.',
    writingRule: 'Call await use(value) inside each helper to hand it over to your tests.',
  },
  use: {
    token: 'use',
    category: 'Playwright Settings / Helper',
    meaning: 'Sets shared browser options (baseURL, storageState) OR hands a ready-made helper value to a test.',
    writingRule: 'In custom helpers, lines before await use(val) are setup; lines after are cleanup.',
  },
  defineConfig: {
    token: 'defineConfig',
    category: 'Playwright Config',
    meaning: 'Wraps your config object so your editor gives autocomplete and checks spelling.',
    writingRule: 'Export from playwright.config.ts at the root of your project.',
  },
  page: {
    token: 'page',
    category: 'Playwright Test Helper',
    meaning: 'Stands for a single open browser tab where your test navigates, clicks, types, and checks UI.',
    writingRule: 'Unpack it with curly braces: async ({ page }) => { ... }',
    mistake: 'Leaving out { } around page gives you the whole tools box instead of just the tab.',
  },
  context: {
    token: 'context',
    category: 'Playwright Test Helper',
    meaning: 'A separate browser profile holding its own cookies, login, and settings (like an incognito window).',
    writingRule: 'Call context.newPage() for multi-tab flows or context.storageState() to save login.',
  },
  browser: {
    token: 'browser',
    category: 'Playwright Test Helper',
    meaning: 'The open browser program itself, shared across tests in the same worker.',
    writingRule: 'Call await browser.newContext() to open a second separate user session.',
  },
  request: {
    token: 'request',
    category: 'Playwright Test Helper',
    meaning: 'Built-in API caller that shares your login cookies so tests can create test data or check APIs directly.',
    writingRule: 'Use await request.post(...) in setup instead of clicking through slow forms.',
  },

  // ── Playwright Locators & Navigation ──
  goto: {
    token: 'goto',
    category: 'Playwright Navigation',
    meaning: 'Navigates the browser tab to a URL and waits for page load.',
    writingRule: "Always await page.goto('/path') — relative paths use baseURL from config.",
  },
  locator: {
    token: 'locator',
    category: 'Playwright Locator',
    meaning: 'Creates a lazy element finder from a CSS/structural selector.',
    writingRule: 'Prefer user-facing locators (getByRole, getByLabel) first; do NOT await locator creation.',
  },
  getByRole: {
    token: 'getByRole',
    category: 'Playwright Locator · Best Practice',
    meaning: 'Finds elements by accessibility role (button, link, heading, textbox) and visible name.',
    writingRule: "Use colon inside options: page.getByRole('button', { name: 'Save' })",
  },
  getByLabel: {
    token: 'getByLabel',
    category: 'Playwright Locator',
    meaning: 'Finds a form input connected to its visible <label> text.',
    writingRule: "Best choice for form inputs: page.getByLabel('Email').fill('...')",
  },
  getByPlaceholder: {
    token: 'getByPlaceholder',
    category: 'Playwright Locator',
    meaning: 'Finds an input field by its gray placeholder hint text.',
    writingRule: 'Use getByLabel when a proper <label> exists; fall back to getByPlaceholder otherwise.',
  },
  getByText: {
    token: 'getByText',
    category: 'Playwright Locator',
    meaning: 'Finds an element displaying matching visible text on the page.',
    writingRule: 'Prefer getByRole for clickable buttons/links and getByText for messages or badges.',
  },
  getByTestId: {
    token: 'getByTestId',
    category: 'Playwright Locator',
    meaning: 'Finds an element with a matching data-testid attribute.',
    writingRule: 'Ideal stable contract when visible text changes often (e.g. dynamic totals or prices).',
  },
  filter: {
    token: 'filter',
    category: 'Playwright Chaining',
    meaning: 'Narrows a locator matching multiple items down to the one matching hasText or has.',
    writingRule: "Chain before clicking: page.locator('.card').filter({ hasText: 'Pro' }).click()",
  },
  first: {
    token: 'first',
    category: 'Playwright Chaining',
    meaning: 'Selects the first matched element to satisfy Strict Mode when multiple matches exist.',
    writingRule: 'Only pick .first() intentionally on ordered lists; prefer unique roles/filters when possible.',
  },
  last: {
    token: 'last',
    category: 'Playwright Chaining',
    meaning: 'Selects the last matched element from a multi-match locator.',
    writingRule: 'Chain without await: items.last()',
  },
  nth: {
    token: 'nth',
    category: 'Playwright Chaining',
    meaning: 'Selects a specific zero-based item index (0 is first, 1 is second).',
    writingRule: 'Write items.nth(0) — zero-indexed just like JavaScript arrays.',
  },
  or: {
    token: 'or',
    category: 'Playwright Chaining',
    meaning: 'Matches whichever of two locators appears first on the page.',
    writingRule: 'Useful for conditional banners: successMsg.or(errorMsg)',
  },

  // ── Playwright Actions & Network ──
  click: {
    token: 'click',
    category: 'Playwright Action',
    meaning: 'Waits for visibility, stability, enabled state, and clear hit-target, then clicks.',
    writingRule: 'Always await locator.click(); never add manual sleep() beforehand.',
  },
  fill: {
    token: 'fill',
    category: 'Playwright Action',
    meaning: 'Clears existing input text and inserts the full string immediately.',
    writingRule: 'Always await input.fill("value"). Use pressSequentially only for key-by-key search boxes.',
  },
  press: {
    token: 'press',
    category: 'Playwright Action',
    meaning: "Simulates pressing a keyboard key such as 'Enter', 'Escape', or 'Tab'.",
    writingRule: "await input.press('Enter');",
  },
  check: {
    token: 'check',
    category: 'Playwright Action',
    meaning: 'Ensures a checkbox or radio button is checked (safe if already checked).',
    writingRule: 'Prefer await checkbox.check() over .click() so already-checked inputs do not toggle off.',
  },
  selectOption: {
    token: 'selectOption',
    category: 'Playwright Action',
    meaning: 'Picks an option by value or visible label inside a native <select> dropdown.',
    writingRule: "await dropdown.selectOption('express');",
  },
  hover: {
    token: 'hover',
    category: 'Playwright Action',
    meaning: 'Moves the mouse over an element to open menus or tooltips.',
    writingRule: 'await menuTrigger.hover();',
  },
  count: {
    token: 'count',
    category: 'Playwright Inspection',
    meaning: 'Returns the exact instant number of elements matching the locator right now.',
    writingRule: 'Always await locator.count(); prefer await expect(loc).toHaveCount(n) for auto-retry checks.',
    mistake: 'expect(await loc.count()).toBe(3) checks once without waiting — use toHaveCount(3) instead.',
  },
  textContent: {
    token: 'textContent',
    category: 'Playwright Inspection',
    meaning: 'Reads the raw text inside the matched element at this moment.',
    writingRule: 'Prefer await expect(loc).toHaveText(...) over textContent() + .toBe() so retries work.',
  },
  route: {
    token: 'route',
    category: 'Playwright Network',
    meaning: 'Catches matching network calls before they reach the server so your test can fake, edit, or block them.',
    writingRule: "Register await page.route('**/api/...', handler) BEFORE clicking or opening the page.",
  },
  fulfill: {
    token: 'fulfill',
    category: 'Playwright Network',
    meaning: 'Replies to a caught network request right away with your own fake JSON status and data.',
    writingRule: 'Always await route.fulfill({ status: 200, json: { ... } });',
  },
  waitForResponse: {
    token: 'waitForResponse',
    category: 'Playwright Wait',
    meaning: 'Waits for a real network response that matches a URL or a true/false check function.',
    writingRule: 'Start the wait BEFORE clicking, inside Promise.all([page.waitForResponse(...), btn.click()]).',
  },
  waitForEvent: {
    token: 'waitForEvent',
    category: 'Playwright Wait',
    meaning: 'Waits safely for a browser event (popup tab, file download, console log, or alert box) so you never miss it.',
    writingRule: 'Pair with Promise.all([context.waitForEvent("page"), trigger.click()]) BEFORE clicking.',
  },
  evaluate: {
    token: 'evaluate',
    category: 'Playwright Browser Context',
    meaning: 'Runs a small JavaScript snippet inside the live webpage DOM context.',
    writingRule: 'Keep evaluate minimal — prefer built-in locators and assertions for normal interactions.',
  },
  newContext: {
    token: 'newContext',
    category: 'Browser Context',
    meaning: 'Opens a clean isolated browser session with its own cookies and storage.',
    writingRule: 'Always close manually created contexts with await ctx.close() when done.',
  },
  newPage: {
    token: 'newPage',
    category: 'Browser Tab',
    meaning: 'Opens a new browser tab inside a BrowserContext.',
    writingRule: 'await context.newPage();',
  },
  storageState: {
    token: 'storageState',
    category: 'Auth Reuse',
    meaning: 'Saves or loads cookies + localStorage so tests start already logged in.',
    writingRule: "Configure { storageState: 'playwright/.auth/user.json' } after one login setup step.",
  },
  close: {
    token: 'close',
    category: 'Cleanup',
    meaning: 'Closes a browser tab or profile you opened manually to free memory.',
    writingRule: 'Playwright closes the default { page } by itself; only close extra contexts you created.',
  },

  // ── Assertions & Helpers ──
  expect: {
    token: 'expect',
    category: 'Playwright Check',
    meaning: 'Checks that an element or value matches what you want. Web checks keep retrying until time runs out!',
    writingRule: 'Write await expect(locator).toBeVisible() so Playwright keeps retrying on its own.',
    mistake: 'Forgetting await before web checks makes the test move on too early and flake.',
  },
  soft: {
    token: 'soft',
    category: 'Playwright Assertion',
    meaning: 'Records a failed check without stopping the remaining test lines immediately.',
    writingRule: 'await expect.soft(loc).toHaveText(...) collects multiple UI mismatches in one run.',
  },
  poll: {
    token: 'poll',
    category: 'Playwright Retry Loop',
    meaning: 'Repeatedly runs a custom function until its returned value passes the matcher.',
    writingRule: 'await expect.poll(async () => (await request.get(url)).status()).toBe(200);',
  },
  toBeVisible: {
    token: 'toBeVisible',
    category: 'Web-First Matcher',
    meaning: 'Auto-retries until the element exists in the DOM and is visibly painted on screen.',
    writingRule: 'Always await expect(locator).toBeVisible();',
  },
  toHaveText: {
    token: 'toHaveText',
    category: 'Web-First Matcher',
    meaning: 'Auto-retries until the element’s full text matches the expected string or regex.',
    writingRule: 'await expect(badge).toHaveText("3"); (pass array for multiple items).',
  },
  toContainText: {
    token: 'toContainText',
    category: 'Web-First Matcher',
    meaning: 'Auto-retries until the element includes the given partial text anywhere inside it.',
    writingRule: 'More resilient than exact toHaveText when extra whitespace or labels surround text.',
  },
  toHaveURL: {
    token: 'toHaveURL',
    category: 'Web-First Matcher',
    meaning: 'Auto-retries until the browser tab’s current URL matches the string or /regex/.',
    writingRule: 'await expect(page).toHaveURL(/dashboard/);',
  },
  toHaveTitle: {
    token: 'toHaveTitle',
    category: 'Web-First Matcher',
    meaning: 'Auto-retries until the browser document <title> matches.',
    writingRule: 'await expect(page).toHaveTitle(/Checkout/);',
  },
  toHaveCount: {
    token: 'toHaveCount',
    category: 'Web-First Matcher',
    meaning: 'Auto-retries until the locator matches the exact expected number of elements.',
    writingRule: 'Always prefer await expect(rows).toHaveCount(5) over count() + toBe(5).',
  },
  toHaveScreenshot: {
    token: 'toHaveScreenshot',
    category: 'Visual Testing Matcher',
    meaning: 'Compares the element or viewport screenshot against a stored golden baseline PNG.',
    writingRule: "Mask dynamic clocks/ads: { mask: [page.getByTestId('clock')] }",
  },
  toBe: {
    token: 'toBe',
    category: 'Exact Value Check',
    meaning: 'Checks for an exact match (===) on a plain number, true/false value, text, or status code.',
    writingRule: 'Plain value checks like expect(status).toBe(200) happen right away (no await needed on expect).',
  },
  toBeGreaterThan: {
    token: 'toBeGreaterThan',
    category: 'Number Check',
    meaning: 'Checks that a number is bigger than the number you pass in.',
    writingRule: 'expect(itemsCount).toBeGreaterThan(0);',
  },
  all: {
    token: 'all',
    category: 'Promise Concurrency',
    meaning: 'Promise.all([...]) runs all listed async operations at the same time and waits for every one.',
    writingRule: 'Required for Promise.all([page.waitForResponse(...), button.click()]) listener ordering.',
  },
  post: {
    token: 'post',
    category: 'API Request Method',
    meaning: 'Sends an HTTP POST request via request.post(url, { data }) to create records or sign in.',
    writingRule: 'Use { data: { ... } } with a colon (:) to pass JSON data.',
  },
  get: {
    token: 'get',
    category: 'API Request Method',
    meaning: 'Sends an HTTP GET request via request.get(url) to fetch API data fast.',
    writingRule: 'Check response status with expect(res.ok()).toBe(true) or expect(res.status()).toBe(200).',
  },
  json: {
    token: 'json',
    category: 'Response Reader',
    meaning: 'Turns the raw response text from a server into a usable JavaScript object.',
    writingRule: 'Always await res.json() because reading data from the network takes a moment.',
  },
  stringify: {
    token: 'stringify',
    category: 'Object-to-Text Helper',
    meaning: 'Turns a JavaScript object into a JSON text string (for mock responses or storage).',
    writingRule: 'In Playwright route.fulfill({ json: obj }), passing json saves you from calling JSON.stringify.',
  },
  // ── Playwright Config & Option Keys ──
  name: {
    token: 'name',
    category: 'Playwright Option Key',
    meaning: 'Matches the accessible name (visible label/aria-label) inside getByRole() or names a config project.',
    writingRule: "Always write a colon inside options: page.getByRole('button', { name: 'Save' }).",
  },
  exact: {
    token: 'exact',
    category: 'Playwright Option Key',
    meaning: 'Controls whether text matching requires the whole trimmed string (true) or substring (false).',
    writingRule: "Use { name: 'Cart', exact: true } when 'Cart (2)' or 'Add to Cart' shouldn't match.",
  },
  hasText: {
    token: 'hasText',
    category: 'Playwright Filter Key',
    meaning: 'Narrows a locator inside .filter({ hasText: ... }) to elements containing that visible text.',
    writingRule: "page.locator('.row').filter({ hasText: 'Order #42' }).click()",
  },
  has: {
    token: 'has',
    category: 'Playwright Filter Key',
    meaning: 'Narrows a container locator to only parents containing another matching child locator.',
    writingRule: "page.locator('tr').filter({ has: page.getByText('Pending') })",
  },
  timeout: {
    token: 'timeout',
    category: 'Playwright Option Key',
    meaning: 'Maximum wait time in milliseconds for one action or check before failing.',
    writingRule: 'Change it only on truly slow steps: await expect(banner).toBeVisible({ timeout: 10000 }).',
  },
  retries: {
    token: 'retries',
    category: 'Playwright Config Key',
    meaning: 'How many extra times Playwright re-runs a failed test in CI before giving up.',
    writingRule: 'Common setup: retries: process.env.CI ? 2 : 0 (retry on CI, fail right away locally).',
  },
  workers: {
    token: 'workers',
    category: 'Playwright Config Key',
    meaning: 'Number of separate browser workers running tests at the same time.',
    writingRule: 'Each worker runs in its own space; give each worker its own test account.',
  },
  fullyParallel: {
    token: 'fullyParallel',
    category: 'Playwright Config Key',
    meaning: 'Lets even tests inside the SAME file run at the same time instead of one by one.',
    writingRule: 'Turn on fullyParallel: true only when tests never overwrite each other’s data.',
  },
  forbidOnly: {
    token: 'forbidOnly',
    category: 'Playwright Config Guard',
    meaning: 'Stops CI with an error if anyone accidentally left test.only() in saved code.',
    writingRule: 'Standard CI guard: forbidOnly: !!process.env.CI',
  },
  reporter: {
    token: 'reporter',
    category: 'Playwright Config Key',
    meaning: 'Chooses how test results look (HTML report, terminal list, GitHub summary, XML).',
    writingRule: "Combine terminal + visual reports: reporter: [['list'], ['html']]",
  },
  baseURL: {
    token: 'baseURL',
    category: 'Playwright Config Key',
    meaning: 'Main website address added in front of short paths in page.goto("/cart") and request.get(...).',
    writingRule: "Set baseURL inside use: { baseURL: process.env.BASE_URL ?? 'http://localhost:3000' }.",
  },
  trace: {
    token: 'trace',
    category: 'Playwright Config Key',
    meaning: 'Records step-by-step screen snapshots, console messages, and network calls so you can replay failures.',
    writingRule: "Best CI balance: trace: 'on-first-retry' (saves space unless a test fails and retries).",
  },
  screenshot: {
    token: 'screenshot',
    category: 'Playwright Config Key',
    meaning: 'Takes a PNG picture on its own when a test fails and saves it to reports.',
    writingRule: "Use screenshot: 'only-on-failure' to keep fast passing runs light.",
  },
  projects: {
    token: 'projects',
    category: 'Playwright Config Key',
    meaning: 'Lists which browsers, screen sizes, or login-setup steps your tests run on.',
    writingRule: 'Each item in projects: [...] can set its own name, testMatch, dependencies, and use.',
  },
  data: {
    token: 'data',
    category: 'API Request Data Key',
    meaning: 'Sends JSON or form data inside request.post() or request.put().',
    writingRule: "await request.post('/api/orders', { data: { sku: 'A1', qty: 1 } });",
  },
  status: {
    token: 'status',
    category: 'HTTP Status / Property',
    meaning: 'Numbered HTTP reply code (200 OK, 201 Created, 404 Not Found) on API replies or mocks.',
    writingRule: 'Check with expect(res.status()).toBe(200) or mock with route.fulfill({ status: 500 }).',
  },
  body: {
    token: 'body',
    category: 'HTTP Data Key',
    meaning: 'Raw text or file data sent back inside route.fulfill({ status: 200, body: ... }).',
    writingRule: 'When sending JSON objects back, use { json: myData } instead of body + JSON.stringify.',
  },
  headers: {
    token: 'headers',
    category: 'HTTP Headers Key',
    meaning: 'Extra key-value labels (like login tokens or data format) sent with a request or mock.',
    writingRule: "headers: { Authorization: `Bearer ${token}` }",
  },
  // ── Node, CI & Test Tooling ──
  process: {
    token: 'process',
    category: 'Node.js Tool',
    meaning: 'Node’s built-in object holding info about the running test runner and your computer’s settings.',
    writingRule: 'Read secrets and CI switches via process.env.VAR_NAME instead of typing passwords in code.',
  },
  env: {
    token: 'env',
    category: 'Environment Settings',
    meaning: 'Key-value list of system / CI settings (like URLs and passwords) passed into Node.',
    writingRule: "Read settings safely with a backup value: process.env.BASE_URL ?? 'http://localhost:3000'.",
  },
  CI: {
    token: 'CI',
    category: 'CI Environment Flag',
    meaning: 'Turned on by GitHub Actions, GitLab, Jenkins, etc. whenever tests run in automated builds.',
    writingRule: 'Use !!process.env.CI to apply stricter CI rules like workers: 2, retries: 2, and forbidOnly.',
  },
  devices: {
    token: 'devices',
    category: 'Ready-Made Device Profiles',
    meaning: 'Built-in list of phone and desktop settings (screen size, touch, browser name) like Desktop Chrome or iPhone 15.',
    writingRule: "Copy device settings into your config: use: { ...devices['Desktop Chrome'] }",
  },
  JSON: {
    token: 'JSON',
    category: 'JavaScript Built-in',
    meaning: 'Standard tool converting objects to text (JSON.stringify) or JSON text back to objects (JSON.parse).',
    writingRule: 'Mock routes can pass { json: myObj } instead of calling JSON.stringify manually.',
  },
  npx: {
    token: 'npx',
    category: 'CLI Runner',
    meaning: 'Runs a locally installed package tool (like Playwright) directly from your terminal.',
    writingRule: 'Run CLI commands in your terminal: npx playwright test --ui',
  },
  setup: {
    token: 'setup',
    category: 'Playwright Setup Hook',
    meaning: 'A renamed test() used in *.setup.ts files to sign in or add test data once before other tests run.',
    writingRule: "Rename base test clearly: import { test as setup } from '@playwright/test';",
  },
  mount: {
    token: 'mount',
    category: 'Playwright Component Testing',
    meaning: 'Shows a single UI component (<Button />) in a real browser tab for testing.',
    writingRule: 'await mount(<Button label="Save" />) gives back a normal Playwright Locator.',
  },
  evaluateAll: {
    token: 'evaluateAll',
    category: 'Browser Script Check',
    meaning: 'Runs a small JavaScript snippet inside the browser giving you ALL matching page elements at once.',
    writingRule: 'Prefer built-in Playwright checks when checking text or counts rather than custom browser scripts.',
  },
  addInitScript: {
    token: 'addInitScript',
    category: 'Playwright Browser Hook',
    meaning: 'Runs a small script inside the tab BEFORE the webpage’s own scripts start (handy for pre-loading tokens).',
    writingRule: 'Call await page.addInitScript(...) BEFORE calling page.goto().',
  },
  clock: {
    token: 'clock',
    category: 'Playwright Time Control',
    meaning: 'Controls browser timers and Date.now() cleanly (freeze clocks or fast-forward countdowns).',
    writingRule: 'Call await page.clock.install() BEFORE goto(), then fastForward() or setFixedTime().',
  },
  // ── Additional Matchers, Methods & Operators ──
  toBeTruthy: {
    token: 'toBeTruthy',
    category: 'Value Check',
    meaning: 'Checks that a value counts as true right now (not false, 0, "", null, or undefined).',
    writingRule: 'Check API success flags cleanly: expect(response.ok()).toBeTruthy();',
  },
  toBeDefined: {
    token: 'toBeDefined',
    category: 'Value Check',
    meaning: 'Checks that a field or variable has a real value (not undefined).',
    writingRule: 'expect(order.orderId).toBeDefined();',
  },
  toHaveProperty: {
    token: 'toHaveProperty',
    category: 'Object Check',
    meaning: 'Checks that a JSON object has a given field name (and optionally matches its value).',
    writingRule: "expect(products[0]).toHaveProperty('price');",
  },
  toMatchObject: {
    token: 'toMatchObject',
    category: 'Object Check',
    meaning: 'Checks that an object contains at least these matching fields (and ignores extra fields like timestamps).',
    writingRule: "expect(order).toMatchObject({ status: 'pending' });",
  },
  toEqual: {
    token: 'toEqual',
    category: 'Value Check',
    meaning: 'Compares two lists or objects item by item instead of checking if they are the exact same copy.',
    writingRule: 'Use toEqual() for lists/objects; use toBe() for plain numbers, strings, and true/false values.',
  },
  toBeEnabled: {
    token: 'toBeEnabled',
    category: 'Web-First Matcher',
    meaning: 'Auto-retries until a button or input field becomes clickable/interactive (no disabled attribute).',
    writingRule: 'await expect(submitBtn).toBeEnabled();',
  },
  toBeDisabled: {
    token: 'toBeDisabled',
    category: 'Web-First Matcher',
    meaning: 'Auto-retries until a button or field has disabled state.',
    writingRule: 'await expect(submitBtn).toBeDisabled();',
  },
  toBeChecked: {
    token: 'toBeChecked',
    category: 'Web-First Matcher',
    meaning: 'Auto-retries until a checkbox or radio button is checked.',
    writingRule: 'await expect(termsCheckbox).toBeChecked();',
  },
  toHaveAttribute: {
    token: 'toHaveAttribute',
    category: 'Web-First Matcher',
    meaning: 'Auto-retries until an HTML element attribute matches expected name and value.',
    writingRule: "await expect(link).toHaveAttribute('href', '/checkout');",
  },
  toBeHidden: {
    token: 'toBeHidden',
    category: 'Web-First Matcher',
    meaning: 'Auto-retries until a spinner, banner, or modal disappears or detaches from the DOM.',
    writingRule: "await expect(page.getByText('Loading...')).toBeHidden();",
  },
  ok: {
    token: 'ok',
    category: 'API Response Method',
    meaning: 'Returns true if the HTTP response status is in the successful 200–299 range.',
    writingRule: 'expect(response.ok()).toBeTruthy();',
  },
  url: {
    token: 'url',
    category: 'URL / Request Inspection',
    meaning: 'Returns the current URL string of the page, request, or API response.',
    writingRule: "Filter network calls cleanly: (res) => res.url().includes('/api/cart')",
  },
  includes: {
    token: 'includes',
    category: 'String / Array Check',
    meaning: 'Checks whether text or an array contains a given substring or item (returns true/false).',
    writingRule: "res.url().includes('/api/products')",
  },
  map: {
    token: 'map',
    category: 'Array Transform',
    meaning: 'Transforms every item in a list into a new array of results without mutating the original list.',
    writingRule: 'urls.map((u) => request.get(u)) turns URL strings into concurrent request promises.',
  },
  length: {
    token: 'length',
    category: 'Array / String Size',
    meaning: 'Property returning how many items are in an array (or characters in a string).',
    writingRule: 'Read as a property without parentheses: items.length (not items.length()).',
  },
  typeof: {
    token: 'typeof',
    category: 'Live Type Check',
    meaning: "Gives back a word telling you what kind of value it is ('string', 'number', 'boolean', 'object').",
    writingRule: "expect(typeof product.price).toBe('number');",
  },
  keyof: {
    token: 'keyof',
    category: 'TypeScript Helper',
    meaning: 'Lists all valid field names inside a TypeScript object blueprint.',
    writingRule: 'Helps reusable functions allow only real field names.',
  },
  as: {
    token: 'as',
    category: 'TypeScript Rename / Type Hint',
    meaning: 'Renames an import (test as setup) or tells TypeScript what kind of data a value is.',
    writingRule: 'Avoid forcing types with as when you can check the value normally first.',
  },
  in: {
    token: 'in',
    category: 'Operator · Property Check',
    meaning: 'Checks whether an object contains a given key name (or narrows union types safely).',
    writingRule: "if ('error' in body) { ... }",
  },
  '?.': {
    token: '?.',
    category: 'Optional Chaining',
    meaning: 'Safely accesses nested properties or array items; returns undefined instead of crashing if the left side is null/undefined.',
    writingRule: "Use match?.[1] instead of match[1] whenever a match might be null.",
  },
  '??': {
    token: '??',
    category: 'Nullish Coalescing',
    meaning: 'Uses the fallback value on the right ONLY when the left value is null or undefined (keeps 0 and "" intact).',
    writingRule: "const port = process.env.PORT ?? '3000';",
  },
  // ── Locators, Frames, Dialogs & Downloads ──
  and: {
    token: 'and',
    category: 'Playwright Element Pairing',
    meaning: 'Combines two element finders so the item must match BOTH at the same time.',
    writingRule: "page.getByRole('button').and(page.getByTitle('Checkout'))",
  },
  frameLocator: {
    token: 'frameLocator',
    category: 'Playwright Iframe API',
    meaning: 'Creates a locator targeting inside an <iframe> (e.g. Stripe payment forms) without switching frames globally.',
    writingRule: "await page.frameLocator('iframe[name=\"card\"]').getByPlaceholder('Card').fill('4242...');",
  },
  contentFrame: {
    token: 'contentFrame',
    category: 'Playwright Iframe API',
    meaning: 'Enters the inner frame directly from an iframe element locator.',
    writingRule: 'Useful when you first match the iframe container via getByTestId() or getByTitle().',
  },
  setInputFiles: {
    token: 'setInputFiles',
    category: 'Playwright File Upload',
    meaning: 'Uploads one or more files straight into a file input without opening your OS file popup.',
    writingRule: "await page.getByLabel('Avatar').setInputFiles('test-files/avatar.png');",
  },
  setFiles: {
    token: 'setFiles',
    category: 'Playwright FileChooser API',
    meaning: 'Supplies files to a native file-picker event captured via waitForEvent("filechooser").',
    writingRule: 'Use when an upload button triggers a hidden file chooser instead of clicking the input directly.',
  },
  suggestedFilename: {
    token: 'suggestedFilename',
    category: 'Playwright Download API',
    meaning: 'Returns the server’s default filename for a captured Download event.',
    writingRule: 'Check await download.suggestedFilename() and optionally call await download.saveAs(...).',
  },
  accept: {
    token: 'accept',
    category: 'Playwright Dialog API',
    meaning: 'Clicks OK / Confirm (or submits prompt text) on a browser alert/confirm/prompt dialog.',
    writingRule: "Register listener BEFORE clicking: page.once('dialog', (d) => d.accept());",
  },
  dismiss: {
    token: 'dismiss',
    category: 'Playwright Dialog API',
    meaning: 'Clicks Cancel / Closes a browser confirm or prompt dialog.',
    writingRule: "await dialog.dismiss() rejects the confirmation prompt cleanly.",
  },
  once: {
    token: 'once',
    category: 'Event Watcher',
    meaning: 'Watches for a browser event ONE time, then stops watching on its own.',
    writingRule: "Use page.once('dialog', ...) instead of page.on(...) when expecting one popup in a test.",
  },
  on: {
    token: 'on',
    category: 'Event Watcher',
    meaning: 'Keeps watching for browser events (console errors, crashes, or failed calls) throughout the test.',
    writingRule: "Collect page errors cleanly: page.on('pageerror', (err) => errors.push(err.message));",
  },
  waitForURL: {
    token: 'waitForURL',
    category: 'Playwright Wait API',
    meaning: 'Waits for the page URL to navigate to a matching string or /regex/.',
    writingRule: 'Prefer await expect(page).toHaveURL(/done/) when asserting navigation end state.',
  },
  waitForLoadState: {
    token: 'waitForLoadState',
    category: 'Playwright Wait API',
    meaning: 'Waits for a page lifecycle signal (domcontentloaded or load).',
    writingRule: 'Avoid networkidle on analytics/polling apps; prefer waiting for a visible UI element or response.',
  },
  waitForSelector: {
    token: 'waitForSelector',
    category: 'Legacy Wait API · Avoid',
    meaning: 'Old imperative wait returning an ElementHandle instead of an auto-retrying Locator.',
    writingRule: 'Prefer await expect(page.getByRole(...)).toBeVisible() instead of waitForSelector.',
  },
  waitForTimeout: {
    token: 'waitForTimeout',
    category: 'Anti-Pattern · Avoid',
    meaning: 'Hard-coded fixed sleep pause (ms) that slows fast tests and still flakes on slow CI runners.',
    writingRule: 'NEVER use waitForTimeout in real tests — await expect(locator).toBeVisible() or waitForResponse() instead.',
    mistake: 'Interviewers treat page.waitForTimeout() as the #1 flaky test red flag.',
  },
  waitFor: {
    token: 'waitFor',
    category: 'Manual Element Wait',
    meaning: 'Manually waits until an element is attached, visible, removed, or hidden.',
    writingRule: "Most of the time skip waitFor() and write await expect(locator).toBeVisible() — it gives clearer error details.",
  },
  // ── Network, Mocking & WebSockets ──
  abort: {
    token: 'abort',
    category: 'Playwright Network Action',
    meaning: 'Blocks a matching network call completely (great for testing offline errors or blocking trackers).',
    writingRule: "await page.route('**/*.analytics.js', (r) => r.abort());",
  },
  continue: {
    token: 'continue',
    category: 'Playwright Network Action',
    meaning: 'Lets a caught request continue to the real server (while letting you tweak headers or sent data first).',
    writingRule: 'Call await route.continue() if you only want to watch or edit a request instead of faking the reply.',
  },
  fetch: {
    token: 'fetch',
    category: 'Playwright Network Action',
    meaning: 'Makes the real server call from inside route() so your test can adjust parts of the real JSON reply.',
    writingRule: 'const res = await route.fetch(); const body = await res.json(); await route.fulfill({ response: res, json: ... });',
  },
  routeFromHAR: {
    token: 'routeFromHAR',
    category: 'Playwright Network Recording',
    meaning: 'Plays back (or saves with { update: true }) a recorded network log (HAR file) so API replies stay fast and steady offline.',
    writingRule: "await page.routeFromHAR('hars/checkout.har', { url: '**/api/**' });",
  },
  setOffline: {
    token: 'setOffline',
    category: 'Browser Context Network',
    meaning: 'Switches the isolated BrowserContext into offline mode (true) or back online (false).',
    writingRule: 'Use await context.setOffline(true) to test offline banners and retry buttons safely.',
  },
  postData: {
    token: 'postData',
    category: 'Network Request Data',
    meaning: 'Reads the raw request body string sent in a POST/PUT/PATCH network request.',
    writingRule: 'Use request.postDataJSON() to parse JSON payloads cleanly in one call.',
  },
  postDataJSON: {
    token: 'postDataJSON',
    category: 'Network Request Data',
    meaning: 'Parses a network request’s JSON body straight into a JavaScript object for inspection or GraphQL routing.',
    writingRule: 'Great for checking request.postDataJSON().operationName in GraphQL mocks.',
  },
  routeWebSocket: {
    token: 'routeWebSocket',
    category: 'Playwright WebSocket Mock',
    meaning: 'Catches live WebSocket messages so tests can inspect or send steady fake live updates.',
    writingRule: 'Register await page.routeWebSocket(/wss/, (ws) => { ... }) before connecting.',
  },
  onMessage: {
    token: 'onMessage',
    category: 'WebSocket Handler',
    meaning: 'Handles incoming frames sent over a mocked WebSocket connection.',
    writingRule: 'Reply cleanly via ws.send(JSON.stringify({ ... })).',
  },
  send: {
    token: 'send',
    category: 'WebSocket Message',
    meaning: 'Sends text or JSON frames directly from a mocked WebSocket route.',
    writingRule: 'Push simulated live price ticks or chat messages without waiting on external sockets.',
  },
  // ── Clock, Visual, Accessibility & Modern Playwright ──
  install: {
    token: 'install',
    category: 'Playwright Clock',
    meaning: 'Takes control of page clocks and timers before opening the site so countdowns stay under test control.',
    writingRule: 'Call await page.clock.install({ time: new Date(...) }) BEFORE page.goto().',
  },
  fastForward: {
    token: 'fastForward',
    category: 'Playwright Clock',
    meaning: 'Jumps browser timers forward instantly (for session timeouts or OTP expiry without real waiting).',
    writingRule: "await page.clock.fastForward('05:00');",
  },
  runFor: {
    token: 'runFor',
    category: 'Playwright Clock',
    meaning: 'Advances clock and runs every intermediate setInterval/setTimeout callback tick.',
    writingRule: 'Use runFor() when animations or polling intervals need each tick fired.',
  },
  toMatchAriaSnapshot: {
    token: 'toMatchAriaSnapshot',
    category: 'Accessibility Snapshot',
    meaning: 'Asserts the accessible YAML role tree structure of a navigation bar, form, or menu.',
    writingRule: 'Catches broken headings, missing button roles, and structural accessibility regressions cleanly.',
  },
  setViewportSize: {
    token: 'setViewportSize',
    category: 'Responsive Testing',
    meaning: 'Resizes the browser tab viewport dimensions (e.g. mobile 390×844) dynamically inside a test.',
    writingRule: 'await page.setViewportSize({ width: 390, height: 844 });',
  },
  viewportSize: {
    token: 'viewportSize',
    category: 'Screen Size Testing',
    meaning: 'Returns the current { width, height } size of the open browser window.',
    writingRule: 'Returns null if no custom screen size is set.',
  },
  boundingBox: {
    token: 'boundingBox',
    category: 'Screen Size Measurement',
    meaning: 'Returns an element’s exact { x, y, width, height } position and size on screen.',
    writingRule: 'Use boundingBox() to check that items do not overlap and fit well on mobile.',
  },
  scrollIntoViewIfNeeded: {
    token: 'scrollIntoViewIfNeeded',
    category: 'Playwright Scroll',
    meaning: 'Scrolls the item into view only when it is currently off-screen.',
    writingRule: 'Click and fill already scroll for you; only call this before custom screenshots or hovers.',
  },
  pressSequentially: {
    token: 'pressSequentially',
    category: 'Playwright Keyboard',
    meaning: 'Types text one key at a time like a real keyboard (handy for search suggestions or OTP boxes).',
    writingRule: 'Use fast fill() for normal forms; use pressSequentially() only when key-by-key typing matters.',
  },
  waitForFunction: {
    token: 'waitForFunction',
    category: 'Browser Condition Wait',
    meaning: 'Keeps checking a small JavaScript condition inside the page until it becomes true (e.g. all images loaded).',
    writingRule: 'Keep the check simple: await page.waitForFunction(() => document.fonts.status === "loaded");',
  },
  addStyleTag: {
    token: 'addStyleTag',
    category: 'Visual Check Helper',
    meaning: 'Adds CSS to the page (for example, turning off blinking cursors or animations before a screenshot).',
    writingRule: 'Try animations: "disabled" inside toHaveScreenshot() first before writing custom CSS.',
  },
  pause: {
    token: 'pause',
    category: 'Debugger Pause',
    meaning: 'Pauses the running test and opens Playwright Inspector so you can step through line by line.',
    writingRule: 'Remove await page.pause() before saving your final code so CI runs do not get stuck.',
  },
  configure: {
    token: 'configure',
    category: 'Playwright Group Mode',
    meaning: "Sets how tests in this describe group run (like { mode: 'parallel' } or { mode: 'serial' } one by one).",
    writingRule: "test.describe.configure({ mode: 'parallel' });",
  },
  info: {
    token: 'info',
    category: 'Test Details',
    meaning: 'Gives you live info about the current test (worker index, retry count, and attach() helper).',
    writingRule: 'Use test.info() inside helpers or the 2nd test(..., (helpers, testInfo) => ...) input.',
  },
  attach: {
    token: 'attach',
    category: 'Test Report',
    meaning: 'Adds extra logs, JSON text, or pictures directly into your HTML report & trace.',
    writingRule: "await testInfo.attach('api-data', { body: jsonStr, contentType: 'application/json' });",
  },
  // ── API, Electron, Matchers & Collection Helpers ──
  put: {
    token: 'put',
    category: 'API Request Method',
    meaning: 'Sends an HTTP PUT request replacing an entire backend record.',
    writingRule: "await request.put('/api/items/1', { data: updatedItem });",
  },
  patch: {
    token: 'patch',
    category: 'API Request Method',
    meaning: 'Sends an HTTP PATCH request updating only specific fields on a record.',
    writingRule: "await request.patch('/api/items/1', { data: { qty: 2 } });",
  },
  delete: {
    token: 'delete',
    category: 'API Request Method',
    meaning: 'Sends an HTTP DELETE request (usually in cleanup/afterEach) to remove test data.',
    writingRule: 'await request.delete(`/api/orders/${orderId}`);',
  },
  dispose: {
    token: 'dispose',
    category: 'Cleanup',
    meaning: 'Closes an APIRequestContext you created manually so connections and memory are cleaned up.',
    writingRule: 'Call await apiContext.dispose() inside afterAll() cleanup.',
  },
  any: {
    token: 'any',
    category: 'Flexible Value Check',
    meaning: 'Matches ANY value of a given type (like expect.any(Number) or expect.any(String)).',
    writingRule: 'Handy for random IDs or timestamps inside expect(obj).toMatchObject({ id: expect.any(String) }).',
  },
  allTextContents: {
    token: 'allTextContents',
    category: 'Locator Snapshot List',
    meaning: 'Reads an array of text strings from every element currently matched by the locator.',
    writingRule: 'Always await locator.allTextContents() (prefer toHaveText([...]) when auto-retry is desired).',
  },
  allSettled: {
    token: 'allSettled',
    category: 'Promise Concurrency',
    meaning: 'Waits for all async promises to finish whether they pass or reject (no fail-fast abort).',
    writingRule: 'Use Promise.allSettled() when auditing every broken link on a page in one pass.',
  },
  forEach: {
    token: 'forEach',
    category: 'List Loop',
    meaning: 'Runs a quick step once for each item in a list (does NOT wait for await).',
    writingRule: 'NEVER put await inside Array.forEach() — use a normal for (const x of list) loop instead!',
    mistake: 'await inside .forEach() does not wait before moving to the next line.',
  },
  some: {
    token: 'some',
    category: 'Array Check',
    meaning: 'Returns true if at least ONE array item passes the callback test.',
    writingRule: 'items.some((x) => x.price > 0)',
  },
  every: {
    token: 'every',
    category: 'Array Check',
    meaning: 'Returns true only when EVERY item in an array passes the condition.',
    writingRule: 'imgs.every((img) => img.complete)',
  },
  push: {
    token: 'push',
    category: 'Add to List',
    meaning: 'Adds one or more items onto the end of a list (works on const lists too!).',
    writingRule: "consoleErrors.push(msg.text());",
  },
  join: {
    token: 'join',
    category: 'Array to String',
    meaning: String.raw`Joins array elements into one formatted string using a separator (e.g. "\n").`,
    writingRule: String.raw`errors.join('\n')`,
  },
  startsWith: {
    token: 'startsWith',
    category: 'String Check',
    meaning: 'Returns true if a string begins with the given prefix.',
    writingRule: "url.startsWith('https://')",
  },
  parse: {
    token: 'parse',
    category: 'Parser',
    meaning: 'JSON.parse(text) converts raw JSON string text back into a JavaScript object.',
    writingRule: 'Inside Playwright tests, await response.json() already calls JSON.parse for you.',
  },
  writeFileSync: {
    token: 'writeFileSync',
    category: 'Node.js Filesystem',
    meaning: 'Writes text or auth JSON files synchronously to disk during setup.',
    writingRule: 'Prefer async fs/promises or context.storageState({ path }) when saving browser sessions.',
  },
  readFileSync: {
    token: 'readFileSync',
    category: 'Node.js Filesystem',
    meaning: 'Reads file text from disk in Node setup scripts.',
    writingRule: "Pass 'utf8' encoding so it returns a string rather than raw Buffer bytes.",
  },
  setItem: {
    token: 'setItem',
    category: 'Web Storage API',
    meaning: 'Writes a key-value pair into browser localStorage or sessionStorage.',
    writingRule: 'Must run inside browser context (via addInitScript or page.evaluate).',
  },
  getItem: {
    token: 'getItem',
    category: 'Web Storage API',
    meaning: 'Reads a saved string key out of browser localStorage or sessionStorage.',
    writingRule: 'Must run inside browser context via page.evaluate(() => localStorage.getItem(...)).',
  },
  launch: {
    token: 'launch',
    category: 'Start App / Browser',
    meaning: 'Starts a browser or Electron desktop app directly from your code.',
    writingRule: 'await _electron.launch({ args: ["main.js"] })',
  },
  firstWindow: {
    token: 'firstWindow',
    category: 'Playwright Electron API',
    meaning: 'Waits for the Electron app’s main window to open and returns a full Playwright Page object.',
    writingRule: 'const win = await app.firstWindow();',
  },
  clearPermissions: {
    token: 'clearPermissions',
    category: 'BrowserContext Permissions',
    meaning: 'Resets granted clipboard, geolocation, or camera permissions back to defaults.',
    writingRule: 'await context.clearPermissions();',
  },
  readText: {
    token: 'readText',
    category: 'Clipboard API',
    meaning: 'Reads text from the browser system clipboard (requires clipboard-read permission in context).',
    writingRule: 'await page.evaluate(() => navigator.clipboard.readText())',
  },
  isVisible: {
    token: 'isVisible',
    category: 'One-Time True / False Check',
    meaning: 'Checks right now (once, WITHOUT retrying) whether the item is visible.',
    writingRule: 'Use await expect(loc).toBeVisible() in tests so Playwright keeps retrying on its own.',
  },
  isDisabled: {
    token: 'isDisabled',
    category: 'One-Time True / False Check',
    meaning: 'Checks right now (once, WITHOUT retrying) whether the button or field is disabled.',
    writingRule: 'Use await expect(loc).toBeDisabled() in tests so slow UI changes have time to settle.',
  },
  toHaveValue: {
    token: 'toHaveValue',
    category: 'Web-First Matcher',
    meaning: 'Auto-retries until an <input> / <select> form control holds the exact expected value.',
    writingRule: 'Always check input text with toHaveValue(), not toHaveText()!',
  },
  toHaveClass: {
    token: 'toHaveClass',
    category: 'Web-First Matcher',
    meaning: 'Auto-retries until the element has the expected CSS class string or /regex/.',
    writingRule: 'await expect(tab).toHaveClass(/active/);',
  },
  toBeAttached: {
    token: 'toBeAttached',
    category: 'Web-First Matcher',
    meaning: 'Auto-retries until the element exists in the DOM (even if visually hidden).',
    writingRule: 'Prefer toBeVisible() for real user interactions.',
  },
  toContain: {
    token: 'toContain',
    category: 'Collection / Substring Matcher',
    meaning: 'Checks whether an array contains an item or a string includes a substring.',
    writingRule: 'expect(tags).toContain("smoke");',
  },
  toMatch: {
    token: 'toMatch',
    category: 'String Regex Matcher',
    meaning: 'Checks that a string matches the supplied /regex/ pattern.',
    writingRule: String.raw`expect(filename).toMatch(/invoice-\d+\.pdf/);`,
  },
  toBeGreaterThanOrEqual: {
    token: 'toBeGreaterThanOrEqual',
    category: 'Number Check',
    meaning: 'Checks that a number is at least (>=) the minimum size you set.',
    writingRule: 'expect(box.width).toBeGreaterThanOrEqual(44);',
  },
  toBeLessThan: {
    token: 'toBeLessThan',
    category: 'Number Check',
    meaning: 'Checks that a number (like load time or layout size) stays below an upper limit.',
    writingRule: 'expect(elapsedMs).toBeLessThan(1500);',
  },
  toPass: {
    token: 'toPass',
    category: 'Retry Block Assertion',
    meaning: 'Re-runs an entire multi-step async assertion block until every inner expect() succeeds or times out.',
    writingRule: 'await expect(async () => { ... }).toPass({ intervals: [200, 500], timeout: 5000 });',
  },
  // ── Remaining Core JS Keywords ──
  switch: {
    token: 'switch',
    category: 'Branch Choice',
    meaning: 'Checks one value against several exact case options.',
    writingRule: 'End each case branch with break or return so code does not keep running into the next case.',
  },
  case: {
    token: 'case',
    category: 'Control Flow',
    meaning: 'Defines one branch value inside a switch statement.',
    writingRule: 'End with a colon (case "admin":) and include a default: fallback.',
  },
  break: {
    token: 'break',
    category: 'Control Flow',
    meaning: 'Exits the current loop or switch branch immediately.',
    writingRule: 'Use break inside for...of once your target item has been found.',
  },
  while: {
    token: 'while',
    category: 'Control Flow · Loop',
    meaning: 'Repeats the block as long as the condition stays true.',
    writingRule: 'Ensure the loop has an exit guard or max-retry cap so tests cannot spin forever.',
  },
  only: {
    token: 'only',
    category: 'Playwright Modifier · Local Debug Only',
    meaning: 'Runs ONLY this single test or describe block and skips all others in the run.',
    writingRule: 'Remove .only before committing; CI configs enable forbidOnly: true to catch leftover .only calls.',
    mistake: 'Leaving test.only() in a PR causes CI to silently skip 99% of your test suite (or fail build).',
  },
  skip: {
    token: 'skip',
    category: 'Playwright Modifier',
    meaning: 'Skips running this test cleanly (can also skip only under a condition like test.skip(isMobile)).',
    writingRule: "Add a short reason or ticket link whenever skipping: test.skip(browserName === 'webkit', 'Reason').",
  },
  fixme: {
    token: 'fixme',
    category: 'Playwright Modifier',
    meaning: 'Marks a known broken test as skipped until the bug or setup problem is fixed.',
    writingRule: 'Use test.fixme() with a tracked issue instead of deleting failing test coverage.',
  },
  slow: {
    token: 'slow',
    category: 'Playwright Timeout Modifier',
    meaning: 'Gives this test 3× more waiting time for heavy flows (like large file uploads or big reports).',
    writingRule: 'Call test.slow() at the top of the test instead of adding manual pauses.',
  },
  Record: {
    token: 'Record',
    category: 'TypeScript Key-Value Helper',
    meaning: 'Describes an object matching key names to typed values (like Record<string, string>).',
    writingRule: 'Put <KeyType, ValueType> after Record to keep key-value maps safe from typos.',
  },
  Array: {
    token: 'Array',
    category: 'TypeScript List Type',
    meaning: 'Describes a typed list in order (Array<string> means the exact same thing as string[]).',
    writingRule: 'Both string[] and Array<string> work cleanly in TypeScript.',
  },
  Partial: {
    token: 'Partial',
    category: 'TypeScript Optional Fields Helper',
    meaning: 'Makes every field inside a blueprint optional (handy when you only want to change a few test fields).',
    writingRule: 'function buildUser(changes: Partial<User> = {}) { return { ...defaults, ...changes }; }',
  },
  APIRequestContext: {
    token: 'APIRequestContext',
    category: 'TypeScript · Playwright API',
    meaning: 'TypeScript type for Playwright’s built-in request API caller.',
    writingRule: "Import with type: import { type APIRequestContext } from '@playwright/test';",
  },
  APIResponse: {
    token: 'APIResponse',
    category: 'TypeScript · Playwright API',
    meaning: 'TypeScript type for the server reply returned by await request.get() or request.post().',
    writingRule: 'Unlocks autocomplete for res.status(), res.ok(), res.json(), and res.headers().',
  },
  Route: {
    token: 'Route',
    category: 'TypeScript · Playwright Network',
    meaning: 'TypeScript type for a caught network call handed into page.route() handlers.',
    writingRule: 'Unlocks autocomplete for route.fulfill(), route.continue(), route.abort(), and route.request().',
  },
};

const METHOD_SUMMARY_RULES: readonly (readonly [RegExp, string])[] = [
  [/\.goto\(/, 'Opens this web address in the browser tab and waits until the page finishes loading.'],
  [/\.click\(/, 'Waits until the element is visible, steady, enabled, and not covered by another box, then clicks it.'],
  [/\.fill\(/, 'Clears the input box first, then types the given text cleanly.'],
  [/\.press\(/, 'Presses a keyboard key (like Enter or Escape) on the focused item.'],
  [/\.check\(/, 'Checks the checkbox or radio button only if it is not already checked.'],
  [/\.selectOption\(/, 'Picks the matching dropdown option by value or visible label.'],
  [/\.hover\(/, 'Moves the mouse over the item so hover menus or tooltips pop up.'],
  [/\.route\(/, 'Watches matching network calls before they reach the server so your test can fake, edit, or block them.'],
  [/\.routeFromHAR\(/, 'Plays back (or saves) a recorded network log (HAR file) cleanly offline.'],
  [/\.setOffline\(/, 'Switches the browser session offline or back online.'],
  [/\.routeWebSocket\(/, 'Catches live WebSocket messages so real-time updates stay steady in tests.'],
  [/\.fulfill\(/, 'Sends back your own fake HTTP response to the browser right away.'],
  [/\.continue\(/, 'Lets the caught network request continue to the real server cleanly.'],
  [/\.abort\(/, 'Blocks the matching network request right away.'],
  [/\.fetch\(/, 'Calls the real server from inside route() so you can change part of the real JSON reply.'],
  [/\.waitForResponse\(/, 'Waits until a matching API reply finishes coming back.'],
  [/\.waitForEvent\(/, 'Waits for a browser event (new popup tab, download, or alert dialog) to happen.'],
  [/\.waitForURL\(/, 'Waits until the tab address changes to a matching URL.'],
  [/\.waitForLoadState\(/, 'Waits for the page to finish loading.'],
  [/\.waitForTimeout\(/, 'Fixed sleep pause (avoid in real tests — use auto-retrying expect() instead!).'],
  [/\.frameLocator\(|\.contentFrame\(/, 'Targets elements inside an embedded <iframe> cleanly.'],
  [/\.setInputFiles\(|\.setFiles\(/, 'Uploads files straight into a file input or file picker without OS popups.'],
  [/\.(?:accept|dismiss)\(/, 'Clicks OK or Cancel on an alert, confirm, or prompt popup box.'],
  [/\.setViewportSize\(/, 'Resizes the browser window to test mobile and tablet screen sizes.'],
  [/\.scrollIntoViewIfNeeded\(/, 'Scrolls the item into view only if it is currently off-screen.'],
  [/\.pressSequentially\(/, 'Types characters one by one like real keyboard strokes.'],
  [/\.waitForFunction\(/, 'Keeps checking a small JavaScript check inside the browser until it returns true.'],
  [/\.addInitScript\(/, 'Runs a small script inside the browser tab before the page’s own scripts start.'],
  [/\.clock\./, 'Takes control of browser clocks and timers so countdown and date tests run reliably.'],
  [/\.evaluate\(/, 'Runs a short JavaScript snippet directly inside the live webpage.'],
  [/\.analyze\(/, 'Scans the current page for accessibility issues using Axe.'],
  [/\.launch\(|\.firstWindow\(/, 'Opens the desktop/Electron app or grabs its main window.'],
  [/\.configure\(/, 'Sets whether tests in this group run at the same time or one by one, plus retry count.'],
  [/\.(?:on|once)\(/, 'Watches for browser events like page errors, console logs, popups, or alert boxes.'],
  [/getByRole\(/, 'Finds the element by its accessibility role (button, link, heading, textbox) and visible name.'],
  [/getByLabel\(/, 'Finds the input linked to the matching visible <label> text.'],
  [/getByPlaceholder\(/, 'Finds the form field by its gray placeholder hint.'],
  [/getByText\(/, 'Finds the visible element displaying this text.'],
  [/getByTestId\(/, 'Finds the element using its dedicated data-testid attribute contract.'],
  [/\.filter\(/, 'Narrows a multi-element locator down to only items matching your rule.'],
  [/\.(?:first|last|nth)\(/, 'Selects one specific element out of multiple matches so Strict Mode passes cleanly.'],
  [/writeFileSync\(/, 'Writes a file (such as auth storage or generated fixtures) onto disk from Node.'],
  [/setItem\(|getItem\(/, 'Reads or stores data directly in the browser’s Web Storage (localStorage / sessionStorage).'],
  [/mount\(/, 'Mounts a UI component directly inside a real browser for Component Testing.'],
];

function explainMethodCall(trimmed: string): string {
  const hit = METHOD_SUMMARY_RULES.find(([pattern]) => pattern.test(trimmed));
  return hit ? hit[1] : 'Runs this browser or helper command and pauses if prefixed with await.';
}

const LOCATOR_ROOTS = ['page.', 'this.page.', 'card.', 'dialog.', 'frame.'] as const;

function isLocatorDeclaration(line: string): boolean {
  if (!/^(?:const|let)\s/.test(line) || /\bawait\b/.test(line)) return false;
  const eqIndex = line.indexOf('=');
  if (eqIndex === -1) return false;
  const rhs = line.slice(eqIndex + 1).trimStart();
  return LOCATOR_ROOTS.some((root) => rhs.startsWith(root));
}

const EXPECT_MATCHER_RULES: readonly (readonly [string, string, string])[] = [
  ['.toBeVisible(', 'shows up visibly on screen (keeps retrying on its own).', 'Put await before expect(...) so Playwright keeps retrying until time runs out.'],
  ['.toBeHidden(', 'disappears or stays hidden from the page (keeps retrying on its own).', 'Wait for loading spinners or popups to close cleanly with await expect(...).toBeHidden().'],
  ['.toHaveText(', 'exact visible text matches what you expect (keeps retrying on its own).', 'Use /text/i pattern to ignore uppercase/lowercase differences.'],
  ['.toContainText(', 'visible text includes this part inside it (keeps retrying on its own).', 'Safer than exact toHaveText when extra labels or spaces appear around the text.'],
  ['.toHaveURL(', 'browser tab moved to the expected web address (keeps retrying on its own).', 'Use a /pattern/ like /dashboard/ when IDs or query strings change.'],
  ['.toHaveCount(', 'matches the exact number of elements expected (keeps retrying on its own).', 'Use toHaveCount(n) instead of count() + toBe(n) so slow updates have time to finish.'],
  ['.toHaveScreenshot(', 'matches the saved visual reference image.', 'Hide changing clocks/badges with { mask: [...] } so screenshots do not fail falsely.'],
  ['.toMatchAriaSnapshot(', 'accessibility layout matches the saved role structure.', 'Great for catching broken menus, missing headings, or wrong button roles.'],
  ['.toHaveValue(', 'form box holds the expected input text right now (keeps retrying on its own).', 'Use toHaveValue() on <input>/<select> fields, not toHaveText().'],
  ['.toHaveClass(', 'CSS class list includes the expected class name or /pattern/ (keeps retrying on its own).', 'Use a /pattern/ like /is-active/ when an element has several classes.'],
  ['.toBeAttached(', 'exists inside the page HTML (even if not shown visually yet).', 'For clicking or typing, prefer toBeVisible().'],
  ['.toBeEnabled(', 'is clickable and not disabled (keeps retrying on its own).', 'Put await before web checks instead of reading HTML flags manually.'],
  ['.toBeDisabled(', 'is disabled so users cannot submit yet (keeps retrying on its own).', 'Great for checking form validation button states.'],
  ['.toBeChecked(', 'checkbox or radio button is checked (keeps retrying on its own).', 'Await expect(box).toBeChecked().'],
  ['.toBeTruthy(', 'counts as true / HTTP 2xx success.', 'For screen checks prefer toBeVisible(); toBeTruthy works nicely on response.ok().'],
  ['.toBeDefined(', 'exists and has a real value (not undefined).', 'Useful for making sure required fields came back from an API call.'],
  ['.toHaveProperty(', 'has the expected object field name (and optional value).', 'Great for quick API JSON structure checks.'],
  ['.toMatchObject(', 'includes these matching fields inside the object.', 'Ignores extra fields like timestamps while checking the fields you care about.'],
  ['.toContain(', 'list or text includes the expected item or part.', 'Wait for API replies cleanly before checking list items.'],
  ['.toMatch(', 'text matches the expected /regex/ pattern.', 'Handy for checking invoice numbers, tokens, or file names.'],
  ['.toBe(', 'matches the exact value (===).', 'Plain value checks on numbers or status codes happen right away (no await needed on expect).'],
  ['.toBeGreaterThanOrEqual(', 'number is at least (>=) this minimum.', 'Great for checking mobile button tap sizes (>= 44px).'],
  ['.toBeGreaterThan(', 'number is bigger than the expected count.', 'Avoids fragile exact counts when live store lists grow.'],
  ['.toBeLessThan(', 'number stays smaller than this upper limit.', 'Ideal for load-speed limits and zero-overflow layout checks.'],
  ['.toPass(', 'keeps re-running the check block inside until every inner expect() passes or time runs out.', 'Put only read/check steps inside toPass() — do not repeat clicks inside it.'],
];

function explainExpectLine(trimmed: string): { summary: string; rule: string } {
  const prefix = trimmed.includes('.soft(')
    ? 'Checks gently (notes failures without stopping the rest of the test right away) that the target'
    : 'Checks that the target';
  const hit = EXPECT_MATCHER_RULES.find(([matcher]) => trimmed.includes(matcher));
  if (hit) {
    return { summary: `${prefix} ${hit[1]}`, rule: hit[2] };
  }
  return {
    summary: `${prefix} passes the check (web checks keep retrying until time runs out).`,
    rule: 'Put await before screen checks; plain checks on numbers or text run right away with no await.',
  };
}

function explainCliCommand(trimmed: string): { summary: string; rule: string } {
  if (trimmed.includes('--ui')) {
    return { summary: 'Launches Playwright’s visual UI Mode to time-travel step by step through tests.', rule: 'Run CLI commands in your terminal — not inside .spec.ts files.' };
  }
  if (trimmed.includes('--debug')) {
    return { summary: 'Opens Playwright Inspector in slow step-by-step debug mode with the browser visible.', rule: 'Set PWDEBUG=1 or --debug locally to pause at each Playwright line.' };
  }
  if (trimmed.includes('--grep')) {
    return { summary: 'Runs only tests whose title or @tag matches the filter (e.g. @smoke).', rule: 'Tag critical flows with @smoke for fast PR checks without running the whole suite.' };
  }
  if (trimmed.includes('--project')) {
    return { summary: 'Runs tests specifically on the selected config project (browser, mobile, or setup).', rule: 'Matches project names defined under projects: [...] in playwright.config.ts.' };
  }
  if (trimmed.includes('--reporter')) {
    return { summary: 'Runs the Playwright tests and saves results in the chosen report format.', rule: 'Set default reports in playwright.config.ts or change it via command line in CI.' };
  }
  return {
    summary: trimmed.startsWith('npx')
      ? 'Runs a Playwright/Node tool command directly in your terminal.'
      : 'Runs a Node/package command in your terminal.',
    rule: 'Terminal commands run in your command prompt — not inside .spec.ts test files.',
  };
}

function isAssignmentWithoutKeyword(trimmed: string): boolean {
  return (
    /^[a-zA-Z_$][\w$.]*\s*=\s*[^=]/.test(trimmed) &&
    !trimmed.startsWith('return ') &&
    !trimmed.startsWith('if ') &&
    !trimmed.startsWith('for ')
  );
}

const LINE_RULES: readonly LineRule[] = [
  {
    match: (t) => /^(\/\/|#|\*|<!--)/.test(t),
    explain: () => ({
      summary: 'A human-only note explaining what nearby lines do (Playwright skips over comments when running).',
      rule: 'Use // in JS/TS, # in terminal scripts, and <!-- ... --> in HTML snippets.',
    }),
  },
  {
    match: (t) => t.startsWith('import '),
    explain: (t) => ({
      summary: `Brings reusable helpers (${t.includes('{') ? 'named items inside { }' : 'a file or library'}) into this file.`,
      rule: 'Always wrap named imports like { test, expect } in curly braces.',
    }),
  },
  {
    match: (t) => t.startsWith('export default defineConfig'),
    explain: () => ({
      summary: 'Shares your main Playwright settings (browsers, retries, baseURL, traces) with the test runner.',
      rule: 'defineConfig unlocks editor autocomplete for every Playwright setting.',
    }),
  },
  {
    match: (t) => /^(npm|npx|yarn|pnpm)\s/.test(t),
    explain: explainCliCommand,
  },
  {
    match: (t) => t.startsWith('test.describe.configure('),
    explain: () => ({
      summary: 'Sets how tests inside this group run (for example, at the same time in parallel or one-by-one).',
      rule: "Use { mode: 'parallel' } when all tests in the file keep their own separate test data.",
    }),
  },
  {
    match: (t) => t.startsWith('test.describe('),
    explain: () => ({
      summary: 'Creates a named group to organize related tests under one feature title.',
      rule: 'Put shared hooks like beforeEach inside describe so tests stay clean.',
    }),
  },
  {
    match: (t) => t.startsWith('test.beforeEach(') || t.startsWith('test.afterEach('),
    explain: (t) => ({
      summary: t.startsWith('test.beforeEach(')
        ? 'Runs shared setup on its own before every test in this group or file.'
        : 'Runs cleanup by itself after every test finishes (even if the test fails).',
      rule: 'Put async ({ page }) => { ... } on the hook whenever it uses await inside.',
    }),
  },
  {
    match: (t) => t.startsWith('test.step(') || t.startsWith('await test.step('),
    explain: () => ({
      summary: 'Groups lines under one clear label inside Playwright HTML reports & Trace Viewer.',
      rule: 'Always await test.step("Step name", async () => { ... });',
    }),
  },
  {
    match: (t) => t.startsWith('test.use('),
    explain: () => ({
      summary: 'Changes browser settings (like saved login storageState, language, or screen size) just for this file or group.',
      rule: 'Put test.use({ ... }) at the top of the file or describe(), not inside an individual test().',
    }),
  },
  {
    match: (t) => /^test\.(?:only|skip|fixme|slow)\b/.test(t),
    explain: (t) => ({
      summary: t.startsWith('test.only')
        ? 'Runs ONLY this single test or group while you debug locally.'
        : 'Skips this test for now, marks a known bug (fixme), or gives it 3× more wait time (slow).',
      rule: t.startsWith('test.only')
        ? 'Never save test.only() into final code — forbidOnly: !!process.env.CI stops CI builds if .only is left behind.'
        : 'Keep skipped/fixme tests linked to tracked tasks so test coverage is not forgotten.',
    }),
  },
  {
    match: (t) => /^test\s*\(/.test(t) || t.startsWith('setup('),
    explain: (t) => ({
      summary: t.startsWith('setup(')
        ? 'Defines a pre-test setup step (like signing in once and saving cookies for all tests).'
        : 'Starts one clean test case with its own fresh browser tab ({ page }).',
      rule: 'Wrap ready-made test helpers in curly braces: async ({ page }) => { ... }; or async ({ request }) => { ... };',
    }),
  },
  {
    match: (t) => /^(export\s+)?interface\s+/.test(t) || /^(export\s+)?type\s+/.test(t),
    explain: () => ({
      summary: 'Creates a TypeScript blueprint listing required field names and types.',
      rule: 'Interfaces catch misspelled field names in your editor before tests even run.',
    }),
  },
  {
    match: (t) => /^(export\s+)?class\s+/.test(t),
    explain: () => ({
      summary: 'Starts a reusable Page Object class holding one screen’s element finders and actions.',
      rule: 'Capitalize class names (LoginPage) and keep expect() checks inside your test files.',
    }),
  },
  {
    match: (t) => t.startsWith('constructor('),
    explain: () => ({
      summary: 'Runs by itself when someone writes new YourPage(page) to save the browser tab and buttons.',
      rule: 'constructor(private readonly page: Page) saves this.page for you with no extra line.',
    }),
  },
  {
    match: (t) => /^async\s+(?:function\s+)?[a-zA-Z_$][\w$]*\s*\(/.test(t),
    explain: () => ({
      summary: 'Creates an async helper action that is allowed to pause on await steps inside.',
      rule: 'Async helpers return Promise<void> (or a typed result once you await them).',
    }),
  },
  {
    match: (t) => t.includes('base.extend'),
    explain: () => ({
      summary: 'Adds your own custom ready-made test helpers onto Playwright’s built-in test runner.',
      rule: 'Inside a custom helper, run setup first, call await use(value), then run cleanup below it.',
    }),
  },
  {
    match: (t) => t.startsWith('await expect') || t.startsWith('expect('),
    explain: explainExpectLine,
  },
  {
    match: (t) => t.startsWith('await Promise.all('),
    explain: () => ({
      summary: 'Runs two async steps at the same time (like waiting for a network reply + clicking) so nothing is missed.',
      rule: 'Put the wait step BEFORE the click inside the [ ... ] list.',
    }),
  },
  {
    match: isLocatorDeclaration,
    explain: () => ({
      summary: 'Saves a reusable element finder (nothing touches the webpage yet).',
      rule: 'Creating an element finder happens right away — NO await here; put await when you click or check it.',
    }),
  },
  {
    match: (t) => /^(?:const|let)\s+/.test(t),
    explain: (t) => ({
      summary: t.includes('await')
        ? 'Waits for a step (API call, server reply, text read, or new tab) and saves its result.'
        : 'Creates a named box to hold data, settings, or a helper object.',
      rule: 'Use const by default; only choose let if you will change the value later.',
    }),
  },
  {
    match: isAssignmentWithoutKeyword,
    explain: (t) => ({
      summary: t.includes('await')
        ? 'Waits for a step and updates an existing variable with its new value.'
        : 'Updates an existing let variable with a new value.',
      rule: 'Only variables created with let (not const) can be given a new value with =.',
    }),
  },
  {
    match: (t) => t.startsWith('await '),
    explain: (t) => ({
      summary: explainMethodCall(t),
      rule: 'Keep await in front of browser commands so steps run cleanly one after another.',
    }),
  },
  {
    match: (t) => t.startsWith('.'),
    explain: (t) => ({
      summary: `Chained step continuing the previous line: ${explainMethodCall(t)}`,
      rule: 'Leading dots (.) chain methods left-to-right; await applies to the whole chain once at the start.',
    }),
  },
  {
    match: (t) => t.startsWith('<') && !t.startsWith('</'),
    explain: (t) => ({
      summary: t.includes('={')
        ? 'JSX component snippet mounted inside Playwright Component Testing with interactive props.'
        : 'HTML/Web Component DOM markup inspected by Playwright locators.',
    }),
  },
  {
    match: (t) => t.startsWith('},') && t.includes(');'),
    explain: () => ({
      summary: 'Closes the inline function and passes test variables from Node into the browser script.',
      rule: 'Data passed as the 2nd argument to page.evaluate(fn, arg) crosses cleanly into browser DOM context.',
    }),
  },
  {
    match: (t) => /^(if|else|for|while|try|catch|return|throw)\b/.test(t),
    explain: (t) => ({
      summary: t.startsWith('return')
        ? 'Returns this value from the current helper or callback.'
        : 'Controls branching, looping, or error handling for this code block.',
    }),
  },
];

const PROPERTY_LINE_RULES: Record<string, { summary: string; rule?: string }> = {
  baseURL: {
    summary: 'Sets the main website address so tests can write short paths like page.goto("/cart").',
    rule: 'Read from process.env.BASE_URL ?? "http://localhost:3000" so the same tests work locally and in staging.',
  },
  trace: {
    summary: 'Turns on step-by-step Trace recording (screen snapshots, console logs, and network calls).',
    rule: 'Use "on-first-retry" so passing tests stay fast while retried failures record full details.',
  },
  screenshot: {
    summary: 'Controls when Playwright saves PNG failure pictures on its own.',
    rule: '"only-on-failure" keeps saved files light when tests pass.',
  },
  retries: {
    summary: 'Sets how many automatic extra tries run after a test fails.',
    rule: 'Keep retries at 0 on your laptop (to catch flaky tests early) and 1–2 on CI.',
  },
  workers: {
    summary: 'Sets how many separate worker browsers run test files at the same time.',
    rule: 'Each worker runs in its own space; give each worker its own test account using testInfo.parallelIndex.',
  },
  fullyParallel: {
    summary: 'Lets tests inside the same file run at the same time across workers.',
    rule: 'Turn this on only when each test uses its own data and never changes shared records.',
  },
  forbidOnly: {
    summary: 'Stops CI with an error if anyone left a .only debug flag in saved code.',
    rule: 'Standard setting: forbidOnly: !!process.env.CI',
  },
  reporter: {
    summary: 'Picks how test reports are saved (HTML page, terminal list, GitHub summary, XML).',
  },
  timeout: {
    summary: 'Changes the maximum wait time (in milliseconds) before a step fails.',
    rule: 'Timeouts are always milliseconds (5000 = 5 seconds).',
  },
  storageState: {
    summary: 'Loads saved cookies & login data from a JSON file so tests start already signed in.',
    rule: 'Create the JSON file once in a setup step instead of logging in through the UI before every test.',
  },
  headless: {
    summary: 'Runs the browser in the background without opening a visible window (true on CI).',
  },
  viewport: {
    summary: 'Sets fixed browser window width and height in pixels so layout & screenshot checks stay steady.',
  },
  use: {
    summary: 'Sets shared browser defaults used by every test in this config or project.',
    rule: 'All settings inside use: { ... } use a colon (:).',
  },
  projects: {
    summary: 'Lists which browsers, screen sizes, or login-setup steps your tests run on.',
  },
  testDir: {
    summary: 'Points Playwright to the main folder where your *.spec.ts test files live.',
  },
  testMatch: {
    summary: 'Picks which test file names belong to this project (like **/*.setup.ts).',
  },
  dependencies: {
    summary: 'Runs required setup steps (like signing in) BEFORE this project starts.',
  },
  ignoreHTTPSErrors: {
    summary: 'Allows local/staging HTTPS test sites even without a live SSL certificate.',
  },
  status: {
    summary: 'Sets or checks the numbered HTTP reply code (200 OK, 201 Created, 404, 500).',
  },
  json: {
    summary: 'Turns this object into a JSON API reply with Content-Type: application/json automatically.',
  },
  body: {
    summary: 'Gives raw text or file data to send back in an API mock or request.',
  },
  headers: {
    summary: 'Adds extra HTTP labels (like login tokens or Content-Type).',
  },
  data: {
    summary: 'Sends JSON or form data along with an API request.',
  },
  name: {
    summary: 'Sets the visible button/label name to find or names a config project.',
    rule: 'Always separate the key and text with a colon (:): { name: "Save" }.',
  },
  exact: {
    summary: 'Controls whether text must match word-for-word (true) or just part of the text (false).',
  },
  hasText: {
    summary: 'Narrows a list of elements down to only items showing this text.',
  },
  has: {
    summary: 'Narrows a list of outer containers down to only parents that hold a matching inner element.',
  },
};

function explainKeyValueLine(trimmed: string): { summary: string; rule?: string } | null {
  const colonIdx = trimmed.indexOf(':');
  if (colonIdx <= 0 || trimmed.endsWith(':')) return null;

  const rawKey = trimmed.slice(0, colonIdx).replace(/^readonly\s+/, '').trim();
  const cleanKey = rawKey.replace(/\?$/, '');
  const specific = PROPERTY_LINE_RULES[cleanKey];
  if (specific) return specific;

  return {
    summary: trimmed.endsWith('{')
      ? `Opens a nested configuration or object group named "${cleanKey}".`
      : `Sets property "${cleanKey}" using a colon (:) to separate name from value or TypeScript type.`,
    rule: 'Inside { ... } options objects or interfaces, always separate key and value with (:).',
  };
}

export function explainCodeLines(code: string): LineExplanation[] {
  const lines = code.split(/\r?\n/);
  const out: LineExplanation[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i];
    const trimmed = raw.trim();
    if (!trimmed || /^[}\]);]+$/.test(trimmed)) continue;

    const matched = LINE_RULES.find((r) => r.match(trimmed));
    if (matched) {
      const result = matched.explain(trimmed);
      out.push({
        lineNumber: i + 1,
        code: trimmed,
        summary: result.summary,
        rule: result.rule,
      });
      continue;
    }

    const kv = explainKeyValueLine(trimmed);
    if (kv) {
      out.push({
        lineNumber: i + 1,
        code: trimmed,
        summary: kv.summary,
        rule: kv.rule,
      });
    } else if (/[:{}()]/.test(trimmed)) {
      out.push({
        lineNumber: i + 1,
        code: trimmed,
        summary: explainMethodCall(trimmed),
      });
    }
  }

  return out;
}

const HTTP_STATUS_CODES = new Set(['200', '201', '204', '301', '302', '400', '401', '403', '404', '429', '500', '502', '503']);

function explainStringToken(cleaned: string, before: string): TokenGuide {
  const inner = cleaned.slice(1, -1);
  if (/\bfrom\s+$/.test(before)) {
    return {
      token: cleaned,
      category: 'Module / Package Path',
      meaning: `Points JavaScript to the library or local file where imported helpers live (${inner}).`,
      writingRule: "Always put module/file paths inside quotes; external packages have no './', local files start with './' or '../'.",
    };
  }
  if (/(?:test|describe|step|setup)\(\s*$/.test(before)) {
    return {
      token: cleaned,
      category: 'Test / Group Title String',
      meaning: `Human-readable label shown in Playwright HTML reports and VS Code Test Explorer ("${inner}").`,
      writingRule: 'Wrap human labels in matching quotes so JavaScript treats spaces and punctuation as display text.',
    };
  }
  if (inner.startsWith('http') || inner.startsWith('/') || inner.startsWith('**/')) {
    return {
      token: cleaned,
      category: 'URL / Route String',
      meaning: `Web address, short page path, or pattern that Playwright opens or watches (${inner}).`,
      writingRule: 'Short paths like "/login" add automatically onto your baseURL in playwright.config.ts.',
    };
  }
  if (/(?:By\.css|locator|frameLocator|querySelector)\(\s*$/.test(before) || /^\[[^\]\n]+\]$/.test(inner)) {
    return {
      token: cleaned,
      category: 'CSS Selector String',
      meaning: `CSS selector ("${inner}") used to match a matching element on the page.`,
      writingRule: 'Prefer Playwright user-facing locators (getByRole, getByLabel, getByTestId) over raw CSS strings when possible.',
    };
  }
  return {
    token: cleaned,
    category: 'Text Value (String)',
    meaning: `Exact plain text ("${inner}") — quotes tell JavaScript this is text, not a keyword or variable.`,
    writingRule: 'Match opening and closing quotes (\'...\' or "..."); use backticks (`...`) if inserting ${variables}.',
  };
}

function explainNumberToken(cleaned: string, before: string): TokenGuide {
  if (/timeout\s*:\s*$|waitForTimeout\(\s*$/.test(before)) {
    return {
      token: cleaned,
      category: 'Milliseconds Duration',
      meaning: `Wait budget of ${cleaned} milliseconds (${Number(cleaned) / 1000} seconds).`,
      writingRule: 'Timeouts in Playwright are always measured in milliseconds (1000 ms = 1 second).',
    };
  }
  if (HTTP_STATUS_CODES.has(cleaned) && /(?:status\s*:|toBe\s*\()\s*$/.test(before)) {
    return {
      token: cleaned,
      category: 'HTTP Status Code',
      meaning: `HTTP server response code ${cleaned} (2xx = success, 4xx = client/auth error, 5xx = server crash).`,
      writingRule: 'HTTP status codes are unquoted numbers so .toBe(200) compares numerically.',
    };
  }
  return {
    token: cleaned,
    category: 'Numeric Value',
    meaning: `Number ${cleaned} written without quotes so JavaScript can count, index, or compare numerically.`,
    writingRule: 'Do not wrap numbers in quotes when Playwright expects counts, timeouts, ports, or array indexes.',
  };
}

function explainIdentifierByContext(cleaned: string, before: string, after: string): TokenGuide {
  if (/^[A-Z]/.test(cleaned)) {
    return {
      token: cleaned,
      category: 'Class / Type Name (PascalCase)',
      meaning: `Developer-defined blueprint or TypeScript type name (${cleaned}) using UpperCamelCase.`,
      writingRule: 'Capitalize class, component, and TypeScript interface names (like LoginPage or UserForm).',
    };
  }
  if (/\b(?:const|let|var)\s+$/.test(before)) {
    return {
      token: cleaned,
      category: 'Variable Name You Chose',
      meaning: `Custom label "${cleaned}" saving the value on the right of = so later lines can reuse it cleanly.`,
      writingRule: 'Use camelCase names describing what it holds (saveBtn, orderId); you pick any descriptive name.',
    };
  }
  if (before.endsWith('.')) {
    const isCall = /^\s*\(/.test(after);
    return {
      token: cleaned,
      category: isCall ? 'Object Method Call' : 'Object Property Access',
      meaning: isCall
        ? `Calls the "${cleaned}()" helper action attached to the object on the left of the dot (.).`
        : `Reads the "${cleaned}" property stored inside the object on the left of the dot (.).`,
      writingRule: isCall
        ? 'Keep parentheses () at the end to execute it (and await it if it runs browser/async steps).'
        : 'Read properties with a dot (obj.field) without parentheses.',
    };
  }
  if (/\b(?:const|let)\s+\{[^}\n]*:\s*$/.test(before)) {
    return {
      token: cleaned,
      category: 'Destructured Alias Name',
      meaning: `Renames the extracted property from the left of (:) into the new local variable "${cleaned}".`,
      writingRule: 'In destructuring { originalKey: newName }, originalKey is read and newName becomes your variable.',
    };
  }
  if (/^\s*:/.test(after)) {
    return {
      token: cleaned,
      category: 'Option / Property Key',
      meaning: `Labels one setting or field named "${cleaned}" inside curly braces { ... } or an interface.`,
      writingRule: 'Separate property names from values or TS types using a colon (:), never =.',
    };
  }
  if (/^\s*\(/.test(after)) {
    return {
      token: cleaned,
      category: 'Helper Function Call',
      meaning: `Runs the custom function "${cleaned}" defined in your project or imported helper.`,
      writingRule: 'Pass arguments inside (...) and put await in front if the helper performs browser steps.',
    };
  }
  if (/(?:\(\s*\{[^}]*|\(\s*|,\s*)$/.test(before) && /^(?:\s*[,}]|\s*:)/.test(after)) {
    return {
      token: cleaned,
      category: 'Function Parameter / Fixture',
      meaning: `Input nickname "${cleaned}" handed into this function or callback so the lines inside can use it.`,
      writingRule: 'Parameters inside (...) work only within that function’s { ... } block.',
    };
  }
  return {
    token: cleaned,
    category: 'Variable / Identifier',
    meaning: `Refers to "${cleaned}", a variable, parameter, or helper declared earlier in this snippet or file.`,
    writingRule: 'Variable names are case-sensitive and must be declared with const/let or as a function parameter first.',
  };
}

export function getTokenGuide(
  rawToken: string,
  sourceCode = '',
  offset = -1,
): TokenGuide | null {
  const cleaned = rawToken.trim();
  if (!cleaned) return null;

  if (TOKEN_GUIDES[cleaned]) {
    return TOKEN_GUIDES[cleaned];
  }
  if (/^\/.*\/[gimsuy]*$/.test(cleaned)) {
    return {
      token: cleaned,
      category: 'Regex Pattern',
      meaning: 'Matches flexible text patterns instead of a rigid exact string.',
      writingRule: 'Wrap pattern in /.../ and append i at the end to ignore uppercase/lowercase.',
    };
  }
  if (/^`[\s\S]*`$/.test(cleaned)) {
    return {
      token: cleaned,
      category: 'Template String',
      meaning: 'Builds dynamic text by inserting variables cleanly with ${...}.',
      writingRule: 'Always use backticks (`), never single or double quotes, when ${...} is inside.',
    };
  }

  const hasSpan = offset >= 0 && sourceCode.length >= offset + rawToken.length;
  const before = hasSpan ? sourceCode.slice(Math.max(0, offset - 40), offset) : '';
  const after = hasSpan
    ? sourceCode.slice(offset + rawToken.length, Math.min(sourceCode.length, offset + rawToken.length + 24))
    : '';

  if (
    (cleaned.startsWith("'") && cleaned.endsWith("'")) ||
    (cleaned.startsWith('"') && cleaned.endsWith('"'))
  ) {
    return explainStringToken(cleaned, before);
  }
  if (/^\d+(?:\.\d+)?$/.test(cleaned)) {
    return explainNumberToken(cleaned, before);
  }
  if (/^[A-Za-z_$][\w$]*$/.test(cleaned)) {
    return explainIdentifierByContext(cleaned, before, after);
  }
  return null;
}
