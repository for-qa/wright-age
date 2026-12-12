import type { MasteryMap } from '../../core/entities/QuestionMastery';
import type { IMasteryRepository } from '../../core/repositories/IMasteryRepository';

const MASTERY_STORAGE_KEY = 'pw-question-mastery';
const CODE_DRILLS_STORAGE_KEY = 'pw-code-drills';

export class LocalStorageMasteryRepo implements IMasteryRepository {
  getMastery(): MasteryMap {
    try {
      const raw = localStorage.getItem(MASTERY_STORAGE_KEY);
      if (!raw) return {};
      const parsed: unknown = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as MasteryMap)
        : {};
    } catch {
      return {};
    }
  }

  saveMastery(map: MasteryMap): void {
    try {
      localStorage.setItem(MASTERY_STORAGE_KEY, JSON.stringify(map));
    } catch {
      /* ignore quota/private mode */
    }
  }

  getCompletedCodeDrills(): string[] {
    try {
      const raw = localStorage.getItem(CODE_DRILLS_STORAGE_KEY);
      if (!raw) return [];
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  }

  saveCompletedCodeDrills(ids: readonly string[]): void {
    try {
      localStorage.setItem(CODE_DRILLS_STORAGE_KEY, JSON.stringify([...new Set(ids)]));
    } catch {
      /* ignore quota/private mode */
    }
  }

  resetAll(): void {
    try {
      localStorage.removeItem(MASTERY_STORAGE_KEY);
      localStorage.removeItem(CODE_DRILLS_STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }
}
