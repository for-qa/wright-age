import { explainCodeLines, getTokenGuide } from '../../core/utils/codeExplainer';

const TOKEN_RE = new RegExp(
  [
    String.raw`\/\/[^\n]*`,
    String.raw`\/\*[\s\S]*?\*\/`,
    '`' + String.raw`(?:\\[\s\S]|[^` + '`' + String.raw`\\])*` + '`',
    String.raw`'(?:\\.|[^'\\])*'`,
    String.raw`"(?:\\.|[^"\\])*"`,
    String.raw`\/[^\s\/\n*](?:\\.|[^\/\n\\])*\/[gimsuy]*`,
    String.raw`===|!==|=>|\.\.\.|&&|\|\||\?\.|\?\?`,
    String.raw`\b\d+(?:\.\d+)?\b`,
    String.raw`\b[A-Za-z_$][\w$]*\b`,
  ].join('|'),
  'g',
);

const escapeHtml = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

const KEYWORDS = new Set([
  'const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'do',
  'switch', 'case', 'break', 'continue', 'class', 'interface', 'type', 'extends',
  'implements', 'new', 'import', 'export', 'from', 'async', 'await', 'try', 'catch',
  'finally', 'throw', 'public', 'private', 'protected', 'readonly', 'static', 'get',
  'set', 'constructor', 'super', 'this', 'typeof', 'keyof', 'in', 'of', 'as', 'is',
  'infer', 'namespace', 'enum', 'abstract', 'declare', 'default',
  'test', 'expect', 'describe', 'beforeEach', 'afterEach', 'beforeAll', 'afterAll',
]);

const OPERATORS = new Set(['=>', '===', '!==', '...', '&&', '||', '?.', '??']);
const TYPE_TOKENS = new Set([
  'string', 'number', 'boolean', 'void', 'any', 'unknown', 'never',
  'object', 'bigint', 'symbol', 'page', 'locator', 'browser', 'context',
]);

const classForToken = (token: string, source: string, offset: number) => {
  if (token.startsWith('//') || token.startsWith('/*')) return 'tok-comment';
  if (OPERATORS.has(token)) return 'tok-operator';
  if (token.startsWith('"') || token.startsWith("'") || token.startsWith('`') || token.startsWith('/')) {
    return 'tok-string';
  }
  if (/^\d/.test(token)) return 'tok-number';
  if (token === 'true' || token === 'false' || token === 'null' || token === 'undefined') {
    return 'tok-constant';
  }
  if (KEYWORDS.has(token)) return 'tok-keyword';
  if (TYPE_TOKENS.has(token) || /^[A-Z]/.test(token)) return 'tok-type';
  if (/^[A-Za-z_$][\w$]*$/.test(token) && /^\s*\(/.test(source.slice(offset + token.length))) {
    return 'tok-function';
  }
  return 'tok-variable';
};

export const highlightText = (value: string, sourceCode: string = value, baseOffset: number = 0) => {
  let html = '';
  let lastIndex = 0;

  value.replace(TOKEN_RE, (token, offset: number) => {
    html += escapeHtml(value.slice(lastIndex, offset));
    const cls = classForToken(token, value, offset);
    const absoluteOffset = baseOffset + offset;
    const guide = cls === 'tok-comment' ? null : getTokenGuide(token, sourceCode, absoluteOffset);
    if (guide) {
      html += `<button type="button" class="${cls} tok-explainable" data-token="${escapeHtml(token)}" data-offset="${absoluteOffset}" aria-label="Explain ${escapeHtml(token)}">${escapeHtml(token)}</button>`;
    } else {
      html += `<span class="${cls}">${escapeHtml(token)}</span>`;
    }
    lastIndex = offset + token.length;
    return token;
  });

  return html + escapeHtml(value.slice(lastIndex));
};

const renderCodeLines = (codeEl: HTMLElement, rawText: string) => {
  const rawLines = rawText.split('\n');
  let offset = 0;
  const html = rawLines
    .map((rawLine, index) => {
      const cleanLine = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
      const lineHtml = highlightText(cleanLine, rawText, offset);
      offset += rawLine.length + 1;
      return `<span class="code-line" data-line="${index + 1}">${lineHtml}</span>`;
    })
    .join('');
  codeEl.innerHTML = html;
};

const highlightNode = (node: Node) => {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent || '';
    if (!text.trim()) return;

    const template = document.createElement('template');
    template.innerHTML = highlightText(text);
    node.parentNode?.replaceChild(template.content, node);
    return;
  }

  if (!(node instanceof HTMLElement)) return;
  if (node.dataset.highlighted === 'true') return;

  Array.from(node.childNodes).forEach(highlightNode);
};

