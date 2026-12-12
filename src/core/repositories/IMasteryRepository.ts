import type { MasteryMap } from '../entities/QuestionMastery';

export interface IMasteryRepository {
  getMastery(): MasteryMap;
  saveMastery(map: MasteryMap): void;
  getCompletedCodeDrills(): string[];
  saveCompletedCodeDrills(ids: readonly string[]): void;
  resetAll(): void;
}
