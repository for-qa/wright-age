export type MasteryBox = 0 | 1 | 2 | 3;

export interface QuestionMasteryRecord {
  readonly correctStreak: MasteryBox;
  readonly attempts: number;
  readonly misses: number;
  readonly lastAnsweredAt: number;
}

export type MasteryMap = Record<string, QuestionMasteryRecord>;

export interface CodeDrill {
  readonly id: string;
  readonly category:
    | 'Syntax & Code Rules'
    | 'Locators & Strict Mode'
    | 'Auto-Wait & Assertions'
    | 'Contexts, Popups & DOM'
    | 'Fixtures & Auth'
    | 'Network, Clock & Modern'
    | 'CI & Live Coding';
  readonly title: string;
  readonly prompt: string;
  readonly starter: string;
  readonly solution: string;
  /** Regex patterns (evaluated on whitespace-collapsed code) that must all match for a pass. */
  readonly requiredPatterns: readonly string[];
  /** Optional ordered regex sequence that must match strictly left-to-right (call order check). */
  readonly orderedPatterns?: readonly string[];
  readonly grammarRule?: string;
  readonly hint: string;
  readonly explanation: string;
  readonly topicFile: string;
}
