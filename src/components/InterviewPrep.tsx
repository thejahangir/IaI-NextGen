import { useEffect, useRef, useState } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { CheckCircle, ChevronLeft, ChevronRight, Lightbulb, RefreshCw, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import { callAI } from '../lib/ai';
import { aiButton, field, PanelError, PanelLoading, PointList, primaryButton, secondaryButton, textButton } from './panelParts';
import SidePanel from './SidePanel';

export interface PrepSkill {
  name: string;
  score?: number;
  workOn?: string;
}

interface PrepQuestion {
  skill: string;
  question: string;
  goodAnswer: string[];
}

interface AnswerReview {
  good: string[];
  missing: string[];
  improve: string;
}

const MAX_ANSWER = 2000;

const FALLBACK = 'Could not create practice questions. Check your connection and try again.';
const REVIEW_FALLBACK = 'Could not check your answer. Check your connection and try again.';

const storageKey = (interviewId: string) => `iai-prep-${interviewId}`;

// Questions are kept for this browser tab, so reopening the page does not use another AI call.
function readSaved(interviewId: string): PrepQuestion[] | null {
  try {
    return JSON.parse(sessionStorage.getItem(storageKey(interviewId)) ?? 'null');
  } catch {
    return null;
  }
}

// Only skills and feedback are sent. Never names or contact details.
const fetchQuestions = async (skills: PrepSkill[]): Promise<PrepQuestion[]> =>
  (await callAI({ skills }, FALLBACK)).questions;

const fetchReview = async ({ skill, question, goodAnswer }: PrepQuestion, answer: string): Promise<AnswerReview> =>
  (await callAI({ review: { skill, question, goodAnswer, answer } }, REVIEW_FALLBACK)).review;

interface InterviewPrepProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  interviewId: string;
  skills: PrepSkill[];
}

