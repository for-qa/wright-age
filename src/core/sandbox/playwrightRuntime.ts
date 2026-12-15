import type {
  SandboxDialogEvent,
  SandboxDialogHandler,
  SandboxFetchRequest,
  SandboxFetchResponse,
  SandboxLogEntry,
  SandboxLogStatus,
  SandboxRouteHandler,
  SandboxRunResult,
} from './sandboxTypes';
import { translateSandboxError } from './sandboxErrorTranslator';

export interface SandboxController {
  readonly root: HTMLElement;
  onHighlight?: (el: HTMLElement | null) => void;
  onClockAdvance?: (seconds: number) => void;
  onResetClock?: () => void;
}

export type UrlPattern = string | RegExp | ((url: URL) => boolean);

const DEFAULT_TIMEOUT_MS = 2500;
const POLL_INTERVAL_MS = 40;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

type PollAttemptResult<T> =
  | { done: true; value: T }
  | { done: false; failure: unknown };

/** Polls recursively until attempt succeeds or timeout elapses (avoids await-in-loop). */
async function pollUntil<T>(
  timeoutMs: number,
  attempt: () => Promise<PollAttemptResult<T>> | PollAttemptResult<T>,
  onTimeout: (lastFailure: unknown) => T,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;

  const step = async (): Promise<T> => {
    const result = await attempt();
    if ('failure' in result) {
      if (Date.now() >= deadline) {
        return onTimeout(result.failure);
      }
      await sleep(POLL_INTERVAL_MS);
      return step();
    }
    return result.value;
  };

  return step();
}

function formatUnknownValue(val: unknown): string {
  if (val === null) return 'null';
  if (val === undefined) return 'undefined';
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean' || typeof val === 'bigint') {
    return `${val}`;
  }
  if (val instanceof Error) return val.message;
  if (typeof val === 'symbol') return val.toString();
  if (typeof val === 'function') return val.name ? `[Function: ${val.name}]` : '[Function]';
  try {
    return JSON.stringify(val);
  } catch {
    return '[Unserializable Object]';
  }
}

function globToRegex(pattern: string): RegExp {
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, String.raw`\$&`)
    .replaceAll('**', '::DOUBLE_STAR::')
    .replaceAll('*', '[^/]*')
    .replaceAll('::DOUBLE_STAR::', '.*');
  return new RegExp(`^${escaped}$`);
}

function matchesUrlPattern(pattern: UrlPattern, rawUrl: string): boolean {
  if (typeof pattern === 'function') {
    return pattern(new URL(rawUrl, 'https://sandbox.local'));
  }
  if (pattern instanceof RegExp) {
    return pattern.test(rawUrl);
  }
  if (pattern.startsWith('**/') || pattern.includes('*')) {
    return globToRegex(pattern).test(rawUrl) || globToRegex(pattern).test(`https://sandbox.local${rawUrl}`);
  }
  return rawUrl === pattern || rawUrl.endsWith(pattern);
}

function matchText(actual: string, expected: string | RegExp, exact: boolean): boolean {
  const clean = actual.replace(/\s+/g, ' ').trim();
  if (expected instanceof RegExp) return expected.test(clean);
  if (exact) return clean === expected.trim();
  return clean.toLowerCase().includes(expected.trim().toLowerCase());
}

/** Collects elements recursively including open Shadow DOM roots (cross-realm safe for iframes). */
function collectElementsDeep(root: ParentNode): HTMLElement[] {
  const out: HTMLElement[] = [];
  const walk = (node: ParentNode) => {
    for (const child of Array.from(node.children)) {
      if (child.nodeType === 1) {
        const el = child as HTMLElement;
        out.push(el);
        if (el.shadowRoot) {
          walk(el.shadowRoot);
        }
        walk(el);
      }
    }
  };
  walk(root);
  return out;
}

function isElementVisible(el: HTMLElement): boolean {
  if (el.hidden) return false;
  const win = el.ownerDocument?.defaultView ?? window;
  const style = win.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return false;
  }
  return el.getClientRects().length > 0;
}

const TAG_ROLE_MAP: Record<string, string> = {
  button: 'button',
  select: 'combobox',
  textarea: 'textbox',
  tr: 'row',
  img: 'img',
};

const INPUT_TYPE_ROLE_MAP: Record<string, string> = {
  checkbox: 'checkbox',
  radio: 'radio',
  number: 'spinbutton',
  submit: 'button',
  button: 'button',
};

function getAccessibleRole(el: HTMLElement): string {
  const explicit = el.getAttribute('role');
  if (explicit) return explicit;
  const tag = el.tagName.toLowerCase();
  if (TAG_ROLE_MAP[tag]) return TAG_ROLE_MAP[tag];
  if (tag === 'a' && el.hasAttribute('href')) return 'link';
  if (/^h[1-6]$/.test(tag)) return 'heading';
  if (tag === 'input') {
    return INPUT_TYPE_ROLE_MAP[(el as HTMLInputElement).type] ?? 'textbox';
  }
  return '';
}

