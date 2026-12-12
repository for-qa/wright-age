import type React from 'react';

/** Handles Tab two-space indentation and Ctrl/Cmd+Enter run shortcut in code textareas. */
export function handleCodeTextareaKeyDown(
  e: React.KeyboardEvent<HTMLTextAreaElement>,
  value: string,
  onChange: (next: string) => void,
  onSubmit?: () => void,
): void {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault();
    onSubmit?.();
    return;
  }
  if (e.key !== 'Tab') return;
  e.preventDefault();
  const target = e.currentTarget;
  const start = target.selectionStart;
  const end = target.selectionEnd;
  const nextValue = `${value.slice(0, start)}  ${value.slice(end)}`;
  onChange(nextValue);
  requestAnimationFrame(() => {
    target.selectionStart = start + 2;
    target.selectionEnd = start + 2;
  });
}