/** Right-side panel with AI practice questions, one at a time. Writes them the first time it opens. */
export default function InterviewPrep({ open, onOpenChange, interviewId, skills }: InterviewPrepProps) {
  const [questions, setQuestions] = useState(() => readSaved(interviewId));
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState([] as number[]);
  // Answers and reviews by question number.
  const [answers, setAnswers] = useState({} as Record<number, string>);
  const [reviews, setReviews] = useState({} as Record<number, AnswerReview>);
  const [reviewErrors, setReviewErrors] = useState({} as Record<number, string>);
  const [reviewing, setReviewing] = useState(null as number | null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const busy = useRef(false);
  const heading = useRef(null as HTMLHeadingElement | null);
  const reviewHeading = useRef(null as HTMLHeadingElement | null);
  const shownIndex = useRef(0);
  shownIndex.current = index;

  const load = async () => {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    setError('');
    try {
      const next = await fetchQuestions(skills);
      setQuestions(next);
      setIndex(0);
      setRevealed([]);
      setAnswers({});
      setReviews({});
      setReviewErrors({});
      try {
        sessionStorage.setItem(storageKey(interviewId), JSON.stringify(next));
      } catch {
        // Storage is blocked: the questions last until the page is reloaded.
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : FALLBACK);
    } finally {
      busy.current = false;
      setLoading(false);
    }
  };

  const checkAnswer = async () => {
    if (!questions || reviewing !== null) return;
    const i = index;
    const answer = (answers[i] ?? '').trim();
    if (answer.length < 20) {
      setReviewErrors((all) => ({ ...all, [i]: 'Write at least one full sentence first.' }));
      return;
    }
    setReviewing(i);
    setReviewErrors((all) => ({ ...all, [i]: '' }));
    try {
      const review = await fetchReview(questions[i], answer);
      setReviews((all) => ({ ...all, [i]: review }));
      // Show the review, unless the candidate has moved to another question.
      requestAnimationFrame(() => {
        if (shownIndex.current === i) reviewHeading.current?.focus();
      });
    } catch (err) {
      setReviewErrors((all) => ({ ...all, [i]: err instanceof Error ? err.message : REVIEW_FALLBACK }));
    } finally {
      setReviewing(null);
    }
  };

  useEffect(() => {
    if (open && !questions && !error) load();
  }, [open]);

  // Move focus to the new question, so keyboard and screen reader users follow along.
  const goTo = (i: number) => {
    setIndex(i);
    requestAnimationFrame(() => heading.current?.focus());
  };

  const current = questions?.[index];
  const review = reviews[index];
  const showPoints = revealed.includes(index);
  const last = !!questions && index === questions.length - 1;

  return (
    <SidePanel open={open} onOpenChange={onOpenChange} title="Practice questions" icon={Lightbulb}>
      <div className="flex-1 overflow-y-auto p-6" aria-busy={loading}>
        <PanelLoading show={loading} text="Writing your questions. This can take up to a minute." />
        {error && !loading && <div className="mb-6"><PanelError error={error} onRetry={load} /></div>}

        {current && !loading && (
          <>
            <div className="flex items-center justify-between gap-4">
              <p className="text-sm font-bold text-slate-900">Question {index + 1} of {questions.length}</p>
              <button type="button" aria-disabled={reviewing !== null} onClick={() => reviewing === null && load()} className={textButton}>
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                New Questions
              </button>
            </div>
            <div className="mt-3 flex gap-1" aria-hidden="true">
              {questions.map((_, i) => (
                <span key={i} className={cn('h-1.5 flex-1 rounded-full', i <= index ? 'bg-[#0085F7]' : 'bg-slate-100')} />
              ))}
            </div>

            <span className="mt-8 inline-block px-3 py-1 bg-blue-50 text-blue-700 text-xs font-bold rounded-lg border border-blue-100">{current.skill}</span>
            <h3 ref={heading} tabIndex={-1} className="mt-3 text-xl font-bold leading-relaxed outline-none">{current.question}</h3>

            <label htmlFor="practice-answer" className="mt-6 block text-sm font-bold">Your answer</label>
            <p id="practice-answer-help" className="mt-0.5 text-sm text-slate-900">Type it and get it checked. Or say it aloud and compare it with the key points.</p>
            <textarea
              id="practice-answer"
              aria-describedby="practice-answer-help practice-answer-privacy"
              rows={5}
              maxLength={MAX_ANSWER}
              readOnly={reviewing === index}
              value={answers[index] ?? ''}
              onChange={(e) => setAnswers((all) => ({ ...all, [index]: e.target.value }))}
              className={cn(field, 'mt-3')}
            />
            <p id="practice-answer-privacy" className="mt-2 text-xs text-slate-900">Your answer is sent out to be checked. Leave out personal details.</p>

            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                aria-disabled={reviewing !== null}
                onClick={checkAnswer}
                className={cn(aiButton, 'flex-1 whitespace-nowrap')}
              >
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                {reviewing === index ? 'Checking...' : review ? 'Check Again' : 'Check My Answer'}
              </button>
              <button
                type="button"
                aria-expanded={showPoints}
                onClick={() => setRevealed((all) => (showPoints ? all.filter((i) => i !== index) : [...all, index]))}
                className={cn(secondaryButton, 'flex-1 whitespace-nowrap')}
              >
                {showPoints ? 'Hide Key Points' : 'Show Key Points'}
              </button>
            </div>
            <p role="alert" className={reviewErrors[index] ? 'mt-3 text-sm text-red-600' : 'sr-only'}>{reviewErrors[index]}</p>

            {showPoints && (
              <div className="mt-6 rounded-2xl bg-slate-50 border border-slate-100 p-5">
                <h4 className="text-sm font-bold">Key points to cover</h4>
                <ul className="mt-3 space-y-2.5">
                  {current.goodAnswer.map((point, i) => (
                    <li key={i} className="flex gap-2.5 text-sm text-slate-700 leading-relaxed">
                      <CheckCircle className="mt-0.5 w-4 h-4 shrink-0 text-emerald-600" aria-hidden="true" />
                      {point}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {review && reviewing !== index && (
              <div className="mt-6 rounded-2xl border border-slate-200 p-5">
                <h4 ref={reviewHeading} tabIndex={-1} className="font-bold outline-none">Feedback on your answer</h4>
                <dl className="mt-4 space-y-4 text-sm leading-relaxed">
                  <PointList title="What was good" className="text-emerald-600" points={review.good} empty="Nothing to highlight yet. Use the key points to get started." />
                  <PointList title="What was missing" className="text-red-600" points={review.missing} empty="Nothing important." />
                  <PointList title="How to improve" className="text-blue-600" points={[review.improve]} />
                </dl>
              </div>
            )}
          </>
        )}
      </div>

      {current && !loading && (
        <div className="p-4 border-t border-slate-200/60 bg-slate-50 shrink-0">
          <div className="flex gap-3">
            <button type="button" disabled={index === 0} onClick={() => goTo(index - 1)} className={cn(secondaryButton, 'flex-1')}>
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              Previous
            </button>
            {last ? (
              <Dialog.Close className={cn(primaryButton, 'flex-1')}>Finish</Dialog.Close>
            ) : (
              <button type="button" onClick={() => goTo(index + 1)} className={cn(primaryButton, 'flex-1')}>
                Next
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
          <p className="mt-3 text-center text-xs text-slate-900">These are suggestions, so they can be wrong. Your interviewer may ask different questions.</p>
        </div>
      )}
    </SidePanel>
  );
}
