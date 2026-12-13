import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Question } from '../../../core/entities/Question';
import { seededShuffle } from '../../../core/utils/seededShuffle';
import { displayQuizOptions, formatQuizRichText, plainQuizOption } from '../../../core/utils/quizOptionText';
import { submitQuizAnswerUseCase } from '../../../data/di/container';
import {
  IconBookOpen,
  IconCheckCircle,
  IconLightbulb,
  IconXCircle,
} from '../icons/AppIcons';

interface QuizCardProps {
  question: Question;
  index: number;
  shuffleSeed: string;
  /** Restored from localStorage (original option index), if any. */
  savedSelectedIdx?: number | null;
  /** Optional topic file path for cross-page links (e.g., Mock Interview mode). */
  topicFile?: string;
  /** Optional topic label badge shown in Mock Interview mode. */
  topicLabel?: string;
  onAnswer?: (selectedOriginalIndex: number) => void;
}

/** Options like "Both A and B" break when letters are reshuffled. */
function hasLetterRelativeOption(options: readonly string[]): boolean {
  return options.some((opt) => {
    const plain = plainQuizOption(opt);
    const lower = plain.toLowerCase();
    return (
      /\bboth [A-D]\b/i.test(plain) ||
      /\b[A-D] and [A-D]\b/.test(plain) ||
      lower.includes('all of the above') ||
      lower.includes('none of the above') ||
      /\boptions? [A-D]\b/i.test(plain)
    );
  });
}

export function QuizCard({
  question,
  index,
  shuffleSeed,
  savedSelectedIdx = null,
  topicFile,
  topicLabel,
  onAnswer,
}: Readonly<QuizCardProps>) {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(() => savedSelectedIdx);

  const [shuffledOptions] = useState(() => {
    const labels = displayQuizOptions(question.options);
    const mapped = labels.map((opt, i) => ({ opt, originalIndex: i }));
    if (!shuffleSeed || hasLetterRelativeOption(question.options)) return mapped;
    return seededShuffle(mapped, shuffleSeed);
  });

  const handleSelect = (originalIdx: number) => {
    if (selectedIdx !== null) return;
    setSelectedIdx(originalIdx);
    onAnswer?.(originalIdx);
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (selectedIdx !== null) return;
    const keyMap: Record<string, number> = { '1': 0, '2': 1, '3': 2, '4': 3 };
    const digit = keyMap[event.key];
    if (digit !== undefined) {
      event.preventDefault();
      const option = shuffledOptions[digit];
      if (option) handleSelect(option.originalIndex);
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const buttons = Array.from(
        (event.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>('.quiz-opt:not([disabled])'),
      );
      const current = document.activeElement as HTMLButtonElement;
      const idx = buttons.indexOf(current);
      const next = event.key === 'ArrowDown'
        ? buttons[(idx + 1) % buttons.length]
        : buttons[(idx - 1 + buttons.length) % buttons.length];
      next?.focus();
    }
  };

  const isAnswered = selectedIdx !== null;
  const isCorrect = isAnswered && submitQuizAnswerUseCase.execute(question, selectedIdx);
  const formattedQuestion = formatQuizRichText(question.question);
  const formattedExplanation = question.explanation ? formatQuizRichText(question.explanation) : '';

  return (
    <div className="quiz-card">
      <div className="quiz-q">
        <span className="quiz-num">Q{index + 1}</span>
        {topicLabel && <span className="quiz-topic-pill">{topicLabel}</span>}
        <div className="quiz-q-text" dangerouslySetInnerHTML={{ __html: formattedQuestion }} />
      </div>

      <div
        className="quiz-opts"
        role="radiogroup"
        aria-label={`Question ${index + 1} options`}
        tabIndex={isAnswered ? -1 : 0}
        onKeyDown={handleKeyDown}
      >
        {shuffledOptions.map((item, oi) => {
          let btnClass = 'quiz-opt';
          if (isAnswered) {
            if (item.originalIndex === question.answerIndex) btnClass += ' quiz-correct';
            else if (item.originalIndex === selectedIdx) btnClass += ' quiz-wrong';
          }

          return (
            <button
              key={item.originalIndex}
              type="button"
              className={btnClass}
              role="radio"
              aria-checked={selectedIdx === item.originalIndex}
              onClick={() => handleSelect(item.originalIndex)}
              disabled={isAnswered}
            >
              <span className="quiz-letter">{"ABCD"[oi]}</span>
              <span className="quiz-opt-text">{item.opt}</span>
            </button>
          );
        })}
      </div>

      {isAnswered && (
        <div className={`quiz-fb ${isCorrect ? 'quiz-fb-correct' : 'quiz-fb-wrong'}`}>
          <span className="ui-inline-stat" style={{ justifyContent: 'flex-start', marginBottom: 0 }}>
            {isCorrect ? <IconCheckCircle size={15} /> : <IconXCircle size={15} />}
            <span>{isCorrect ? 'Correct!' : 'The answer is'}</span>
            <span className="quiz-ans">
              {"ABCD"[shuffledOptions.findIndex(o => o.originalIndex === question.answerIndex)]}:{' '}
              {plainQuizOption(question.options[question.answerIndex])}
            </span>
          </span>

          {question.explanation && (
            <div className="quiz-example">
              <span className="quiz-example-label ui-inline-stat" style={{ justifyContent: 'flex-start', marginBottom: 0 }}>
                <IconLightbulb size={14} />
                <span>Explanation:</span>
              </span>
              <div className="quiz-exp-text" dangerouslySetInnerHTML={{ __html: formattedExplanation }} />
              {question.section && (
                <div style={{ marginTop: '0.75rem', fontSize: '13px' }}>
                  {topicFile ? (
                    <Link
                      to={`/pages/${topicFile}`}
                      className="ui-inline-link"
                      style={{ color: 'var(--blue)', fontWeight: 600, textDecoration: 'none' }}
                    >
                      <IconBookOpen size={14} />
                      <span>Review topic lesson →</span>
                    </Link>
                  ) : (
                    <a
                      href={`#${question.section}`}
                      className="ui-inline-link"
                      style={{ color: 'var(--blue)', fontWeight: 600, textDecoration: 'none' }}
                      onClick={(e) => {
                        e.preventDefault();
                        const el = document.getElementById(question.section);
                        if (el) {
                          const headerOffset = 60;
                          const elementPosition = el.getBoundingClientRect().top;
                          const offsetPosition = elementPosition + globalThis.scrollY - headerOffset;
                          globalThis.scrollTo({
                            top: offsetPosition,
                            behavior: 'smooth',
                          });
                          globalThis.history.pushState(null, '', `#${question.section}`);
                        }
                      }}
                    >
                      <IconBookOpen size={14} />
                      <span>Read full topic →</span>
                    </a>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