const INSPECTOR_ID = 'code-token-inspector';
let activeInspectorAnchor: HTMLButtonElement | null = null;
let activeInspectorFrame: HTMLElement | null = null;
let activeInspectorSource = '';

function closeTokenInspector(): void {
  const inspector = document.getElementById(INSPECTOR_ID);
  if (inspector) {
    inspector.classList.remove('is-open');
    inspector.setAttribute('aria-hidden', 'true');
  }
  activeInspectorAnchor = null;
  activeInspectorFrame = null;
  activeInspectorSource = '';
  document.querySelectorAll('.tok-explainable.is-selected').forEach((el) => el.classList.remove('is-selected'));
}

function isEditableFocus(): boolean {
  const activeEl = document.activeElement as HTMLElement | null;
  if (!activeEl) return false;
  return (
    activeEl.tagName === 'INPUT' ||
    activeEl.tagName === 'TEXTAREA' ||
    activeEl.tagName === 'SELECT' ||
    activeEl.isContentEditable
  );
}

function getOrCreateTokenInspector(): HTMLElement {
  const existing = document.getElementById(INSPECTOR_ID);
  if (existing) return existing;

  const inspector = document.createElement('aside');
  inspector.id = INSPECTOR_ID;
  inspector.className = 'code-token-popover';
  inspector.setAttribute('aria-label', 'Code token explanation');
  inspector.setAttribute('aria-hidden', 'true');
  document.body.appendChild(inspector);
  inspector.getBoundingClientRect();

  window.addEventListener('keydown', (e) => {
    if (!inspector.classList.contains('is-open')) return;
    if (e.key === 'Escape') {
      closeTokenInspector();
      return;
    }
    if (isEditableFocus()) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      stepTokenInspector(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      stepTokenInspector(-1);
    }
  });
  window.addEventListener('hashchange', closeTokenInspector);

  document.addEventListener('click', (e) => {
    const target = e.target as HTMLElement | null;
    if (!target || !target.isConnected || !inspector.classList.contains('is-open')) return;
    if (target.closest(`#${INSPECTOR_ID}`) || target.closest('.tok-explainable')) return;
    closeTokenInspector();
  });

  return inspector;
}

function stepTokenInspector(delta: number): void {
  if (!activeInspectorAnchor || !activeInspectorFrame) return;
  const tokens = Array.from(activeInspectorFrame.querySelectorAll<HTMLButtonElement>('.tok-explainable'));
  if (tokens.length === 0) return;

  const currentIndex = tokens.indexOf(activeInspectorAnchor);
  const baseIndex = Math.max(0, currentIndex);
  const nextIndex = (baseIndex + delta + tokens.length) % tokens.length;
  const nextAnchor = tokens[nextIndex];
  const tok = nextAnchor.dataset.token;
  if (!tok) return;

  const offsetRaw = nextAnchor.dataset.offset;
  const offset = offsetRaw === undefined ? -1 : Number(offsetRaw);
  nextAnchor.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  renderTokenGuidePanel(
    nextAnchor,
    activeInspectorFrame,
    tok,
    activeInspectorSource,
    Number.isFinite(offset) ? offset : -1,
  );
}

