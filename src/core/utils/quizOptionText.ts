const NAMED_ENTITIES: Record<string, string> = {
  lt: '<',
  gt: '>',
  amp: '&',
  quot: '"',
  apos: "'",
  nbsp: '\u00A0',
};

function isAsciiLetter(ch: string | undefined): boolean {
  if (!ch) return false;
  const code = ch.codePointAt(0) ?? 0;
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

/** Decode common HTML entities without regex (Sonar S5852 / S2310). */
export function decodeHtmlEntities(text: string): string {
  let out = '';
  let remaining = text;
  while (remaining.length > 0) {
    const amp = remaining.indexOf('&');
    if (amp === -1) {
      out += remaining;
      break;
    }
    out += remaining.slice(0, amp);
    const fromAmp = remaining.slice(amp);
    const semi = fromAmp.indexOf(';');
    if (semi === -1 || semi > 10) {
      out += '&';
      remaining = remaining.slice(amp + 1);
      continue;
    }
    const body = fromAmp.slice(1, semi);
    if (body.startsWith('#')) {
      const hex = body.startsWith('#x') || body.startsWith('#X');
      const code = hex
        ? Number.parseInt(body.slice(2), 16)
        : Number.parseInt(body.slice(1), 10);
      if (Number.isFinite(code)) {
        out += String.fromCodePoint(code);
        remaining = remaining.slice(amp + semi + 1);
        continue;
      }
    } else if (body in NAMED_ENTITIES) {
      out += NAMED_ENTITIES[body];
      remaining = remaining.slice(amp + semi + 1);
      continue;
    }
    out += '&';
    remaining = remaining.slice(amp + 1);
  }
  return out;
}

/**
 * Strip HTML tags without regex backtracking (Sonar S5852 / S2310).
 * Only treats `<` as a tag start when followed by `/` or a letter,
 * so comparisons like `a < b` stay intact.
 */
export function stripHtmlTags(html: string): string {
  let out = '';
  let remaining = html;
  while (remaining.length > 0) {
    const ch = remaining[0];
    const next = remaining[1];
    if (ch === '<' && (next === '/' || isAsciiLetter(next))) {
      const gt = remaining.indexOf('>');
      remaining = gt === -1 ? '' : remaining.slice(gt + 1);
      out += ' ';
      continue;
    }
    out += ch;
    remaining = remaining.slice(1);
  }
  return out;
}

/** Option label with markup removed and entities decoded (plain-text UI). */
export function plainQuizOption(raw: string): string {
  return decodeHtmlEntities(stripHtmlTags(raw)).replace(/\s+/g, ' ').trim();
}

function escapeInlineCodeHtml(snippet: string): string {
  return snippet
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function updateCodeDepth(rawHtml: string, idx: number, depth: number): number {
  const lowerSlice = rawHtml.slice(idx, idx + 7).toLowerCase();
  if (lowerSlice.startsWith('<pre') || lowerSlice.startsWith('<code')) return depth + 1;
  if (lowerSlice.startsWith('</pre>') || lowerSlice.startsWith('</code')) return Math.max(0, depth - 1);
  return depth;
}

function consumeInlineBacktick(rawHtml: string, startIdx: number): { html: string; nextIdx: number } | null {
  const closeIdx = rawHtml.indexOf('`', startIdx + 1);
  if (closeIdx <= startIdx + 1) return null;
  const snippet = rawHtml.slice(startIdx + 1, closeIdx);
  if (snippet.includes('\n')) return null;
  return { html: `<code>${escapeInlineCodeHtml(snippet)}</code>`, nextIdx: closeIdx + 1 };
}

/**
 * Converts Markdown inline backticks (`code`) into <code>code</code> pills
 * without altering existing HTML tags (e.g. <pre>, <code>).
 */
export function formatQuizRichText(rawHtml: string): string {
  if (!rawHtml.includes('`')) return rawHtml;
  let out = '';
  let i = 0;
  let inCodeDepth = 0;

  while (i < rawHtml.length) {
    const ch = rawHtml[i];
    if (ch === '<') {
      inCodeDepth = updateCodeDepth(rawHtml, i, inCodeDepth);
      const gtIdx = rawHtml.indexOf('>', i);
      const end = gtIdx === -1 ? rawHtml.length : gtIdx + 1;
      out += rawHtml.slice(i, end);
      i = end;
      continue;
    }
    if (ch === '`' && inCodeDepth === 0) {
      const converted = consumeInlineBacktick(rawHtml, i);
      if (converted) {
        out += converted.html;
        i = converted.nextIdx;
        continue;
      }
    }
    out += ch;
    i += 1;
  }
  return out;
}

/**
 * Plain labels padded to the same character length so “pick the longest”
 * is not a reliable cue. Uses NBSP + monospace rendering in the UI.
 */
export function displayQuizOptions(rawOptions: readonly string[]): string[] {
  const plains = rawOptions.map(plainQuizOption);
  const lengths = plains.map((p) => [...p].length);
  const maxLen = lengths.length > 0 ? Math.max(...lengths) : 0;
  return plains.map((p, i) => {
    const pad = maxLen - lengths[i];
    return pad > 0 ? p + '\u00A0'.repeat(pad) : p;
  });
}
