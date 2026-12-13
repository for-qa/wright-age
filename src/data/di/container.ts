import { StaticQuizRepository } from '../repositories/StaticQuizRepository';
import { LocalStorageProgressRepo } from '../repositories/LocalStorageProgressRepo';
import { LocalStorageThemeRepo } from '../repositories/LocalStorageThemeRepo';
import { LocalStorageMasteryRepo } from '../repositories/LocalStorageMasteryRepo';
import { LocalStorageQuizActivityRepo } from '../repositories/LocalStorageQuizActivityRepo';

import { GetQuizQuestionsUseCase } from '../../core/use-cases/GetQuizQuestionsUseCase';
import { BuildMockInterviewUseCase } from '../../core/use-cases/BuildMockInterviewUseCase';
import { MuscleMemoryDrillUseCase } from '../../core/use-cases/MuscleMemoryDrillUseCase';
import { SubmitQuizAnswerUseCase } from '../../core/use-cases/SubmitQuizAnswerUseCase';
import { ToggleTopicCompleteUseCase } from '../../core/use-cases/ToggleTopicCompleteUseCase';

// Repositories
const quizRepo = new StaticQuizRepository();
const progressRepo = new LocalStorageProgressRepo();
const themeRepo = new LocalStorageThemeRepo();
const masteryRepo = new LocalStorageMasteryRepo();
const quizActivityRepo = new LocalStorageQuizActivityRepo();

// Use Cases
export const getQuizQuestionsUseCase = new GetQuizQuestionsUseCase(quizRepo);
export const buildMockInterviewUseCase = new BuildMockInterviewUseCase(quizRepo);
export const muscleMemoryDrillUseCase = new MuscleMemoryDrillUseCase(quizRepo);
export const submitQuizAnswerUseCase = new SubmitQuizAnswerUseCase();
export const toggleTopicCompleteUseCase = new ToggleTopicCompleteUseCase(progressRepo);
export const themeRepository = themeRepo;
export const progressRepository = progressRepo;
export const masteryRepository = masteryRepo;
export const quizActivityRepository = quizActivityRepo;
