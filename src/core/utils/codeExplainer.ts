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
    category: 'Keyword · Async Flow',
    meaning: 'Marks a function as asynchronous so it is allowed to pause and wait for browser steps.',
    writingRule: 'Put async right before ({ page }) => or function name whenever await is used inside.',
    mistake: 'Using await without async throws a SyntaxError.',
  },
  await: {
    token: 'await',
    category: 'Keyword · Async Flow',
    meaning: 'Pauses at this line until the Playwright browser step or assertion completes.',
    writingRule: 'Use await on actions (goto, click, fill) and web assertions (expect). Never await locator creation.',
    mistake: 'Forgetting await before expect() lets the test finish before the check completes.',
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
    meaning: 'Shares a class, helper, or fixture so other test files can import it.',
    writingRule: 'Put export before class/function/const definitions meant for reuse.',
  },
  from: {
    token: 'from',
    category: 'Keyword · Module',
    meaning: 'Specifies the package name or file path where imported tools live.',
    writingRule: "Packages use '@playwright/test'; local files start with './' or '../'.",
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
    category: 'OOP · Setup',
    meaning: 'Runs automatically once when new YourPage(page) builds a Page Object instance.',
    writingRule: 'Initialize reusable Locator properties inside constructor(private readonly page: Page).',
  },
  this: {
    token: 'this',
    category: 'OOP · Self Reference',
    meaning: 'Refers to the current Page Object instance (its own saved page tab or locators).',
    writingRule: 'Use this.page or this.saveBtn inside class methods.',
  },
  new: {
    token: 'new',
    category: 'Keyword · Instance',
    meaning: 'Creates a fresh working copy (instance) from a class blueprint like LoginPage.',
    writingRule: 'Pass constructor arguments in parentheses: const login = new LoginPage(page);',
  },
  extends: {
    token: 'extends',
    category: 'OOP · Inheritance',
    meaning: 'Lets one class inherit properties and helper methods from a BasePage parent class.',
    writingRule: 'Call super(page) first inside the child class constructor when using extends.',
  },
  return: {
    token: 'return',
    category: 'Keyword · Output',
    meaning: 'Sends a computed value back from a helper function or callback.',
    writingRule: 'Execution stops at return — lines below it in the same block will not run.',
  },
  if: {
    token: 'if',
    category: 'Control Flow',
    meaning: 'Runs the steps inside { ... } only when the condition inside ( ... ) evaluates to true.',
    writingRule: 'Keep tests deterministic — prefer controlled test data over random if branches.',
  },
  else: {
    token: 'else',
    category: 'Control Flow',
    meaning: 'Runs fallback steps when the preceding if (...) condition is false.',
    writingRule: 'Keep conditional UI cleanup rare and isolated in dedicated helpers.',
  },
  for: {
    token: 'for',
    category: 'Control Flow · Loop',
    meaning: 'Repeats the steps inside { ... } across a list or counter range.',
    writingRule: 'Prefer for (const item of items) when running sequential await steps per item.',
  },
  of: {
    token: 'of',
    category: 'Loop Operator',
    meaning: 'Iterates directly over each element value in an array (e.g. for (const row of rows)).',
    writingRule: 'Use for...of for arrays/lists; do not confuse with for...in (object keys).',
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
    meaning: 'Stops execution immediately and raises a custom Error so CI reports a clear failure.',
    writingRule: "Throw descriptive errors: throw new Error('Missing AUTH_TOKEN');",
  },

  // ── Operators & Booleans ──
  '=>': {
    token: '=>',
    category: 'Syntax · Arrow Function',
    meaning: 'Defines an inline callback ("take left inputs => execute right steps").',
    writingRule: 'Parameters go in ( ) on the left; steps go in { } (or direct expression) on the right.',
    mistake: 'Confusing => (arrow function) with >= (greater than or equal to).',
  },
  '===': {
    token: '===',
    category: 'Operator · Strict Equality',
    meaning: 'Asks whether left and right have the exact same value AND type (true/false).',
    writingRule: 'Always use === instead of == so JavaScript never surprises you with type coercion.',
    mistake: 'Writing single = inside if (...) assigns a value instead of comparing.',
  },
  '!==': {
    token: '!==',
    category: 'Operator · Strict Inequality',
    meaning: 'Asks whether left and right are NOT equal in value or type.',
    writingRule: 'Prefer !== over != for reliable comparisons.',
  },
  '...': {
    token: '...',
    category: 'Operator · Spread / Rest',
    meaning: 'Unpacks all properties from an object or array into a new one (used in devices presets).',
    writingRule: "Copy preset settings cleanly: use: { ...devices['Desktop Chrome'] }",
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
    category: 'Boolean Constant',
    meaning: 'Logical Yes / Enabled switch value.',
    writingRule: 'Write lowercase true without quotes; "true" in quotes is plain text.',
  },
  false: {
    token: 'false',
    category: 'Boolean Constant',
    meaning: 'Logical No / Disabled switch value.',
    writingRule: 'Write lowercase false without quotes.',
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
    meaning: 'Represents a strict true or false flag.',
    writingRule: 'Boolean settings in options use true / false with no quotes.',
  },
  void: {
    token: 'void',
    category: 'TypeScript Return Type',
    meaning: 'Means an action function performs steps without returning a value.',
    writingRule: 'Async Page Object actions return Promise<void>.',
  },
  Promise: {
    token: 'Promise',
    category: 'Async Container Type',
    meaning: 'Represents a future result from an async step that finishes once awaited.',
    writingRule: 'Put await before a Promise to unwrap its real value (e.g. Response or string).',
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
    meaning: 'TypeScript type for an isolated browser session with independent cookies/storage.',
    writingRule: 'Use context fixtures when verifying multi-user or multi-tab flows.',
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
    meaning: 'Runs setup steps (navigation, seeding, login) automatically before each test.',
    writingRule: 'Accepts async ({ page }) => { ... } to keep tests DRY.',
  },
  afterEach: {
    token: 'afterEach',
    category: 'Playwright Hook',
    meaning: 'Runs cleanup automatically after every test finishes (even on failure).',
    writingRule: 'Use afterEach to tear down temporary data created during a test.',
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
    category: 'Playwright Fixtures',
    meaning: 'Creates custom reusable test fixtures (like loggedInPage or apiClient) on top of base test.',
    writingRule: 'Call await use(value) inside each fixture definition to hand the fixture to tests.',
  },
  use: {
    token: 'use',
    category: 'Playwright Config / Fixture',
    meaning: 'Sets default options (baseURL, storageState) OR yields a custom fixture value to a test.',
    writingRule: 'In fixtures, code before await use(val) is setup; code after is automatic teardown.',
  },
  defineConfig: {
    token: 'defineConfig',
    category: 'Playwright Config',
    meaning: 'Wraps your config object to unlock full TypeScript autocomplete and validation.',
    writingRule: 'Export from playwright.config.ts at the root of your project.',
  },
  page: {
    token: 'page',
    category: 'Playwright Fixture',
    meaning: 'Represents a single open browser tab where your test navigates, clicks, types, and checks UI.',
    writingRule: 'Destructure with curly braces: async ({ page }) => { ... }',
    mistake: 'Omitting { } around page gives you the whole fixtures container object instead.',
  },
  context: {
    token: 'context',
    category: 'Playwright Fixture',
    meaning: 'An isolated browser profile holding cookies, localStorage, and permissions (like incognito).',
    writingRule: 'Call context.newPage() for multi-tab flows or context.storageState() to save auth.',
  },
  browser: {
    token: 'browser',
    category: 'Playwright Fixture',
    meaning: 'The running browser engine shared across tests in a worker.',
    writingRule: 'Call await browser.newContext() to create a second isolated user session.',
  },
  request: {
    token: 'request',
    category: 'Playwright Fixture',
    meaning: 'Built-in HTTP client sharing cookies/config so tests can seed data or test APIs directly.',
    writingRule: 'Use await request.post(...) in setup instead of clicking through slow UI forms.',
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
    meaning: 'Intercepts matching browser network requests so your test can mock, modify, or abort them.',
    writingRule: "Register await page.route('**/api/...', handler) BEFORE triggering the click/goto.",
  },
  fulfill: {
    token: 'fulfill',
    category: 'Playwright Network',
    meaning: 'Replies to an intercepted request with fake/stubbed JSON status and body immediately.',
    writingRule: 'Always await route.fulfill({ status: 200, json: { ... } });',
  },
  waitForResponse: {
    token: 'waitForResponse',
    category: 'Playwright Sync',
    meaning: 'Waits for a real network response matching a URL or predicate.',
    writingRule: 'Start the listener promise BEFORE clicking, inside Promise.all([page.waitForResponse(...), btn.click()]).',
  },
  waitForEvent: {
    token: 'waitForEvent',
    category: 'Playwright Sync',
    meaning: 'Waits for a browser event (popup tab, download, console, dialog) without race conditions.',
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
    category: 'Teardown',
    meaning: 'Closes a manually opened browser page or context to free memory.',
    writingRule: 'Test fixtures close default { page } automatically; only close custom contexts you opened.',
  },

  // ── Assertions & Helpers ──
  expect: {
    token: 'expect',
    category: 'Playwright Assertion',
    meaning: 'Verifies an element state or value. Web matchers auto-retry until timeout!',
    writingRule: 'Write await expect(locator).toBeVisible() so Playwright retries automatically.',
    mistake: 'Forgetting await in front of web assertions turns auto-wait checks into flaky races.',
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
    category: 'Value Matcher',
    meaning: 'Checks exact strict equality (===) on a plain number, boolean, string, or status code.',
    writingRule: 'Plain value checks like expect(status).toBe(200) are synchronous (no await needed on expect).',
  },
  toBeGreaterThan: {
    token: 'toBeGreaterThan',
    category: 'Value Matcher',
    meaning: 'Verifies a numeric result is strictly larger than the expected number.',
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
    meaning: 'Sends an HTTP POST request via request.post(url, { data }) to create resources or login.',
    writingRule: 'Use { data: { ... } } with a colon (:) to pass JSON request payloads.',
  },
  get: {
    token: 'get',
    category: 'API Request Method',
    meaning: 'Sends an HTTP GET request via request.get(url) to fetch API state quickly.',
    writingRule: 'Check response status with expect(res.ok()).toBe(true) or expect(res.status()).toBe(200).',
  },
  json: {
    token: 'json',
    category: 'Response Parser',
    meaning: 'Parses an HTTP response body text into a usable JavaScript object.',
    writingRule: 'Always await res.json() because reading the response stream is asynchronous.',
  },
  stringify: {
    token: 'stringify',
    category: 'JSON Serializer',
    meaning: 'Converts a JavaScript object into a JSON string (e.g. for mock route bodies).',
    writingRule: 'In Playwright route.fulfill({ json: obj }), passing json skips manual JSON.stringify.',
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
    meaning: 'Maximum wait time in milliseconds for one action or assertion before failing.',
    writingRule: 'Override only on genuinely slow steps: await expect(banner).toBeVisible({ timeout: 10000 }).',
  },
  retries: {
    token: 'retries',
    category: 'Playwright Config Key',
    meaning: 'How many extra times Playwright re-runs a failed test in CI before marking it failed.',
    writingRule: 'Typical config: retries: process.env.CI ? 2 : 0 (retry on CI, fail fast locally).',
  },
  workers: {
    token: 'workers',
    category: 'Playwright Config Key',
    meaning: 'Number of parallel OS browser worker processes running tests simultaneously.',
    writingRule: 'Each worker gets isolated browser contexts; isolate shared user accounts per workerIndex.',
  },
  fullyParallel: {
    token: 'fullyParallel',
    category: 'Playwright Config Key',
    meaning: 'Lets even tests inside the SAME file run concurrently across workers instead of sequentially.',
    writingRule: 'Enable fullyParallel: true only once every test uses isolated data with no shared state.',
  },
  forbidOnly: {
    token: 'forbidOnly',
    category: 'Playwright Config Guard',
    meaning: 'Fails CI immediately if someone accidentally left test.only() committed in source code.',
    writingRule: 'Standard CI guard: forbidOnly: !!process.env.CI',
  },
  reporter: {
    token: 'reporter',
    category: 'Playwright Config Key',
    meaning: 'Chooses how test output is generated (html report, list terminal log, github, junit XML).',
    writingRule: "Combine terminal + visual reports: reporter: [['list'], ['html']]",
  },
  baseURL: {
    token: 'baseURL',
    category: 'Playwright Config Key',
    meaning: 'Root website URL prepended to relative paths passed to page.goto("/cart") and request.get(...).',
    writingRule: "Set baseURL inside use: { baseURL: process.env.BASE_URL ?? 'http://localhost:3000' }.",
  },
  trace: {
    token: 'trace',
    category: 'Playwright Config Key',
    meaning: 'Controls recording time-travel DOM snapshots, console logs, and network waterfalls.',
    writingRule: "Best CI balance: trace: 'on-first-retry' (saves CI storage unless a test retries).",
  },
  screenshot: {
    token: 'screenshot',
    category: 'Playwright Config Key',
    meaning: 'Captures PNG failure snapshots automatically into test-results/ and HTML reports.',
    writingRule: "Use screenshot: 'only-on-failure' to keep fast passes lightweight.",
  },
  projects: {
    token: 'projects',
    category: 'Playwright Config Key',
    meaning: 'Defines browser matrices, viewports, or setup dependency stages (e.g. Chromium + auth setup).',
    writingRule: 'Each object in projects: [...] can override name, testMatch, dependencies, and use.',
  },
  data: {
    token: 'data',
    category: 'API Option Key',
    meaning: 'Sends an HTTP request JSON/form payload body inside request.post() or request.put().',
    writingRule: "await request.post('/api/orders', { data: { sku: 'A1', qty: 1 } });",
  },
  status: {
    token: 'status',
    category: 'HTTP Status / Property',
    meaning: 'Numeric HTTP status code (200 OK, 201 Created, 404 Not Found) on responses or mock fulfills.',
    writingRule: 'Check with expect(res.status()).toBe(200) or mock with route.fulfill({ status: 500 }).',
  },
  body: {
    token: 'body',
    category: 'HTTP Payload Key',
    meaning: 'Raw string or Buffer response body inside route.fulfill({ status: 200, body: ... }).',
    writingRule: 'When returning JSON objects directly, prefer { json: payload } instead of body + JSON.stringify.',
  },
  headers: {
    token: 'headers',
    category: 'HTTP Headers Key',
    meaning: 'Key-value HTTP metadata (Authorization tokens, Content-Type) sent on requests or mocks.',
    writingRule: "headers: { Authorization: `Bearer ${token}` }",
  },
  // ── Node, CI & Test Tooling ──
  process: {
    token: 'process',
    category: 'Node.js Runtime',
    meaning: 'Node’s built-in global object representing the running test runner process and OS environment.',
    writingRule: 'Access secrets and CI switches via process.env.VAR_NAME instead of hardcoding secrets.',
  },
  env: {
    token: 'env',
    category: 'Environment Variables',
    meaning: 'Key-value dictionary of OS / CI environment settings loaded into Node.',
    writingRule: "Read variables safely with a fallback: process.env.BASE_URL ?? 'http://localhost:3000'.",
  },
  CI: {
    token: 'CI',
    category: 'CI Environment Flag',
    meaning: 'Automatically set by GitHub Actions, GitLab, Jenkins, etc. when running in automation pipelines.',
    writingRule: 'Use !!process.env.CI to apply stricter CI rules like workers: 2, retries: 2, and forbidOnly.',
  },
  devices: {
    token: 'devices',
    category: 'Playwright Presets',
    meaning: 'Built-in catalog of device profiles (viewport, userAgent, touch, scale) like Desktop Chrome or iPhone 15.',
    writingRule: "Spread preset fields into project config: use: { ...devices['Desktop Chrome'] }",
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
    category: 'Playwright Project Hook',
    meaning: 'Aliased test function used in *.setup.ts files to authenticate or seed state once before test projects run.',
    writingRule: "Rename base test clearly: import { test as setup } from '@playwright/test';",
  },
  mount: {
    token: 'mount',
    category: 'Playwright CT API',
    meaning: 'Renders an isolated UI component (<Button />) directly inside a real browser in Component Testing.',
    writingRule: 'await mount(<Button label="Save" />) returns a normal Playwright Locator.',
  },
  evaluateAll: {
    token: 'evaluateAll',
    category: 'Playwright Inspection',
    meaning: 'Runs a JavaScript callback inside the browser passing ALL matched DOM elements at once.',
    writingRule: 'Prefer built-in locator assertions when verifying text/count rather than DOM scripts.',
  },
  addInitScript: {
    token: 'addInitScript',
    category: 'Playwright Browser Hook',
    meaning: 'Injects JavaScript to execute BEFORE the webpage’s own scripts run (great for seeding localStorage or tokens).',
    writingRule: 'Register await page.addInitScript(...) BEFORE calling page.goto().',
  },
  clock: {
    token: 'clock',
    category: 'Playwright Time Control',
    meaning: 'Controls browser timers and Date.now() deterministically (freeze clocks, fast-forward countdowns).',
    writingRule: 'Call await page.clock.install() BEFORE goto(), then fastForward() or setFixedTime().',
  },
  // ── Additional Matchers, Methods & Operators ──
  toBeTruthy: {
    token: 'toBeTruthy',
    category: 'Value Matcher',
    meaning: 'Verifies a synchronous JS value is truthy (not false, 0, "", null, undefined).',
    writingRule: 'Wait for API response flags cleanly: expect(response.ok()).toBeTruthy();',
  },
  toBeDefined: {
    token: 'toBeDefined',
    category: 'Value Matcher',
    meaning: 'Checks that an API property or variable exists and is not undefined.',
    writingRule: 'expect(order.orderId).toBeDefined();',
  },
  toHaveProperty: {
    token: 'toHaveProperty',
    category: 'Object Matcher',
    meaning: 'Verifies a returned JSON object contains a given field name (and optionally its exact value).',
    writingRule: "expect(products[0]).toHaveProperty('price');",
  },
  toMatchObject: {
    token: 'toMatchObject',
    category: 'Object Matcher',
    meaning: 'Checks that an object contains at least these matching properties (ignoring extra fields like timestamps).',
    writingRule: "expect(order).toMatchObject({ status: 'pending' });",
  },
  toEqual: {
    token: 'toEqual',
    category: 'Value Matcher',
    meaning: 'Deeply compares two arrays or objects field-by-field instead of checking object reference.',
    writingRule: 'Use toEqual() for arrays/objects; use toBe() for primitive numbers, strings, and booleans.',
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
    category: 'JS Runtime Type Check',
    meaning: "Returns a string naming a value's primitive type ('string', 'number', 'boolean', 'object').",
    writingRule: "expect(typeof product.price).toBe('number');",
  },
  keyof: {
    token: 'keyof',
    category: 'TypeScript Operator',
    meaning: 'Extracts all allowed property names of a TypeScript interface as a safe union.',
    writingRule: 'Helps reusable helpers require valid field names only.',
  },
  as: {
    token: 'as',
    category: 'TypeScript Alias / Cast',
    meaning: 'Renames an import (test as setup) or tells TypeScript what specific type an expression has.',
    writingRule: 'Avoid unsafe type casts; prefer proper return types or runtime checks first.',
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
    category: 'Playwright Locator Composition',
    meaning: 'Combines two locators so an element must match BOTH locators simultaneously.',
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
    meaning: 'Uploads one or multiple files directly to an <input type="file"> element without OS dialog popups.',
    writingRule: "await page.getByLabel('Avatar').setInputFiles('fixtures/avatar.png');",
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
    category: 'Event Listener',
    meaning: 'Listens for a browser event only ONE time, then removes the listener automatically.',
    writingRule: "Prefer page.once('dialog', ...) over page.on(...) when handling one popup per test.",
  },
  on: {
    token: 'on',
    category: 'Event Listener',
    meaning: 'Subscribes continuously to browser events like console errors, pageerror, or failed responses.',
    writingRule: "Collect runtime errors cleanly: page.on('pageerror', (err) => errors.push(err.message));",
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
    category: 'Locator Explicit Wait',
    meaning: 'Explicitly waits for a locator to reach attached, visible, detached, or hidden state.',
    writingRule: "Usually omit it and write await expect(locator).toBeVisible() so failures report rich diffs.",
  },
  // ── Network, Mocking & WebSockets ──
  abort: {
    token: 'abort',
    category: 'Playwright Route Action',
    meaning: 'Blocks a matching network request completely (simulating offline errors or blocking third-party trackers).',
    writingRule: "await page.route('**/*.analytics.js', (r) => r.abort());",
  },
  continue: {
    token: 'continue',
    category: 'Playwright Route Action',
    meaning: 'Forwards an intercepted request to the real backend, optionally overriding headers or POST payload.',
    writingRule: 'Call await route.continue() if you only inspect or patch requests instead of mocking them.',
  },
  fetch: {
    token: 'fetch',
    category: 'Playwright Route Action',
    meaning: 'Executes the real backend call from inside route.handler so your test can tweak parts of real JSON.',
    writingRule: 'const res = await route.fetch(); const body = await res.json(); await route.fulfill({ response: res, json: ... });',
  },
  routeFromHAR: {
    token: 'routeFromHAR',
    category: 'Playwright HAR Replay',
    meaning: 'Replays (or records with { update: true }) full HTTP Archive traffic offline for deterministic API mocking.',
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
    meaning: 'Intercepts live WebSocket connections so tests can inspect or push deterministic real-time messages.',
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
    meaning: 'Installs virtual time/timer overrides before loading the page so countdowns run under test control.',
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
    category: 'Responsive Testing',
    meaning: 'Returns the current { width, height } of the open browser viewport.',
    writingRule: 'Returns null if no viewport preset is configured.',
  },
  boundingBox: {
    token: 'boundingBox',
    category: 'Layout Measurement',
    meaning: 'Returns an element’s rendered { x, y, width, height } pixel rectangle on screen.',
    writingRule: 'Use boundingBox() to verify zero overlap, alignment, or responsive layout sizing.',
  },
  scrollIntoViewIfNeeded: {
    token: 'scrollIntoViewIfNeeded',
    category: 'Playwright Scroll',
    meaning: 'Scrolls the element into the visible viewport only when it is currently off-screen.',
    writingRule: 'Click/fill already auto-scroll; call scrollIntoViewIfNeeded() before custom screenshots/hovers.',
  },
  pressSequentially: {
    token: 'pressSequentially',
    category: 'Playwright Keyboard',
    meaning: 'Types text one character at a time firing keydown/keyup events (for autocomplete or OTP inputs).',
    writingRule: 'Use fast fill() for normal fields; use pressSequentially() only when keystroke events matter.',
  },
  waitForFunction: {
    token: 'waitForFunction',
    category: 'DOM Condition Wait',
    meaning: 'Polls a browser-side JS condition until it returns a truthy value (e.g. all <img> elements loaded).',
    writingRule: 'Keep the predicate pure: await page.waitForFunction(() => document.fonts.status === "loaded");',
  },
  addStyleTag: {
    token: 'addStyleTag',
    category: 'Visual Stabilization',
    meaning: 'Injects CSS into the page (e.g. disabling animations/carets before taking visual snapshots).',
    writingRule: 'Use animations: "disabled" option in toHaveScreenshot() first before custom CSS hacks.',
  },
  pause: {
    token: 'pause',
    category: 'Debugger Breakpoint',
    meaning: 'Pauses local Playwright execution and opens Playwright Inspector to step line-by-line.',
    writingRule: 'Remove await page.pause() before committing so CI builds never hang.',
  },
  configure: {
    token: 'configure',
    category: 'Playwright Suite Mode',
    meaning: "Configures execution mode for a describe block (such as { mode: 'parallel' } or { mode: 'serial' }).",
    writingRule: "test.describe.configure({ mode: 'parallel' });",
  },
  info: {
    token: 'info',
    category: 'Test Metadata',
    meaning: 'Returns the live TestInfo object containing parallelIndex, retry count, and attach() helper.',
    writingRule: 'Access via test.info() inside helpers or via the 2nd test(..., (fixtures, testInfo) => ...) param.',
  },
  attach: {
    token: 'attach',
    category: 'Test Reporting',
    meaning: 'Attaches custom logs, JSON responses, or screenshots straight into the HTML report & trace.',
    writingRule: "await testInfo.attach('api-payload', { body: jsonStr, contentType: 'application/json' });",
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
    category: 'Teardown',
    meaning: 'Closes a manually created APIRequestContext so sockets and memory are freed cleanly.',
    writingRule: 'Call await apiContext.dispose() in afterAll() teardown.',
  },
  any: {
    token: 'any',
    category: 'Asymmetric Matcher',
    meaning: 'Matches ANY value of a given constructor type (expect.any(Number) or expect.any(String)).',
    writingRule: 'Ideal for dynamic IDs or timestamps inside expect(obj).toMatchObject({ id: expect.any(String) }).',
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
    category: 'Array Loop',
    meaning: 'Runs a synchronous callback once per array item.',
    writingRule: 'NEVER put await inside Array.forEach() — use a standard for (const x of list) loop instead!',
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
    category: 'Array Mutation',
    meaning: 'Appends one or more items onto the end of an array (works on const arrays too!).',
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
    category: 'Playwright Electron / Browser',
    meaning: 'Starts a browser or Electron desktop app instance programmatically.',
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
    category: 'Instant Boolean Check',
    meaning: 'Checks right now (once, WITHOUT retrying) if the element is visible.',
    writingRule: 'Prefer await expect(loc).toBeVisible() for assertions so auto-retry works.',
  },
  isDisabled: {
    token: 'isDisabled',
    category: 'Instant Boolean Check',
    meaning: 'Returns true right now if the control is disabled.',
    writingRule: 'Prefer await expect(loc).toBeDisabled() in assertions so transient states retry.',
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
    category: 'Numeric Matcher',
    meaning: 'Verifies a number is >= the minimum threshold.',
    writingRule: 'expect(box.width).toBeGreaterThanOrEqual(44);',
  },
  toBeLessThan: {
    token: 'toBeLessThan',
    category: 'Numeric Matcher',
    meaning: 'Verifies a number (e.g. timing or CLS/layout width) stays strictly below a ceiling.',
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
    category: 'Control Flow',
    meaning: 'Matches one expression cleanly against multiple exact case branches.',
    writingRule: 'End each case branch with break or return so execution does not fall through.',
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
    meaning: 'Skips executing this test cleanly (can also take a runtime condition like test.skip(isMobile)).',
    writingRule: "Add a short reason or ticket link whenever skipping: test.skip(browserName === 'webkit', 'Reason').",
  },
  fixme: {
    token: 'fixme',
    category: 'Playwright Modifier',
    meaning: 'Marks a known broken test as skipped until the underlying bug or environment issue is fixed.',
    writingRule: 'Prefer test.fixme() with a tracked issue over deleting flaky coverage completely.',
  },
  slow: {
    token: 'slow',
    category: 'Playwright Timeout Modifier',
    meaning: 'Triples the default test timeout for heavy flows (e.g. file imports or large reports).',
    writingRule: 'Call test.slow() at the top of the test instead of adding manual sleeps.',
  },
  Record: {
    token: 'Record',
    category: 'TypeScript Utility Generic',
    meaning: 'Describes a dictionary object mapping string keys to typed values (e.g. Record<string, string>).',
    writingRule: 'Write angle brackets <KeyType, ValueType> after Record to type key-value maps safely.',
  },
  Array: {
    token: 'Array',
    category: 'TypeScript Generic List',
    meaning: 'Represents a typed ordered list (Array<string> is equivalent to string[]).',
    writingRule: 'Both string[] and Array<string> work cleanly in TypeScript.',
  },
  Partial: {
    token: 'Partial',
    category: 'TypeScript Utility Generic',
    meaning: 'Makes every property inside an interface optional (great for reusable test data builders/factories).',
    writingRule: 'function buildUser(overrides: Partial<User> = {}) { return { ...defaults, ...overrides }; }',
  },
  APIRequestContext: {
    token: 'APIRequestContext',
    category: 'TypeScript · Playwright API',
    meaning: 'TypeScript type for Playwright’s request HTTP client fixture.',
    writingRule: "Import with type: import { type APIRequestContext } from '@playwright/test';",
  },
  APIResponse: {
    token: 'APIResponse',
    category: 'TypeScript · Playwright API',
    meaning: 'TypeScript type for HTTP responses returned by await request.get/post().',
    writingRule: 'Gives autocomplete for res.status(), res.ok(), res.json(), and res.headers().',
  },
  Route: {
    token: 'Route',
    category: 'TypeScript · Playwright Network',
    meaning: 'TypeScript type for an intercepted network request passed into page.route() handlers.',
    writingRule: 'Gives autocomplete for route.fulfill(), route.continue(), route.abort(), and route.request().',
  },
};

