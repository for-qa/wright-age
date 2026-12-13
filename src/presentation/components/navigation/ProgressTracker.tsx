import { useMemo } from 'react';
import { summarizeSingleTopic } from '../../../core/use-cases/TopicQuizProgressUseCase';
import { getQuizQuestionsUseCase } from '../../../data/di/container';
import { useProgressStore } from '../../store/progressStore';
import { IconCheckCircle, IconSquare } from '../icons/AppIcons';

interface ProgressTrackerProps {
  topicFile: string;
}

export function ProgressTracker({ topicFile }: Readonly<ProgressTrackerProps>) {
  const { progress, quizAnswersByTopic, toggleComplete } = useProgressStore();
  const isComplete = !!progress.completedTopics[topicFile];

  const quizStats = useMemo(() => {
    const questions = getQuizQuestionsUseCase.execute(topicFile);
    return summarizeSingleTopic(
      topicFile,
      questions,
      quizAnswersByTopic[topicFile] ?? {},
      0,
      progress.completedTopics[topicFile] ?? 0,
    );
  }, [progress.completedTopics, quizAnswersByTopic, topicFile]);

  const scrollToQuiz = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    const el = document.getElementById('self-test');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="pg-tracker">
      <label className={`pg-label ${isComplete ? 'pg-done' : ''}`}>
        <input
          type="checkbox"
          className="pg-check"
          checked={isComplete}
          onChange={(e) => toggleComplete(topicFile, e.target.checked)}
        />
        <span className="pg-icon">
          {isComplete ? <IconCheckCircle size={16} /> : <IconSquare size={16} />}
        </span>
        <span className="pg-text">{isComplete ? 'Completed!' : 'Mark as completed'}</span>
      </label>

      {quizStats.totalQuestions > 0 && (
        <a
          href="#self-test"
          className={`pg-quiz-pill${quizStats.answeredCount > 0 ? ' has-answers' : ''}`}
          onClick={scrollToQuiz}
          title="Jump to Self Test quiz"
        >
          {quizStats.answeredCount > 0
            ? `Quiz: ${quizStats.correctCount}/${quizStats.answeredCount} correct (${quizStats.accuracyPercent}%) · ${quizStats.answeredCount}/${quizStats.totalQuestions}`
            : `Self Test: 0/${quizStats.totalQuestions} answered`}
        </a>
      )}
    </div>
  );
}
