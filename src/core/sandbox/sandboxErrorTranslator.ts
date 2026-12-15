interface ErrorRule {
  readonly matches: (msgLower: string, code: string) => boolean;
  readonly tip: string;
}

const ERROR_RULES: readonly ErrorRule[] = [
  {
    matches: (msg, code) =>
      msg.includes('invalid shorthand property initializer') ||
      (msg.includes('unexpected token') && /\{[^=\n{}]+=\s*['"`]/.test(code)),
    tip: "Object syntax tip: inside curly braces { ... }, use a colon (:) instead of equals (=). Example: { name: 'Save' }.",
  },
  {
    matches: (msg) =>
      msg.includes('await is only valid in async') ||
      msg.includes('unexpected reserved word'),
    tip: 'Async/Await tip: put async before ({ page }) => or before the function keyword whenever you use await inside that block.',
  },
  {
    matches: (msg) =>
      msg.includes('is not a function') && /async\s*\(\s*page\s*\)/.test(msg) === false && msg.includes('page.'),
    tip: 'Fixture or method tip: make sure test callbacks use destructured ({ page }) with curly braces, and verify the method spelling.',
  },
  {
    matches: (msg) => msg.includes('assignment to constant variable'),
    tip: 'Variable tip: labels declared with const cannot be reassigned later with =. Change const to let if the value must update.',
  },
  {
    matches: (msg) => msg.includes('strict mode violation') || msg.includes('resolved to '),
    tip: "Strict Mode tip: this locator matched more than 1 element. Add { name: '...' }, chain .filter({ hasText: '...' }), or pick .first().",
  },
  {
    matches: (msg) => msg.includes('is not defined'),
    tip: "Name tip: JavaScript cannot find that variable or word. Wrap plain text in quotes ('...') or check your spelling and capitalization.",
  },
  {
    matches: (msg) =>
      msg.includes('unterminated string') ||
      msg.includes('unexpected end of input') ||
      msg.includes('missing ) after argument list') ||
      msg.includes('unexpected token'),
    tip: "Punctuation tip: look for an unclosed quote (' \" `), missing comma (,) between items, or a missing closing bracket ) or }.",
  },
  {
    matches: (msg) => msg.includes('timed out') || msg.includes('expected'),
    tip: 'Assertion tip: check that previous button clicks or inputs finished (with await) and verify exact text or regex /text/i.',
  },
];

/**
 * Translates raw JavaScript / Playwright runtime error messages into plain-English coding rule tips.
 */
export function translateSandboxError(rawMessage: string, sourceCode = ''): string | null {
  const lower = rawMessage.toLowerCase();

  for (const rule of ERROR_RULES) {
    if (rule.matches(lower, sourceCode)) {
      return rule.tip;
    }
  }

  return null;
}
