import { create } from 'zustand';
import type { MasteryMap } from '../../core/entities/QuestionMastery';
import {
  buildMasteryQuestionId,
  recordQuestionOutcome,
} from '../../core/use-cases/MuscleMemoryDrillUseCase';
import { masteryRepository } from '../../data/di/container';
import { notifyLearningWrite } from '../../data/cloud/cloudEvents';

interface MasteryState {
  records: MasteryMap;
  completedCodeDrills: string[];
  recordAnswer: (topicFile: string, questionText: string, isCorrect: boolean) => void;
  markCodeDrillDone: (drillId: string) => void;
  resetMastery: () => void;
  hydrateFromStorage: () => void;
}

export const useMasteryStore = create<MasteryState>((set) => ({
  records: masteryRepository.getMastery(),
  completedCodeDrills: masteryRepository.getCompletedCodeDrills(),
  recordAnswer: (topicFile, questionText, isCorrect) =>
    set((state) => {
      const id = buildMasteryQuestionId(topicFile, questionText);
      const next = recordQuestionOutcome(state.records, id, isCorrect);
      masteryRepository.saveMastery(next);
      notifyLearningWrite('mastery');
      return { records: next };
    }),
  markCodeDrillDone: (drillId) =>
    set((state) => {
      if (state.completedCodeDrills.includes(drillId)) return state;
      const next = [...state.completedCodeDrills, drillId];
      masteryRepository.saveCompletedCodeDrills(next);
      notifyLearningWrite('drills');
      return { completedCodeDrills: next };
    }),
  resetMastery: () => {
    masteryRepository.resetAll();
    set({ records: {}, completedCodeDrills: [] });
    notifyLearningWrite('mastery');
  },
  hydrateFromStorage: () => {
    set({
      records: masteryRepository.getMastery(),
      completedCodeDrills: masteryRepository.getCompletedCodeDrills(),
    });
  },
}));