function renderTokenGuidePanel(
  anchor: HTMLButtonElement,
  frame: HTMLElement,
  token: string,
  sourceCode: string,
  offset: number,
): void {
  const guide = getTokenGuide(token, sourceCode, offset);
  if (!guide) return;

  const inspector = getOrCreateTokenInspector();
  document.querySelectorAll('.tok-explainable.is-selected').forEach((el) => el.classList.remove('is-selected'));
  anchor.classList.add('is-selected');
  activeInspectorAnchor = anchor;
  activeInspectorFrame = frame;
  activeInspectorSource = sourceCode;

  const tokens = Array.from(frame.querySelectorAll<HTMLButtonElement>('.tok-explainable'));
  const tokenIdx = tokens.indexOf(anchor);
  const totalTokens = tokens.length;
  const progressLabel = tokenIdx >= 0 && totalTokens > 0 ? `${tokenIdx + 1} / ${totalTokens}` : '';
  const navDisabled = totalTokens <= 1 ? ' disabled' : '';

  const anchorRect = anchor.getBoundingClientRect();
  const clickedLowInViewport = anchorRect.top > window.innerHeight * 0.6;
  inspector.classList.toggle('is-docked-top', clickedLowInViewport);

  const mistakeHtml = guide.mistake
    ? `<div class="code-token-mistake"><span class="code-token-rule-label">Watch out</span><pre class="code-token-snippet">${escapeHtml(guide.mistake)}</pre></div>`
    : '';

  inspector.setAttribute('aria-hidden', 'false');
  inspector.innerHTML = `
    <div class="code-token-head">
      <div class="code-token-title-row">
        <code class="code-token-pill">${escapeHtml(guide.token)}</code>
        <span class="code-token-cat">${escapeHtml(guide.category)}</span>
      </div>
      <button type="button" class="code-token-close" aria-label="Close token guide"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
    </div>
    <p class="code-token-meaning">${escapeHtml(guide.meaning)}</p>
    <div class="code-token-rule"><span class="code-token-rule-label">Writing rule</span><pre class="code-token-snippet">${escapeHtml(guide.writingRule)}</pre></div>
    ${mistakeHtml}
    <div class="code-token-nav">
      <button type="button" class="code-token-step-btn" data-step="-1" aria-label="Previous code token"${navDisabled}><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg><span>Prev</span></button>
      <span class="code-token-progress" aria-live="polite">${progressLabel}</span>
      <button type="button" class="code-token-step-btn" data-step="1" aria-label="Next code token"${navDisabled}><span>Next</span><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg></button>
    </div>
  `;
  inspector.classList.add('is-open');
  inspector.querySelector<HTMLButtonElement>('.code-token-close')?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeTokenInspector();
  });
  inspector.querySelector<HTMLButtonElement>('[data-step="-1"]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    stepTokenInspector(-1);
  });
  inspector.querySelector<HTMLButtonElement>('[data-step="1"]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    stepTokenInspector(1);
  });
}

function attachTokenClickHandlers(frame: HTMLElement, sourceCode: string): void {
  frame.addEventListener('click', (e) => {
    const target = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('.tok-explainable');
    if (!target) return;

    const inspector = document.getElementById(INSPECTOR_ID);
    if (target.classList.contains('is-selected') && inspector?.classList.contains('is-open')) {
      closeTokenInspector();
      return;
    }

    const tok = target.dataset.token;
    const offsetRaw = target.dataset.offset;
    const offset = offsetRaw === undefined ? -1 : Number(offsetRaw);
    if (tok) {
      renderTokenGuidePanel(target, frame, tok, sourceCode, Number.isFinite(offset) ? offset : -1);
    }
  });
}

function applyLineSpotlight(frame: HTMLElement, explainPanel: HTMLElement, line: string | null): void {
  frame.querySelectorAll('.code-line.is-highlighted').forEach((el) => el.classList.remove('is-highlighted'));
  explainPanel.querySelectorAll('.code-explain-item.is-active').forEach((el) => el.classList.remove('is-active'));
  if (!line) return;
  frame.querySelector<HTMLElement>(`.code-line[data-line="${line}"]`)?.classList.add('is-highlighted');
  explainPanel.querySelector<HTMLElement>(`.code-explain-item[data-line="${line}"]`)?.classList.add('is-active');
}