function getAccessibleName(el: HTMLElement, root: ParentNode): string {
  const ariaLabel = el.getAttribute('aria-label');
  if (ariaLabel) return ariaLabel;
  if (el.id) {
    const label = Array.from(collectElementsDeep(root)).find(
      (n) => n.tagName.toLowerCase() === 'label' && n.getAttribute('for') === el.id,
    );
    if (label?.textContent) return label.textContent.trim();
  }
  const wrappingLabel = el.closest('label');
  if (wrappingLabel?.textContent) return wrappingLabel.textContent.trim();
  const tag = el.tagName.toLowerCase();
  if (tag === 'input') {
    const input = el as HTMLInputElement;
    if (input.type === 'submit' || input.type === 'button') return input.value;
  }
  return (el.textContent ?? '').replace(/\s+/g, ' ').trim();
}

function queryByRole(
  roots: ParentNode[],
  role: string,
  opts?: { name?: string | RegExp; exact?: boolean },
): HTMLElement[] {
  const matches: HTMLElement[] = [];
  for (const root of roots) {
    for (const el of collectElementsDeep(root)) {
      if (getAccessibleRole(el) !== role) continue;
      if (opts?.name !== undefined) {
        const accName = getAccessibleName(el, root);
        if (!matchText(accName, opts.name, opts.exact ?? false)) continue;
      }
      matches.push(el);
    }
  }
  return matches;
}

function queryByLabel(
  roots: ParentNode[],
  label: string | RegExp,
  opts?: { exact?: boolean },
): HTMLElement[] {
  const matches: HTMLElement[] = [];
  for (const root of roots) {
    const all = collectElementsDeep(root);
    for (const el of all) {
      const tag = el.tagName.toLowerCase();
      if (tag !== 'input' && tag !== 'select' && tag !== 'textarea') continue;
      const acc = getAccessibleName(el, root);
      if (matchText(acc, label, opts?.exact ?? false)) {
        matches.push(el);
      }
    }
  }
  return matches;
}

function queryCssDeep(roots: ParentNode[], selector: string): HTMLElement[] {
  const out: HTMLElement[] = [];
  const seen = new Set<HTMLElement>();
  const addFrom = (node: ParentNode) => {
    try {
      for (const match of Array.from(node.querySelectorAll<HTMLElement>(selector))) {
        if (!seen.has(match)) {
          seen.add(match);
          out.push(match);
        }
      }
    } catch {
      /* ignore invalid selector */
    }
    for (const el of collectElementsDeep(node)) {
      if (el.shadowRoot) addFrom(el.shadowRoot);
    }
  };
  for (const root of roots) addFrom(root);
  return out;
}

function getLeafTextMatches(roots: ParentNode[], text: string | RegExp, exact: boolean): HTMLElement[] {
  const allMatches: HTMLElement[] = [];
  for (const root of roots) {
    for (const el of collectElementsDeep(root)) {
      const txt = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (!txt || !matchText(txt, text, exact)) continue;
      const hasMatchingChild = Array.from(el.children).some((c) =>
        matchText((c.textContent ?? '').replace(/\s+/g, ' ').trim(), text, exact),
      );
      if (!hasMatchingChild) allMatches.push(el);
    }
  }
  return allMatches;
}

type Resolver = () => HTMLElement[];

export class SandboxLocator {
  private readonly resolver: Resolver;
  private readonly description: string;
  private readonly runtime: PlaywrightSandboxRuntime;

  constructor(resolver: Resolver, description: string, runtime: PlaywrightSandboxRuntime) {
    this.resolver = resolver;
    this.description = description;
    this.runtime = runtime;
  }

  resolveAll(): HTMLElement[] {
    return this.resolver();
  }

  describe(): string {
    return this.description;
  }

  getByRole(role: string, opts?: { name?: string | RegExp; exact?: boolean }): SandboxLocator {
    return new SandboxLocator(
      () => queryByRole(this.resolveAll(), role, opts),
      `${this.description}.getByRole('${role}')`,
      this.runtime,
    );
  }

  getByText(text: string | RegExp, opts?: { exact?: boolean }): SandboxLocator {
    return new SandboxLocator(
      () => getLeafTextMatches(this.resolveAll(), text, opts?.exact ?? false),
      `${this.description}.getByText(${String(text)})`,
      this.runtime,
    );
  }

  getByLabel(label: string | RegExp, opts?: { exact?: boolean }): SandboxLocator {
    return new SandboxLocator(
      () => queryByLabel(this.resolveAll(), label, opts),
      `${this.description}.getByLabel(${String(label)})`,
      this.runtime,
    );
  }

