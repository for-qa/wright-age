import { create } from 'zustand';
import type { UserProgress } from '../../core/entities/UserProgress';
import type { QuizAnswersByTopic } from '../../core/use-cases/TopicQuizProgressUseCase';
import {
  progressRepository,
  quizActivityRepository,
  toggleTopicCompleteUseCase,
} from '../../data/di/container';
import { topics } from '../../data/static/topics';
import { notifyLearningWrite } from '../../data/cloud/cloudEvents';

const ALL_TOPIC_FILES = topics.map((t) => t.file);

interface ProgressState {
  progress: UserProgress;
  touchedTopics: Record<string, number>;
  quizAnswersByTopic: QuizAnswersByTopic;
  toggleComplete: (topicFile: string, isComplete: boolean) => void;
  touchTopic: (topicFile: string) => void;
  saveQuizAnswer: (topicFile: string, questionKey: string, selectedIdx: number) => void;
  clearQuizAnswers: (topicFile: string) => void;
  hydrateFromStorage: () => void;
}

export const useProgressStore = create<ProgressState>((set) => ({
  progress: progressRepository.getProgress(),
  touchedTopics: quizActivityRepository.getTouchedTopics(),
  quizAnswersByTopic: quizActivityRepository.getAllQuizAnswers(ALL_TOPIC_FILES),
  toggleComplete: (topicFile, isComplete) => {
    if (isComplete) {
      toggleTopicCompleteUseCase.markComplete(topicFile);
    } else {
      toggleTopicCompleteUseCase.markIncomplete(topicFile);
    }
    set({ progress: progressRepository.getProgress() });
    notifyLearningWrite('progress');
  },
  touchTopic: (topicFile) => {
    set((state) => {
      const wasTouched = Boolean(state.touchedTopics[topicFile]);
      const nextTouched = quizActivityRepository.touchTopic(topicFile);
      if (!wasTouched) {
        notifyLearningWrite('progress');
      }
      return { touchedTopics: nextTouched };
    });
  },
  saveQuizAnswer: (topicFile, questionKey, selectedIdx) => {
    const nextTopicAnswers = quizActivityRepository.saveQuizAnswer(
      topicFile,
      questionKey,
      selectedIdx,
    );
    const nextTouched = quizActivityRepository.touchTopic(topicFile);
    set((state) => ({
      touchedTopics: nextTouched,
      quizAnswersByTopic: {
        ...state.quizAnswersByTopic,
        [topicFile]: nextTopicAnswers,
      },
    }));
    notifyLearningWrite('quiz');
  },
  clearQuizAnswers: (topicFile) => {
    quizActivityRepository.clearQuizAnswers(topicFile);
    set((state) => {
      const next = { ...state.quizAnswersByTopic };
      delete next[topicFile];
      return { quizAnswersByTopic: next };
    });
    notifyLearningWrite('quiz');
  },
  hydrateFromStorage: () => {
    set({
      progress: progressRepository.getProgress(),
      touchedTopics: quizActivityRepository.getTouchedTopics(),
      quizAnswersByTopic: quizActivityRepository.getAllQuizAnswers(ALL_TOPIC_FILES),
    });
  },
}));