function attachExplainSpotlight(frame: HTMLElement, explainPanel: HTMLElement): () => void {
  let lockedLine: string | null = null;

  explainPanel.addEventListener('mouseover', (e) => {
    if (lockedLine) return;
    const item = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('.code-explain-item');
    if (item?.dataset.line) {
      applyLineSpotlight(frame, explainPanel, item.dataset.line);
    }
  });

  explainPanel.addEventListener('mouseleave', () => {
    if (!lockedLine) applyLineSpotlight(frame, explainPanel, null);
  });

  explainPanel.addEventListener('click', (e) => {
    const item = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('.code-explain-item');
    const line = item?.dataset.line;
    if (!line) return;

    lockedLine = lockedLine === line ? null : line;
    explainPanel.querySelectorAll<HTMLButtonElement>('.code-explain-item').forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.dataset.line === lockedLine ? 'true' : 'false');
    });
    applyLineSpotlight(frame, explainPanel, lockedLine);
    if (lockedLine) {
      frame.querySelector<HTMLElement>(`.code-line[data-line="${lockedLine}"]`)?.scrollIntoView({
        block: 'nearest',
        inline: 'nearest',
        behavior: 'smooth',
      });
    }
  });

  return () => {
    lockedLine = null;
    explainPanel.querySelectorAll<HTMLButtonElement>('.code-explain-item').forEach((btn) => {
      btn.setAttribute('aria-pressed', 'false');
    });
    applyLineSpotlight(frame, explainPanel, null);
  };
}

function attachExplainToggle(
  frame: HTMLElement,
  codeText: string,
  explainPanel: HTMLElement,
): void {
  const explainBtn = frame.querySelector<HTMLButtonElement>('.code-explain-btn');
  if (!explainBtn) return;

  const clearSpotlight = attachExplainSpotlight(frame, explainPanel);

  explainBtn.addEventListener('click', () => {
    const isOpen = frame.classList.contains('is-explain-open');
    if (isOpen) {
      explainPanel.setAttribute('aria-hidden', 'true');
      frame.classList.remove('is-explain-open');
      explainBtn.classList.remove('is-active');
      explainBtn.setAttribute('aria-expanded', 'false');
      clearSpotlight();
      return;
    }

    if (!explainPanel.dataset.rendered) {
      const items = explainCodeLines(codeText);
      if (items.length === 0) {
        explainPanel.innerHTML =
          '<p class="code-explain-empty">Click any highlighted keyword (like <code>await</code>, <code>const</code>, or <code>=&gt;</code>) to see its coding rule.</p>';
      } else {
        const rowsHtml = items
          .map(
            (item) => `
              <li class="code-explain-li">
                <button type="button" class="code-explain-item" data-line="${item.lineNumber}" aria-pressed="false">
                  <div class="code-explain-line-head">
                    <span class="code-explain-ln">Line ${item.lineNumber}</span>
                    <code>${escapeHtml(item.code)}</code>
                  </div>
                  <p class="code-explain-text">${escapeHtml(item.summary)}</p>
                  ${item.rule ? `<div class="code-explain-rule"><strong>Rule:</strong> ${escapeHtml(item.rule)}</div>` : ''}
                </button>
              </li>`,
          )
          .join('');
        explainPanel.innerHTML = `
          <div class="code-explain-title">Plain-English Breakdown &amp; Writing Rules</div>
          <ol class="code-explain-list">${rowsHtml}</ol>
        `;
      }
      explainPanel.dataset.rendered = 'true';
    }

    explainPanel.setAttribute('aria-hidden', 'false');
    frame.classList.add('is-explain-open');
    explainBtn.classList.add('is-active');
    explainBtn.setAttribute('aria-expanded', 'true');
  });
}

