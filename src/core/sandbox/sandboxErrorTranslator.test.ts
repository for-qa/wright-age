import { describe, expect, it } from 'vitest';
import { translateSandboxError } from './sandboxErrorTranslator';

describe('translateSandboxError', () => {
  it('explains equals sign inside object literal', () => {
    const tip = translateSandboxError(
      'Invalid shorthand property initializer',
      "await page.getByRole('button', { name = 'Save' }).click();",
    );
    expect(tip).toContain('colon (:)');
  });

  it('explains assignment to const variable', () => {
    const tip = translateSandboxError('TypeError: Assignment to constant variable.');
    expect(tip).toContain('Change const to let');
  });

  it('explains strict mode multiple element match', () => {
    const tip = translateSandboxError(
      'Strict mode violation: locator resolved to 3 elements',
    );
    expect(tip).toContain('Strict Mode tip');
  });

  it('explains reference error when quotes are missing', () => {
    const tip = translateSandboxError('ReferenceError: Save is not defined');
    expect(tip).toContain("Wrap plain text in quotes");
  });

  it('explains unclosed strings or punctuation errors', () => {
    const tip = translateSandboxError('SyntaxError: missing ) after argument list');
    expect(tip).toContain('Punctuation tip');
  });

  it('returns null for unrecognized messages', () => {
    expect(translateSandboxError('Some completely custom transport failure')).toBeNull();
  });
});