const METHOD_SUMMARY_RULES: readonly (readonly [RegExp, string])[] = [
  [/\.goto\(/, 'Navigates the browser tab to this URL and waits until load completes.'],
  [/\.click\(/, 'Auto-waits until the element is visible, stable, enabled, and unobstructed, then clicks it.'],
  [/\.fill\(/, 'Clears the input box first, then fills it cleanly with the given value.'],
  [/\.press\(/, 'Dispatches a keyboard key press (like Enter or Escape) on the focused target.'],
  [/\.check\(/, 'Checks the checkbox/radio only if it is not already checked.'],
  [/\.selectOption\(/, 'Selects the matching <select> dropdown option by value or label.'],
  [/\.hover\(/, 'Moves the mouse over the element so hover menus or tooltips appear.'],
  [/\.route\(/, 'Registers a network interceptor before requests fire so responses can be mocked or inspected.'],
  [/\.routeFromHAR\(/, 'Replays (or updates) captured network traffic from a HAR archive file cleanly.'],
  [/\.setOffline\(/, 'Toggles browser context network connectivity offline or online.'],
  [/\.routeWebSocket\(/, 'Intercepts WebSocket frames so real-time updates can be tested deterministically.'],
  [/\.fulfill\(/, 'Sends a custom/mock HTTP response back to the browser immediately.'],
  [/\.continue\(/, 'Forwards the intercepted network request to the real server cleanly.'],
  [/\.abort\(/, 'Blocks the matching network request immediately.'],
  [/\.fetch\(/, 'Fetches the real server response from inside a route interceptor so you can patch it.'],
  [/\.waitForResponse\(/, 'Waits until a matching API network response completes.'],
  [/\.waitForEvent\(/, 'Waits for a browser event (popup window, download, dialog) to occur.'],
  [/\.waitForURL\(/, 'Waits until the tab navigates to a matching URL.'],
  [/\.waitForLoadState\(/, 'Waits for the page DOM load state to finish.'],
  [/\.waitForTimeout\(/, 'Hard fixed sleep delay (avoid in real tests — replace with auto-retrying expect()!).'],
  [/\.frameLocator\(|\.contentFrame\(/, 'Scopes locators inside an embedded <iframe> cleanly without global switching.'],
  [/\.setInputFiles\(|\.setFiles\(/, 'Uploads files programmatically to an <input type="file"> or file chooser without OS popups.'],
  [/\.(?:accept|dismiss)\(/, 'Responds OK or Cancel to an alert/confirm/prompt browser dialog.'],
  [/\.setViewportSize\(/, 'Resizes the browser viewport to test mobile/tablet responsive layouts.'],
  [/\.scrollIntoViewIfNeeded\(/, 'Scrolls the target element into view only if it is currently outside the viewport.'],
  [/\.pressSequentially\(/, 'Types characters one by one firing real keyboard keystrokes.'],
  [/\.waitForFunction\(/, 'Polls a browser JS predicate until it returns truthy.'],
  [/\.addInitScript\(/, 'Registers a browser script to run before the page’s own JavaScript executes.'],
  [/\.clock\./, 'Controls virtual browser time deterministically for timer/date assertions.'],
  [/\.evaluate\(/, 'Executes JavaScript directly inside the live browser page DOM.'],
  [/\.analyze\(/, 'Runs automated Axe accessibility violation scans across the current page DOM.'],
  [/\.launch\(|\.firstWindow\(/, 'Launches the desktop/Electron app or grabs its main BrowserWindow page.'],
  [/\.configure\(/, 'Sets parallel/serial execution mode or retries for this describe test group.'],
  [/\.(?:on|once)\(/, 'Attaches a runtime listener for page errors, console logs, popups, or dialogs.'],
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
  ['.toBeVisible(', 'is painted & visible on screen (auto-retrying).', 'Put await before expect(...) so Playwright retries until timeout.'],
  ['.toBeHidden(', 'disappears or is hidden from the page (auto-retrying).', 'Wait for spinners/modals cleanly with await expect(...).toBeHidden().'],
  ['.toHaveText(', 'exact visible text matches what you expect (auto-retrying).', 'Use /text/i regex for resilient case-insensitive checks.'],
  ['.toContainText(', 'visible text includes the expected substring (auto-retrying).', 'More resilient than exact toHaveText when surrounding labels exist.'],
  ['.toHaveURL(', 'browser tab moved to the expected URL (auto-retrying).', 'Use a regex like /dashboard/ when dynamic IDs or query params vary.'],
  ['.toHaveCount(', 'matches the exact expected element count (auto-retrying).', 'Prefer toHaveCount(n) over count() + toBe(n) so transient states retry.'],
  ['.toHaveScreenshot(', 'matches the saved visual baseline image.', 'Mask dynamic timestamps/badges with { mask: [...] } to avoid false diffs.'],
  ['.toMatchAriaSnapshot(', 'accessible ARIA role tree matches the expected YAML hierarchy.', 'Great for catching structural nav/form/menu regressions.'],
  ['.toHaveValue(', 'form input currently holds the expected value (auto-retrying).', 'Use toHaveValue() on <input>/<select>, not toHaveText().'],
  ['.toHaveClass(', 'CSS class list matches the expected class/regex (auto-retrying).', 'Use regex like /is-active/ when utility classes sit alongside state classes.'],
  ['.toBeAttached(', 'element is present inside the DOM (even if not yet visible).', 'For interactive steps prefer toBeVisible().'],
  ['.toBeEnabled(', 'is clickable/interactive (not disabled, auto-retrying).', 'Await web checks instead of reading attributes manually.'],
  ['.toBeDisabled(', 'is disabled and cannot be submitted yet (auto-retrying).', 'Useful for testing form validation button states.'],
  ['.toBeChecked(', 'checkbox or radio button is checked (auto-retrying).', 'Await expect(box).toBeChecked().'],
  ['.toBeTruthy(', 'evaluates as true / HTTP 2xx success.', 'For UI checks prefer web matchers like toBeVisible; toBeTruthy works great on response.ok().'],
  ['.toBeDefined(', 'exists and is not undefined.', 'Useful for verifying required fields returned by API payloads.'],
  ['.toHaveProperty(', 'contains the expected object property/value.', 'Great for fast API JSON contract checks.'],
  ['.toMatchObject(', 'matches the expected subset of object properties.', 'Allows extra fields like timestamps while verifying core response values.'],
  ['.toContain(', 'array/string contains the expected item or substring.', 'Wait for API payloads cleanly before checking arrays.'],
  ['.toMatch(', 'string matches the expected /regex/ pattern.', 'Useful for verifying dynamic invoice IDs, tokens, or filenames.'],
  ['.toBe(', 'strictly equals (===) the expected value.', 'Plain value checks on status codes/numbers are synchronous (no await needed on expect).'],
  ['.toBeGreaterThanOrEqual(', 'numeric value meets or exceeds the minimum.', 'Great for touch target >= 44px layout assertions.'],
  ['.toBeGreaterThan(', 'numeric value is strictly greater than the expected number.', 'Avoids fragile exact-count assertions when catalogs grow dynamically.'],
  ['.toBeLessThan(', 'numeric value stays strictly below the limit.', 'Ideal for performance latency budgets and zero-overflow checks.'],
  ['.toPass(', 'repeats the multi-step assertion callback until it passes or times out.', 'Keep read-only checks inside toPass() without duplicating clicks/mutations.'],
];

function explainExpectLine(trimmed: string): { summary: string; rule: string } {
  const prefix = trimmed.includes('.soft(')
    ? 'Softly checks (records mismatches without halting immediately) that the target'
    : 'Checks that the target';
  const hit = EXPECT_MATCHER_RULES.find(([matcher]) => trimmed.includes(matcher));
  if (hit) {
    return { summary: `${prefix} ${hit[1]}`, rule: hit[2] };
  }
  return {
    summary: `${prefix} passes the assertion (web matchers auto-retry until timeout).`,
    rule: 'Await web assertions on locators/page; synchronous checks on numbers/strings do not wait.',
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
    return { summary: 'Runs the Playwright suite and writes output using the specified CI/terminal report format.', rule: 'Configure default reporters in playwright.config.ts or override in CI pipelines.' };
  }
  return {
    summary: trimmed.startsWith('npx')
      ? 'Runs a Playwright/Node CLI command directly in your terminal.'
      : 'Runs a Node/package manager command in your terminal.',
    rule: 'Terminal commands execute in your shell — not inside .spec.ts files.',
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
      summary: 'A human-only comment note explaining what surrounding lines do (ignored at runtime).',
      rule: 'Use // in JS/TS, # in shell scripts, and <!-- ... --> in HTML snippets.',
    }),
  },
  {
    match: (t) => t.startsWith('import '),
    explain: (t) => ({
      summary: `Brings reusable helpers (${t.includes('{') ? 'named exports inside { }' : 'a module'}) into this file.`,
      rule: 'Always wrap named imports like { test, expect } in curly braces.',
    }),
  },
  {
    match: (t) => t.startsWith('export default defineConfig'),
    explain: () => ({
      summary: 'Exports your global Playwright configuration (browsers, retries, baseURL, traces).',
      rule: 'defineConfig gives TypeScript autocomplete for every Playwright setting.',
    }),
  },
  {
    match: (t) => /^(npm|npx|yarn|pnpm)\s/.test(t),
    explain: explainCliCommand,
  },
  {
    match: (t) => t.startsWith('test.describe.configure('),
    explain: () => ({
      summary: 'Configures how tests in this describe block execute (e.g. parallel vs serial retries).',
      rule: "Use { mode: 'parallel' } when all tests in the file are isolated.",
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
        ? 'Runs shared setup automatically before every test in this group or file.'
        : 'Runs automatic cleanup after every test finishes (even if it fails).',
      rule: 'Mark the hook async ({ page }) => { ... } whenever it uses await.',
    }),
  },
  {
    match: (t) => t.startsWith('test.step(') || t.startsWith('await test.step('),
    explain: () => ({
      summary: 'Groups multiple lines into one labeled step in Playwright HTML reports & Trace Viewer.',
      rule: 'Always await test.step("Step name", async () => { ... });',
    }),
  },
  {
    match: (t) => t.startsWith('test.use('),
    explain: () => ({
      summary: 'Overrides browser context settings (such as storageState, locale, or viewport) just for this file or describe block.',
      rule: 'Place test.use({ ... }) at top-level or right inside describe(), not inside an individual test().',
    }),
  },
  {
    match: (t) => /^test\.(?:only|skip|fixme|slow)\b/.test(t),
    explain: (t) => ({
      summary: t.startsWith('test.only')
        ? 'Focuses test execution strictly on this single test/group during local debugging.'
        : 'Controls conditional skipping, known-broken tracking (fixme), or 3x timeout budget (slow).',
      rule: t.startsWith('test.only')
        ? 'Never commit test.only() — forbidOnly: !!process.env.CI fails CI builds when .only is present.'
        : 'Keep skipped/fixme tests linked to tracked issues so coverage does not disappear permanently.',
    }),
  },
  {
    match: (t) => /^test\s*\(/.test(t) || t.startsWith('setup('),
    explain: (t) => ({
      summary: t.startsWith('setup(')
        ? 'Defines a pre-test setup task (e.g. signing in once and saving auth storageState for all tests).'
        : 'Defines a single isolated Playwright test case with a fresh browser tab ({ page }).',
      rule: 'Wrap fixtures in curly braces: async ({ page }) => { ... }; or async ({ request }) => { ... };',
    }),
  },
  {
    match: (t) => /^(export\s+)?interface\s+/.test(t) || /^(export\s+)?type\s+/.test(t),
    explain: () => ({
      summary: 'Defines a TypeScript blueprint specifying required property names and value types.',
      rule: 'Interfaces catch misspelled fields in your editor before tests even run.',
    }),
  },
  {
    match: (t) => /^(export\s+)?class\s+/.test(t),
    explain: () => ({
      summary: 'Starts a reusable Page Object class bundling one page’s locators and user actions.',
      rule: 'Name classes with PascalCase (LoginPage) and keep expect() assertions inside test files.',
    }),
  },
  {
    match: (t) => t.startsWith('constructor('),
    explain: () => ({
      summary: 'Runs automatically when someone creates new YourPage(page) to save the browser tab and locators.',
      rule: 'constructor(private readonly page: Page) stores this.page automatically.',
    }),
  },
  {
    match: (t) => /^async\s+(?:function\s+)?[a-zA-Z_$][\w$]*\s*\(/.test(t),
    explain: () => ({
      summary: 'Declares an async helper action/method that can pause on await steps inside.',
      rule: 'Async helpers always return a Promise<void> (or a typed value once awaited).',
    }),
  },
  {
    match: (t) => t.includes('base.extend'),
    explain: () => ({
      summary: 'Extends Playwright’s built-in test runner with your own custom reusable fixtures.',
      rule: 'Inside a fixture, run setup, call await use(value), then run teardown below.',
    }),
  },
  {
    match: (t) => t.startsWith('await expect') || t.startsWith('expect('),
    explain: explainExpectLine,
  },
  {
    match: (t) => t.startsWith('await Promise.all('),
    explain: () => ({
      summary: 'Runs multiple async tasks concurrently (e.g. waitForEvent/waitForResponse + trigger click) so no event is missed.',
      rule: 'Put the wait listener BEFORE the click inside the [ ... ] array.',
    }),
  },
  {
    match: isLocatorDeclaration,
    explain: () => ({
      summary: 'Saves a lazy reusable locator recipe without touching the browser yet.',
      rule: 'Defining a locator is synchronous — NO await here; put await when you click or assert.',
    }),
  },
  {
    match: (t) => /^(?:const|let)\s+/.test(t),
    explain: (t) => ({
      summary: t.includes('await')
        ? 'Waits for an async step (API call, response, text read, or new tab) and stores its result.'
        : 'Creates a named container holding data, config, or a reusable helper object.',
      rule: 'Use const by default; only choose let if the variable will be reassigned later.',
    }),
  },
  {
    match: isAssignmentWithoutKeyword,
    explain: (t) => ({
      summary: t.includes('await')
        ? 'Waits for an async operation and updates an existing variable with its new value.'
        : 'Updates an existing let variable with a new computed or fallback value.',
      rule: 'Only variables declared with let (not const) can be reassigned with =.',
    }),
  },
  {
    match: (t) => t.startsWith('await '),
    explain: (t) => ({
      summary: explainMethodCall(t),
      rule: 'Keep await in front of browser commands so steps execute strictly one after another.',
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
    summary: 'Sets the root website URL so tests can write short paths like page.goto("/cart").',
    rule: 'Read from process.env.BASE_URL ?? "http://localhost:3000" so the same suite runs locally and in staging.',
  },
  trace: {
    summary: 'Configures Playwright Trace Viewer recording (DOM snapshots, console, and network timeline).',
    rule: 'Use "on-first-retry" so green tests stay fast while retried flakes capture full diagnostics.',
  },
  screenshot: {
    summary: 'Controls when Playwright saves PNG failure screenshots automatically.',
    rule: '"only-on-failure" keeps artifacts lightweight on passing runs.',
  },
  retries: {
    summary: 'Sets how many automatic retry attempts run after a test fails.',
    rule: 'Keep retries at 0 locally (to spot flakes early) and 1–2 on CI.',
  },
  workers: {
    summary: 'Controls how many parallel OS worker processes execute test files simultaneously.',
    rule: 'Each worker runs in an isolated process; keep test accounts unique per testInfo.parallelIndex.',
  },
  fullyParallel: {
    summary: 'Allows tests inside the same file to run concurrently across workers.',
    rule: 'Enable only when tests create isolated data and never mutate shared records.',
  },
  forbidOnly: {
    summary: 'Fails CI immediately if anyone left a .only debug modifier in source control.',
    rule: 'Standard setting: forbidOnly: !!process.env.CI',
  },
  reporter: {
    summary: 'Selects report generators (HTML report, terminal list output, GitHub summary, JUnit XML).',
  },
  timeout: {
    summary: 'Overrides the maximum wait duration (in milliseconds) before failing.',
    rule: 'Timeouts are always milliseconds (5000 = 5 seconds).',
  },
  storageState: {
    summary: 'Loads saved cookies & localStorage JSON so tests start already authenticated.',
    rule: 'Generate the JSON once in a setup project instead of logging in via UI before every test.',
  },
  headless: {
    summary: 'Runs the browser invisibly without opening a visible desktop window (true on CI).',
  },
  viewport: {
    summary: 'Sets fixed browser window width and height in pixels for consistent layout & visual snapshots.',
  },
  use: {
    summary: 'Opens shared browser/context defaults inherited by every test in this config or project.',
    rule: 'All keys inside use: { ... } use colon (:) syntax.',
  },
  projects: {
    summary: 'Defines browser/device targets or setup dependency stages for your suite.',
  },
  testDir: {
    summary: 'Points Playwright to the root folder where *.spec.ts test files live.',
  },
  testMatch: {
    summary: 'Filters which test filenames belong to this project (e.g. **/*.setup.ts).',
  },
  dependencies: {
    summary: 'Runs prerequisite projects (such as auth setup) BEFORE this project starts.',
  },
  ignoreHTTPSErrors: {
    summary: 'Allows HTTPS staging/self-signed certs without throwing browser SSL certificate errors.',
  },
  status: {
    summary: 'Sets or asserts the numeric HTTP status code (200 OK, 201 Created, 404, 500).',
  },
  json: {
    summary: 'Serializes this object automatically into a JSON response with Content-Type: application/json.',
  },
  body: {
    summary: 'Supplies raw string or Buffer payload bytes for the HTTP response/mock.',
  },
  headers: {
    summary: 'Attaches HTTP header key-value pairs (such as Authorization or Content-Type).',
  },
  data: {
    summary: 'Sends a JSON or form payload body with an API request.',
  },
  name: {
    summary: 'Specifies the accessible role label (e.g. button text) or project display name.',
    rule: 'Always separate key and string with a colon (:): { name: "Save" }.',
  },
  exact: {
    summary: 'Controls whether text matching requires an exact full match (true) or substring (false).',
  },
  hasText: {
    summary: 'Filters container locators down to items containing this visible text.',
  },
  has: {
    summary: 'Filters container locators down to parents containing a matching child locator.',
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
      meaning: `Web address, relative path, or wildcard route Playwright opens or intercepts (${inner}).`,
      writingRule: 'Relative paths like "/login" automatically combine with baseURL from playwright.config.ts.',
    };
  }
  return {
    token: cleaned,
    category: 'Text Value (String)',
    meaning: `Plain text data ("${inner}") passed as input — quotes tell JavaScript this is literal text, not a keyword or variable.`,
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