const attachCopyButton = (frame: HTMLElement, codeText: string) => {
  const button = frame.querySelector<HTMLButtonElement>('.code-copy');
  if (!button) return;

  button.addEventListener('click', async () => {
    const originalLabel = button.textContent || 'Copy';

    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(codeText);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = codeText;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        (document as unknown as { execCommand: (cmd: string) => boolean }).execCommand('copy');
        textarea.remove();
      }
      button.textContent = 'Copied';
      button.classList.add('is-copied');
    } catch {
      button.textContent = 'Failed';
    }

    setTimeout(() => {
      button.textContent = originalLabel;
      button.classList.remove('is-copied');
    }, 1400);
  });
};

const INLINE_CHECK_SVG =
  '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
const INLINE_CROSS_SVG =
  '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';

const CALLOUT_SVG_MAP: Record<string, string> = {
  i: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="16" x2="12" y2="11"/><circle cx="12" cy="7.5" r="0.9" fill="currentColor" stroke="none"/></svg>',
  '✓': '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>',
  '✅': '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>',
  '!': '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="6.5" x2="12" y2="13.5"/><circle cx="12" cy="17.5" r="0.9" fill="currentColor" stroke="none"/></svg>',
  '⚠': '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><circle cx="12" cy="17" r="0.8" fill="currentColor" stroke="none"/></svg>',
  '❌': '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
  '🐳': '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>',
};

const SVG_ICON = {
  check: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>',
  warn: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><circle cx="12" cy="17" r="0.8" fill="currentColor" stroke="none"/></svg>',
  code: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>',
  book: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>',
  target: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/></svg>',
  chart: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>',
  sliders: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/></svg>',
  lock: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
  zap: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
  layers: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',
  search: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
} as const;

const SEC_ICON_BY_KEY: Record<string, string> = {
  '✅': SVG_ICON.check,
  '⚠': SVG_ICON.warn,
  '🚫': SVG_ICON.warn,
  '💣': SVG_ICON.warn,
  '🚑': SVG_ICON.warn,
  '💻': SVG_ICON.code,
  '🏭': SVG_ICON.code,
  '🔣': SVG_ICON.code,
  '🔤': SVG_ICON.code,
  '📋': SVG_ICON.book,
  '📖': SVG_ICON.book,
  '📝': SVG_ICON.book,
  '💬': SVG_ICON.book,
  '🎯': SVG_ICON.target,
  '🔍': SVG_ICON.search,
  '📊': SVG_ICON.chart,
  '📈': SVG_ICON.chart,
  '⚙': SVG_ICON.sliders,
  '🔧': SVG_ICON.sliders,
  '📐': SVG_ICON.sliders,
  '🔐': SVG_ICON.lock,
  '🔑': SVG_ICON.lock,
  '🛡': SVG_ICON.lock,
  '💉': SVG_ICON.lock,
  '⚡': SVG_ICON.zap,
  '⏳': SVG_ICON.zap,
  '🔄': SVG_ICON.zap,
  '🔁': SVG_ICON.zap,
  '🚀': SVG_ICON.zap,
  '📦': SVG_ICON.layers,
  '🗂': SVG_ICON.layers,
  '📁': SVG_ICON.layers,
  '🧩': SVG_ICON.layers,
  '🎁': SVG_ICON.layers,
  '🏗': SVG_ICON.layers,
  '🏛': SVG_ICON.layers,
  '🌳': SVG_ICON.layers,
  '🔺': SVG_ICON.layers,
  '🔗': SVG_ICON.layers,
  '🧪': SVG_ICON.layers,
};

const LEADING_EMOJI_RE = /^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]\uFE0F?\s*/u;

function resolveSectionLabelSvg(rawPrefix: string): string {
  for (const ch of rawPrefix) {
    if (SEC_ICON_BY_KEY[ch]) return SEC_ICON_BY_KEY[ch];
  }
  return SVG_ICON.layers;
}

