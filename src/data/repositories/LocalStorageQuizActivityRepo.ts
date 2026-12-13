import type { QuizAnswersByTopic, TopicAnswerMap } from '../../core/use-cases/TopicQuizProgressUseCase';

const TOUCHED_STORAGE_KEY = 'pw-touched-topics';

export function quizAnswersStorageKey(topicFile: string): string {
  return `quiz-answers:${topicFile}`;
}

export class LocalStorageQuizActivityRepo {
  getTouchedTopics(): Record<string, number> {
    try {
      const raw = localStorage.getItem(TOUCHED_STORAGE_KEY);
      if (!raw) return {};
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
      const out: Record<string, number> = {};
      for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
          out[key] = value;
        }
      }
      return out;
    } catch {
      return {};
    }
  }

  touchTopic(topicFile: string): Record<string, number> {
    const next = { ...this.getTouchedTopics(), [topicFile]: Date.now() };
    try {
      localStorage.setItem(TOUCHED_STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* storage unavailable */
    }
    return next;
  }

  getQuizAnswersForTopic(topicFile: string): Record<string, number> {
    try {
      const raw = localStorage.getItem(quizAnswersStorageKey(topicFile));
      if (!raw) return {};
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
      const out: Record<string, number> = {};
      for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof value === 'number' && Number.isInteger(value) && value >= 0) {
          out[key] = value;
        }
      }
      return out;
    } catch {
      return {};
    }
  }

  getAllQuizAnswers(topicFiles: readonly string[]): QuizAnswersByTopic {
    const all: Record<string, TopicAnswerMap> = {};
    for (const file of topicFiles) {
      const answers = this.getQuizAnswersForTopic(file);
      if (Object.keys(answers).length > 0) {
        all[file] = answers;
      }
    }
    return all;
  }

  saveQuizAnswer(topicFile: string, questionKey: string, selectedIdx: number): Record<string, number> {
    const current = this.getQuizAnswersForTopic(topicFile);
    if (Object.hasOwn(current, questionKey)) return current;
    const next = { ...current, [questionKey]: selectedIdx };
    try {
      localStorage.setItem(quizAnswersStorageKey(topicFile), JSON.stringify(next));
    } catch {
      /* storage unavailable */
    }
    return next;
  }

  clearQuizAnswers(topicFile: string): void {
    try {
      localStorage.removeItem(quizAnswersStorageKey(topicFile));
    } catch {
      /* storage unavailable */
    }
  }
}
