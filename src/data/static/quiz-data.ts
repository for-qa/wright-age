import type { Question } from '../../core/entities/Question';
import { phase1Quizzes } from './quizzes/phase1Quizzes';
import { phase2Quizzes } from './quizzes/phase2Quizzes';
import { phase3Quizzes } from './quizzes/phase3Quizzes';
import { seniorQuizzes } from './quizzes/seniorQuizzes';

function rotateQuestionAnswerPositions(raw: Record<string, Question[]>): Record<string, Question[]> {
  const out: Record<string, Question[]> = {};
  for (const [topic, questions] of Object.entries(raw)) {
    out[topic] = questions.map((q, idx) => {
      if (q.options.length !== 4) return q;
      // Rotate option positions deterministically across A/B/C/D per question index
      const targetPos = (idx + topic.length) % 4;
      if (q.answerIndex === targetPos) return q;
      const reordered = [...q.options];
      const temp = reordered[targetPos];
      reordered[targetPos] = reordered[q.answerIndex];
      reordered[q.answerIndex] = temp;
      return {
        ...q,
        options: reordered,
        answerIndex: targetPos,
      };
    });
  }
  return out;
}

export const quizData: Record<string, Question[]> = rotateQuestionAnswerPositions({
  ...phase1Quizzes,
  ...phase2Quizzes,
  ...phase3Quizzes,
  ...seniorQuizzes,
});