function enhanceSectionLabels(root: ParentNode): void {
  root.querySelectorAll<HTMLElement>('.sec-label').forEach((el) => {
    if (el.dataset.iconified === 'true') return;
    const raw = (el.textContent || '').trim();
    const match = LEADING_EMOJI_RE.exec(raw);
    if (!match) {
      el.dataset.iconified = 'true';
      return;
    }
    const cleanText = raw.slice(match[0].length).trim();
    const svg = resolveSectionLabelSvg(match[0]);
    el.innerHTML = `<span class="sec-label-icon">${svg}</span><span>${escapeHtml(cleanText)}</span>`;
    el.dataset.iconified = 'true';
  });
}

function replaceInlineStatusSymbols(root: ParentNode): void {
  const doc = root.ownerDocument || document;
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      if (parent.closest('pre, code, script, style, button, .code-frame, .quiz-card, .note-i, .card-num')) {
        return NodeFilter.FILTER_REJECT;
      }
      const val = node.nodeValue || '';
      return val.includes('✅') || val.includes('❌') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
    },
  });

  const nodes: Text[] = [];
  let current = walker.nextNode();
  while (current) {
    nodes.push(current as Text);
    current = walker.nextNode();
  }

  nodes.forEach((textNode) => {
    const parts = (textNode.nodeValue || '').split(/([✅❌])/);
    if (parts.length <= 1) return;
    const frag = doc.createDocumentFragment();
    parts.forEach((part) => {
      if (part === '✅' || part === '❌') {
        const badge = doc.createElement('span');
        badge.className = part === '✅' ? 'inline-status-icon is-pass' : 'inline-status-icon is-fail';
        badge.setAttribute('aria-hidden', 'true');
        badge.innerHTML = part === '✅' ? INLINE_CHECK_SVG : INLINE_CROSS_SVG;
        frag.appendChild(badge);
      } else if (part) {
        frag.appendChild(doc.createTextNode(part));
      }
    });
    textNode.parentNode?.replaceChild(frag, textNode);
  });
}

function enhanceCalloutIcons(root: ParentNode): void {
  root.querySelectorAll<HTMLElement>('.note-i, .card-num').forEach((el) => {
    if (el.dataset.iconified === 'true') return;
    const raw = (el.textContent || '').trim();
    const svg = CALLOUT_SVG_MAP[raw];
    if (!svg) return;
    el.innerHTML = svg;
    el.dataset.iconified = 'true';
  });
  enhanceSectionLabels(root);
  replaceInlineStatusSymbols(root);
}

export function enhanceCodeBlocks(root: ParentNode = document) {
  enhanceCalloutIcons(root);
  root.querySelectorAll<HTMLElement>('pre > code').forEach((code) => {
    const pre = code.parentElement;
    if (!pre || pre.closest('.code-frame')) return;
    if (pre.closest('.quiz-card, .quiz-q, .quiz-exp-text')) return;

    const rawText = code.textContent || '';
    if (code.childElementCount === 0) {
      renderCodeLines(code, rawText);
    } else {
      highlightNode(code);
    }
    code.dataset.highlighted = 'true';

    const frame = document.createElement('div');
    frame.className = 'code-frame';
    frame.innerHTML = `
      <div class="code-toolbar">
        <span class="code-lang">Playwright · <span class="code-hint-sub">click any underlined code or Explain</span></span>
        <div class="code-toolbar-actions">
          <button class="code-explain-btn" type="button" aria-expanded="false" aria-label="Explain code line by line">Explain</button>
          <button class="code-copy" type="button" aria-label="Copy code">Copy</button>
        </div>
      </div>
    `;

    const body = document.createElement('div');
    body.className = 'code-frame-body';

    const explainPanel = document.createElement('div');
    explainPanel.className = 'code-explain-panel';
    explainPanel.setAttribute('aria-hidden', 'true');

    pre.parentNode?.insertBefore(frame, pre);
    body.appendChild(pre);
    body.appendChild(explainPanel);
    frame.appendChild(body);

    attachCopyButton(frame, rawText);
    attachExplainToggle(frame, rawText, explainPanel);
    attachTokenClickHandlers(frame, rawText);
  });
}