  getByPlaceholder(text: string | RegExp, opts?: { exact?: boolean }): SandboxLocator {
    return new SandboxLocator(
      () =>
        this.resolveAll().flatMap((root) =>
          collectElementsDeep(root).filter((el) => {
            const ph = el.getAttribute('placeholder');
            return ph !== null && matchText(ph, text, opts?.exact ?? false);
          }),
        ),
      `${this.description}.getByPlaceholder(${String(text)})`,
      this.runtime,
    );
  }

  getByTestId(testId: string): SandboxLocator {
    return new SandboxLocator(
      () => queryCssDeep(this.resolveAll(), `[data-testid="${testId}"]`),
      `${this.description}.getByTestId('${testId}')`,
      this.runtime,
    );
  }

  locator(selector: string): SandboxLocator {
    return new SandboxLocator(
      () => queryCssDeep(this.resolveAll(), selector),
      `${this.description}.locator('${selector}')`,
      this.runtime,
    );
  }

  filter(opts: { hasText?: string | RegExp; has?: SandboxLocator }): SandboxLocator {
    return new SandboxLocator(
      () =>
        this.resolveAll().filter((el) => {
          if (opts.hasText !== undefined) {
            const txt = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
            if (!matchText(txt, opts.hasText, false)) return false;
          }
          if (opts.has !== undefined) {
            const innerMatches = opts.has.resolveAll();
            if (!innerMatches.some((inner) => el.contains(inner))) return false;
          }
          return true;
        }),
      `${this.description}.filter(...)`,
      this.runtime,
    );
  }

  first(): SandboxLocator {
    return new SandboxLocator(
      () => this.resolveAll().slice(0, 1),
      `${this.description}.first()`,
      this.runtime,
    );
  }

  last(): SandboxLocator {
    return new SandboxLocator(
      () => {
        const lastEl = this.resolveAll().at(-1);
        return lastEl ? [lastEl] : [];
      },
      `${this.description}.last()`,
      this.runtime,
    );
  }

  nth(index: number): SandboxLocator {
    return new SandboxLocator(
      () => {
        const all = this.resolveAll();
        return index >= 0 && index < all.length ? [all[index]] : [];
      },
      `${this.description}.nth(${index})`,
      this.runtime,
    );
  }

  or(other: SandboxLocator): SandboxLocator {
    return new SandboxLocator(
      () => {
        const seen = new Set<HTMLElement>();
        const combined: HTMLElement[] = [];
        for (const el of [...this.resolveAll(), ...other.resolveAll()]) {
          if (!seen.has(el)) {
            seen.add(el);
            combined.push(el);
          }
        }
        return combined;
      },
      `${this.description}.or(${other.describe()})`,
      this.runtime,
    );
  }

  and(other: SandboxLocator): SandboxLocator {
    return new SandboxLocator(
      () => {
        const otherSet = new Set(other.resolveAll());
        return this.resolveAll().filter((el) => otherSet.has(el));
      },
      `${this.description}.and(${other.describe()})`,
      this.runtime,
    );
  }

  count(): Promise<number> {
    return Promise.resolve(this.resolveAll().length);
  }

  all(): Promise<SandboxLocator[]> {
    const items = this.resolveAll();
    return Promise.resolve(
      items.map(
        (el, idx) =>
          new SandboxLocator(() => (el.isConnected ? [el] : []), `${this.description}.nth(${idx})`, this.runtime),
      ),
    );
  }

  private resolveStrict(
    requireVisible: boolean,
    requireEnabled: boolean,
    timeout = DEFAULT_TIMEOUT_MS,
  ): Promise<HTMLElement> {
    return pollUntil<HTMLElement>(
      timeout,
      () => {
        const matches = this.resolveAll();
        if (matches.length > 1) {
          throw new Error(
            `strict mode violation: ${this.description} resolved to ${matches.length} elements`,
          );
        }
        if (matches.length === 0) {
          return { done: false, failure: `Element not found: ${this.description}` };
        }
        const el = matches[0];
        if (requireVisible && !isElementVisible(el)) {
          return { done: false, failure: `Element ${this.description} is not visible` };
        }
        if (requireEnabled && (el as HTMLButtonElement | HTMLInputElement).disabled) {
          return { done: false, failure: `Element ${this.description} is disabled` };
        }
        return { done: true, value: el };
      },
      (lastError) => {
        throw new Error(typeof lastError === 'string' ? lastError : `Timeout waiting for ${this.description}`);
      },
    );
  }

  async click(opts?: { timeout?: number }): Promise<void> {
    const start = performance.now();
    const el = await this.resolveStrict(true, true, opts?.timeout);
    this.runtime.highlight(el);
    el.click();
    this.runtime.log('Action', 'pass', `Clicked ${this.description}`, Math.round(performance.now() - start));
  }

  async fill(value: string, opts?: { timeout?: number }): Promise<void> {
    const start = performance.now();
    const el = await this.resolveStrict(true, true, opts?.timeout);
    this.runtime.highlight(el);
    const tag = el.tagName.toLowerCase();
    if (tag === 'input' || tag === 'textarea') {
      const win = el.ownerDocument?.defaultView ?? window;
      const proto = tag === 'textarea' ? win.HTMLTextAreaElement.prototype : win.HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      setter?.call(el, value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    this.runtime.log('Action', 'pass', `Filled ${this.description} with "${value}"`, Math.round(performance.now() - start));
  }

  async selectOption(value: string, opts?: { timeout?: number }): Promise<void> {
    const start = performance.now();
    const el = await this.resolveStrict(true, true, opts?.timeout);
    this.runtime.highlight(el);
    if (el.tagName.toLowerCase() === 'select') {
      const win = el.ownerDocument?.defaultView ?? window;
      const setter = Object.getOwnPropertyDescriptor(win.HTMLSelectElement.prototype, 'value')?.set;
      setter?.call(el, value);
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    this.runtime.log('Action', 'pass', `Selected "${value}" on ${this.description}`, Math.round(performance.now() - start));
  }

  async check(opts?: { timeout?: number }): Promise<void> {
    const start = performance.now();
    const el = await this.resolveStrict(true, true, opts?.timeout);
    this.runtime.highlight(el);
    if (el.tagName.toLowerCase() === 'input' && !(el as HTMLInputElement).checked) {
      el.click();
    }
    this.runtime.log('Action', 'pass', `Checked ${this.description}`, Math.round(performance.now() - start));
  }

  async textContent(opts?: { timeout?: number }): Promise<string | null> {
    const el = await this.resolveStrict(false, false, opts?.timeout);
    return el.textContent;
  }

  isVisible(): Promise<boolean> {
    const matches = this.resolveAll();
    return Promise.resolve(matches.length === 1 && isElementVisible(matches[0]));
  }
}

export class SandboxFrameLocator {
  private readonly selector: string;
  private readonly runtime: PlaywrightSandboxRuntime;

  constructor(selector: string, runtime: PlaywrightSandboxRuntime) {
    this.selector = selector;
    this.runtime = runtime;
  }

  private getFrameBody(): ParentNode[] {
    const frames = queryCssDeep([this.runtime.getRoot()], this.selector);
    const frame = frames[0];
    if (frame?.tagName.toLowerCase() === 'iframe') {
      const iframe = frame as HTMLIFrameElement;
      if (iframe.contentDocument?.body) {
        return [iframe.contentDocument.body];
      }
    }
    return [];
  }

  getByRole(role: string, opts?: { name?: string | RegExp; exact?: boolean }): SandboxLocator {
    return new SandboxLocator(
      () => queryByRole(this.getFrameBody(), role, opts),
      `frameLocator('${this.selector}').getByRole('${role}')`,
      this.runtime,
    );
  }

  getByPlaceholder(text: string | RegExp, opts?: { exact?: boolean }): SandboxLocator {
    return new SandboxLocator(
      () =>
        this.getFrameBody().flatMap((root) =>
          collectElementsDeep(root).filter((el) => {
            const ph = el.getAttribute('placeholder');
            return ph !== null && matchText(ph, text, opts?.exact ?? false);
          }),
        ),
      `frameLocator('${this.selector}').getByPlaceholder(${String(text)})`,
      this.runtime,
    );
  }

  getByLabel(label: string | RegExp, opts?: { exact?: boolean }): SandboxLocator {
    return new SandboxLocator(
      () => queryByLabel(this.getFrameBody(), label, opts),
      `frameLocator('${this.selector}').getByLabel(${String(label)})`,
      this.runtime,
    );
  }

  getByText(text: string | RegExp, opts?: { exact?: boolean }): SandboxLocator {
    return new SandboxLocator(
      () => getLeafTextMatches(this.getFrameBody(), text, opts?.exact ?? false),
      `frameLocator('${this.selector}').getByText(${String(text)})`,
      this.runtime,
    );
  }

  locator(selector: string): SandboxLocator {
    return new SandboxLocator(
      () => queryCssDeep(this.getFrameBody(), selector),
      `frameLocator('${this.selector}').locator('${selector}')`,
      this.runtime,
    );
  }
}

interface RegisteredRoute {
  readonly pattern: UrlPattern;
  readonly handler: SandboxRouteHandler;
}

export class PlaywrightSandboxRuntime {
  private readonly controller: SandboxController;
  private readonly logs: SandboxLogEntry[] = [];
  private readonly routes: RegisteredRoute[] = [];
  private readonly responseListeners: Array<(res: { url: () => string; status: () => number; ok: () => boolean }) => void> = [];
  private readonly dialogOnce: SandboxDialogHandler[] = [];
  private readonly dialogPersistent: SandboxDialogHandler[] = [];
  private softFailureCount = 0;
  private clockInstalled = false;

  constructor(controller: SandboxController) {
    this.controller = controller;
  }

  getRoot(): HTMLElement {
    return this.controller.root;
  }

  highlight(el: HTMLElement | null): void {
    this.controller.onHighlight?.(el);
  }

  log(step: string, status: SandboxLogStatus, message: string, durationMs?: number): void {
    this.logs.push({
      id: `${this.logs.length}-${Date.now()}`,
      step,
      status,
      message,
      durationMs,
    });
  }

  getLogs(): readonly SandboxLogEntry[] {
    return this.logs;
  }

  hasSoftFailures(): boolean {
    return this.softFailureCount > 0;
  }

  recordSoftFailure(message: string): void {
    this.softFailureCount += 1;
    this.log('Soft Assert', 'fail', message);
  }

  /** Called by the Practice Store whenever it performs a simulated network request. */
  async dispatchFetch(
    req: SandboxFetchRequest,
    realHandler: () => Promise<SandboxFetchResponse>,
  ): Promise<SandboxFetchResponse> {
    const matching = [...this.routes].reverse().find((r) => matchesUrlPattern(r.pattern, req.url));
    let finalRes: SandboxFetchResponse | null = null;

    if (matching) {
      let handled = false;
      await matching.handler({
        request: () => ({
          url: () => `https://sandbox.local${req.url}`,
          method: () => req.method,
          postData: () => req.body ?? null,
          postDataJSON: () => (req.body ? JSON.parse(req.body) : null),
        }),
        fulfill: (opts) => {
          handled = true;
          const bodyStr = opts.json !== undefined ? JSON.stringify(opts.json) : (opts.body ?? '{}');
          finalRes = { status: opts.status ?? 200, body: bodyStr };
          return Promise.resolve();
        },
        continue: async () => {
          handled = true;
          finalRes = await realHandler();
        },
        abort: (reason = 'failed') => {
          handled = true;
          return Promise.reject(new Error(`net::ERR_${reason.toUpperCase()}`));
        },
      });
      if (!handled) {
        finalRes = await realHandler();
      }
    } else {
      finalRes = await realHandler();
    }

    const resObj = finalRes ?? { status: 500, body: '{}' };
    const eventPayload = {
      url: () => req.url,
      status: () => resObj.status,
      ok: () => resObj.status >= 200 && resObj.status < 300,
    };
    const listeners = this.responseListeners.slice();
    for (const listener of listeners) {
      listener(eventPayload);
    }
    return resObj;
  }

  /** Called by Practice Store when a native confirm/alert dialog is triggered. */
  async dispatchDialog(type: 'confirm' | 'alert', message: string): Promise<boolean> {
    const handler = this.dialogOnce.shift() ?? this.dialogPersistent[0];
    if (!handler) {
      this.log('Dialog', 'warn', `Auto-dismissed ${type}("${message}") (no dialog handler registered)`);
      return false;
    }

    let accepted = false;
    const event: SandboxDialogEvent = {
      type,
      message,
      accept: () => {
        accepted = true;
        this.log('Dialog', 'pass', `Accepted ${type}("${message}")`);
        return Promise.resolve();
      },
      dismiss: () => {
        accepted = false;
        this.log('Dialog', 'info', `Dismissed ${type}("${message}")`);
        return Promise.resolve();
      },
    };
    await handler(event);
    return accepted;
  }

  createPageObject() {
    const rootResolver = () => [this.controller.root];
    return {
      goto: (path: string): Promise<void> => {
        this.log('Navigate', 'info', `Navigated to ${path} (sandbox store ready)`);
        return Promise.resolve();
      },
      getByRole: (role: string, opts?: { name?: string | RegExp; exact?: boolean }) =>
        new SandboxLocator(() => queryByRole(rootResolver(), role, opts), `page.getByRole('${role}')`, this),
      getByText: (text: string | RegExp, opts?: { exact?: boolean }) =>
        new SandboxLocator(() => getLeafTextMatches(rootResolver(), text, opts?.exact ?? false), `page.getByText(${String(text)})`, this),
      getByLabel: (label: string | RegExp, opts?: { exact?: boolean }) =>
        new SandboxLocator(() => queryByLabel(rootResolver(), label, opts), `page.getByLabel(${String(label)})`, this),
      getByPlaceholder: (text: string | RegExp, opts?: { exact?: boolean }) =>
        new SandboxLocator(
          () =>
            collectElementsDeep(this.controller.root).filter((el) => {
              const ph = el.getAttribute('placeholder');
              return ph !== null && matchText(ph, text, opts?.exact ?? false);
            }),
          `page.getByPlaceholder(${String(text)})`,
          this,
        ),
      getByTestId: (testId: string) =>
        new SandboxLocator(() => queryCssDeep(rootResolver(), `[data-testid="${testId}"]`), `page.getByTestId('${testId}')`, this),
      locator: (selector: string) =>
        new SandboxLocator(() => queryCssDeep(rootResolver(), selector), `page.locator('${selector}')`, this),
      frameLocator: (selector: string) => new SandboxFrameLocator(selector, this),
      route: (pattern: UrlPattern, handler: SandboxRouteHandler): Promise<void> => {
        this.routes.push({ pattern, handler });
        this.log('Network', 'info', `Registered route interceptor: ${String(pattern)}`);
        return Promise.resolve();
      },
      once: (event: string, handler: SandboxDialogHandler) => {
        if (event === 'dialog') {
          this.dialogOnce.push(handler);
          this.log('Dialog', 'info', 'Armed page.once("dialog") listener');
        }
      },
      on: (event: string, handler: SandboxDialogHandler) => {
        if (event === 'dialog') {
          this.dialogPersistent.push(handler);
          this.log('Dialog', 'info', 'Armed page.on("dialog") listener');
        }
      },
      waitForResponse: (
        predicate: string | ((res: { url: () => string; status: () => number; ok: () => boolean }) => boolean),
        opts?: { timeout?: number },
      ) => {
        const timeoutMs = opts?.timeout ?? DEFAULT_TIMEOUT_MS;
        return new Promise((resolve, reject) => {
          const timer = setTimeout(() => {
            reject(new Error(`Timeout waiting for response (${timeoutMs}ms)`));
          }, timeoutMs);
          const listener = (res: { url: () => string; status: () => number; ok: () => boolean }) => {
            const matched = typeof predicate === 'string' ? res.url().includes(predicate) : predicate(res);
            if (matched) {
              clearTimeout(timer);
              const idx = this.responseListeners.indexOf(listener);
              if (idx !== -1) this.responseListeners.splice(idx, 1);
              this.log('Network', 'pass', `Captured response ${res.status()} ${res.url()}`);
              resolve(res);
            }
          };
          this.responseListeners.push(listener);
        });
      },
      waitForTimeout: async (ms: number) => {
        this.log('Wait', 'warn', `waitForTimeout(${ms}) used — prefer web-first assertions!`);
        await sleep(Math.min(ms, 2000));
      },
      clock: {
        install: (): Promise<void> => {
          this.clockInstalled = true;
          this.controller.onResetClock?.();
          this.log('Clock', 'info', 'Installed virtual page.clock');
          return Promise.resolve();
        },
        fastForward: (timeStr: string | number): Promise<void> => {
          if (!this.clockInstalled) {
            return Promise.reject(new Error('page.clock.fastForward() called before page.clock.install()'));
          }
          let seconds: number;
          if (typeof timeStr === 'number') {
            seconds = Math.round(timeStr / 1000);
          } else if (timeStr.includes(':')) {
            const [m, s] = timeStr.split(':').map(Number);
            seconds = (m || 0) * 60 + (s || 0);
          } else {
            seconds = Number(timeStr) || 0;
          }
          this.controller.onClockAdvance?.(seconds);
          this.log('Clock', 'pass', `Fast-forwarded virtual clock by ${timeStr}`);
          return Promise.resolve();
        },
      },
    };
  }

  private createLocatorMatchers(loc: SandboxLocator, negate: boolean, isSoft: boolean) {
    const assertPolling = (
      check: () => { ok: boolean; detail: string },
      desc: string,
      timeout = DEFAULT_TIMEOUT_MS,
    ): Promise<void> => {
      const start = performance.now();
      return pollUntil<void>(
        timeout,
        () => {
          const res = check();
          const passed = negate ? !res.ok : res.ok;
          if (passed) {
            this.log(
              isSoft ? 'Soft Assert' : 'Assert',
              'pass',
              `${loc.describe()}.${negate ? 'not.' : ''}${desc}`,
              Math.round(performance.now() - start),
            );
            return { done: true, value: undefined };
          }
          return { done: false, failure: res.detail };
        },
        (lastDetail) => {
          const detailStr = typeof lastDetail === 'string' ? lastDetail : desc;
          const errMsg = `Assertion failed: expect(${loc.describe()}).${negate ? 'not.' : ''}${desc} — ${detailStr}`;
          if (isSoft) {
            this.recordSoftFailure(errMsg);
            return;
          }
          throw new Error(errMsg);
        },
      );
    };

    const strictSingle = (): { el?: HTMLElement; error?: string } => {
      const matches = loc.resolveAll();
      if (matches.length > 1) {
        return { error: `strict mode violation: resolved to ${matches.length} elements` };
      }
      if (matches.length === 0) return { error: 'element not found' };
      return { el: matches[0] };
    };

    return {
      toBeVisible: (opts?: { timeout?: number }) =>
        assertPolling(() => {
          const matches = loc.resolveAll();
          if (matches.length > 1) return { ok: false, detail: `strict mode violation (${matches.length} elements)` };
          if (matches.length === 0) return { ok: false, detail: 'element not found' };
          const visible = isElementVisible(matches[0]);
          return { ok: visible, detail: visible ? 'visible' : 'hidden' };
        }, 'toBeVisible()', opts?.timeout),

      toBeHidden: (opts?: { timeout?: number }) =>
        assertPolling(() => {
          const matches = loc.resolveAll();
          if (matches.length === 0) return { ok: true, detail: 'detached' };
          const visible = isElementVisible(matches[0]);
          return { ok: !visible, detail: visible ? 'still visible' : 'hidden' };
        }, 'toBeHidden()', opts?.timeout),

      toBeDisabled: (opts?: { timeout?: number }) =>
        assertPolling(() => {
          const { el, error } = strictSingle();
          if (!el) return { ok: false, detail: error! };
          const disabled = Boolean((el as HTMLButtonElement | HTMLInputElement).disabled);
          return { ok: disabled, detail: disabled ? 'disabled' : 'enabled' };
        }, 'toBeDisabled()', opts?.timeout),

      toBeEnabled: (opts?: { timeout?: number }) =>
        assertPolling(() => {
          const { el, error } = strictSingle();
          if (!el) return { ok: false, detail: error! };
          const enabled = !((el as HTMLButtonElement | HTMLInputElement).disabled);
          return { ok: enabled, detail: enabled ? 'enabled' : 'disabled' };
        }, 'toBeEnabled()', opts?.timeout),

      toHaveText: (expected: string | RegExp, opts?: { timeout?: number }) =>
        assertPolling(() => {
          const { el, error } = strictSingle();
          if (!el) return { ok: false, detail: error! };
          const actual = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
          const ok = matchText(actual, expected, true);
          return { ok, detail: `expected "${String(expected)}", got "${actual}"` };
        }, `toHaveText(${String(expected)})`, opts?.timeout),

      toContainText: (expected: string | RegExp, opts?: { timeout?: number }) =>
        assertPolling(() => {
          const { el, error } = strictSingle();
          if (!el) return { ok: false, detail: error! };
          const actual = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
          const ok = matchText(actual, expected, false);
          return { ok, detail: `expected substring "${String(expected)}", got "${actual}"` };
        }, `toContainText(${String(expected)})`, opts?.timeout),

      toHaveCount: (expected: number, opts?: { timeout?: number }) =>
        assertPolling(() => {
          const actual = loc.resolveAll().length;
          return { ok: actual === expected, detail: `expected count ${expected}, got ${actual}` };
        }, `toHaveCount(${expected})`, opts?.timeout),

      toHaveValue: (expected: string, opts?: { timeout?: number }) =>
        assertPolling(() => {
          const { el, error } = strictSingle();
          if (!el) return { ok: false, detail: error! };
          const actual = (el as HTMLInputElement | HTMLSelectElement).value ?? '';
          return { ok: actual === expected, detail: `expected value "${expected}", got "${actual}"` };
        }, `toHaveValue("${expected}")`, opts?.timeout),
    };
  }

  createExpectObject() {
    const buildValueMatchers = (actual: unknown, negate: boolean, isSoft: boolean) => {
      const check = (cond: boolean, desc: string) => {
        const passed = negate ? !cond : cond;
        if (passed) {
          this.log(isSoft ? 'Soft Assert' : 'Assert', 'pass', desc);
          return;
        }
        const msg = `Sync assertion failed: ${desc}`;
        if (isSoft) {
          this.recordSoftFailure(msg);
          return;
        }
        throw new Error(msg);
      };
      return {
        toBe: (expected: unknown) =>
          check(Object.is(actual, expected), `expect(${JSON.stringify(actual)}).toBe(${JSON.stringify(expected)})`),
        toEqual: (expected: unknown) =>
          check(
            JSON.stringify(actual) === JSON.stringify(expected),
            `expect(${JSON.stringify(actual)}).toEqual(${JSON.stringify(expected)})`,
          ),
        toContain: (expected: string) => {
          const actualStr = formatUnknownValue(actual);
          check(actualStr.includes(expected), `expect("${actualStr}").toContain("${expected}")`);
        },
        toBeGreaterThan: (n: number) =>
          check(Number(actual) > n, `expect(${formatUnknownValue(actual)}).toBeGreaterThan(${n})`),
      };
    };

    const expectFn = (target: unknown) => {
      if (target instanceof SandboxLocator) {
        return {
          ...this.createLocatorMatchers(target, false, false),
          not: this.createLocatorMatchers(target, true, false),
        };
      }
      if (typeof target === 'function') {
        return {
          toPass: (opts?: { timeout?: number }): Promise<void> =>
            pollUntil<void>(
              opts?.timeout ?? DEFAULT_TIMEOUT_MS,
              async () => {
                try {
                  await (target as () => Promise<void>)();
                  this.log('Assert', 'pass', 'expect(fn).toPass() succeeded');
                  return { done: true, value: undefined };
                } catch (err) {
                  return { done: false, failure: err };
                }
              },
              (lastErr) => {
                throw lastErr instanceof Error ? lastErr : new Error(formatUnknownValue(lastErr));
              },
            ),
        };
      }
      return {
        ...buildValueMatchers(target, false, false),
        not: buildValueMatchers(target, true, false),
      };
    };

    expectFn.soft = (target: unknown) => {
      if (target instanceof SandboxLocator) {
        return {
          ...this.createLocatorMatchers(target, false, true),
          not: this.createLocatorMatchers(target, true, true),
        };
      }
      return {
        ...buildValueMatchers(target, false, true),
        not: buildValueMatchers(target, true, true),
      };
    };

    expectFn.poll = (fn: () => unknown, opts?: { timeout?: number }) => {
      const pollFor = (expected: unknown): Promise<void> =>
        pollUntil<void>(
          opts?.timeout ?? DEFAULT_TIMEOUT_MS,
          async () => {
            const val = await fn();
            if (Object.is(val, expected)) {
              this.log('Assert', 'pass', `expect.poll() matched ${JSON.stringify(expected)}`);
              return { done: true, value: undefined };
            }
            return { done: false, failure: val };
          },
          (lastVal) => {
            throw new Error(`expect.poll() timed out: expected ${JSON.stringify(expected)}, got ${JSON.stringify(lastVal)}`);
          },
        );
      return { toBe: pollFor };
    };

    return expectFn;
  }
}

const TEST_PREFIX_RE = /^test\s*\(\s*/;
const CALLBACK_HEADER_RE = /\basync\s*\(\s*\{[^}]*\}\s*\)\s*=>\s*\{/;

function findClosingQuote(text: string, openIdx: number): number {
  const quote = text[openIdx];
  if (quote !== '\'' && quote !== '"' && quote !== '`') return -1;
  let i = openIdx + 1;
  while (i < text.length) {
    if (text[i] === '\\') {
      i += 2;
      continue;
    }
    if (text[i] === quote) return i;
    i += 1;
  }
  return -1;
}

function stripTrailingTestClose(tail: string): string | null {
  let clean = tail.trimEnd();
  if (clean.endsWith(';')) {
    clean = clean.slice(0, -1).trimEnd();
  }
  if (!clean.endsWith(')')) return null;
  clean = clean.slice(0, -1).trimEnd();
  if (!clean.endsWith('}')) return null;
  return clean.slice(0, -1).trim();
}

/** Strips module imports and outer test(...) wrapper so users can write either raw steps or full test blocks. */
export function prepareSandboxScript(rawCode: string): string {
  const withoutImports = rawCode
    .split('\n')
    .filter((line) => !/^\s*import\s+/.test(line))
    .join('\n')
    .trim();

  const prefixMatch = TEST_PREFIX_RE.exec(withoutImports);
  if (!prefixMatch) return withoutImports;

  const closeQuoteIdx = findClosingQuote(withoutImports, prefixMatch[0].length);
  if (closeQuoteIdx === -1) return withoutImports;

  const afterTitle = withoutImports.slice(closeQuoteIdx + 1);
  const cbMatch = CALLBACK_HEADER_RE.exec(afterTitle);
  if (!cbMatch || !afterTitle.slice(0, cbMatch.index).trim().startsWith(',')) {
    return withoutImports;
  }

  const body = stripTrailingTestClose(afterTitle.slice(cbMatch.index + cbMatch[0].length));
  return body ?? withoutImports;
}

export async function runSandboxScript(
  rawCode: string,
  runtime: PlaywrightSandboxRuntime,
): Promise<SandboxRunResult> {
  const startedAt = performance.now();
  const body = prepareSandboxScript(rawCode);
  const page = runtime.createPageObject();
  const expect = runtime.createExpectObject();
  const testStub = {
    step: async (_title: string, fn: () => Promise<void>) => {
      runtime.log('Step', 'info', `▶ ${_title}`);
      await fn();
    },
  };

  try {
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (
      ...args: string[]
    ) => (...vals: unknown[]) => Promise<void>;
    const runner = new AsyncFunction('page', 'expect', 'test', body);
    await runner(page, expect, testStub);

    if (runtime.hasSoftFailures()) {
      return {
        passed: false,
        logs: runtime.getLogs(),
        durationMs: Math.round(performance.now() - startedAt),
      };
    }

    runtime.log('Done', 'pass', 'All sandbox steps & assertions passed!', Math.round(performance.now() - startedAt));
    return {
      passed: true,
      logs: runtime.getLogs(),
      durationMs: Math.round(performance.now() - startedAt),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    runtime.log('Error', 'fail', message, Math.round(performance.now() - startedAt));
    const coachTip = translateSandboxError(message, rawCode);
    if (coachTip) {
      runtime.log('Coach', 'warn', coachTip);
    }
    return {
      passed: false,
      logs: runtime.getLogs(),
      durationMs: Math.round(performance.now() - startedAt),
    };
  }
}
