import { useState } from 'react';
import { CheckCircle2, FileEdit, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import { callAI, useAI } from '../lib/ai';
import type { AssignedInterview } from '../lib/interviews';
import { HireSuggestion, notesText } from './InterviewerAITools';
import { aiButton, field, PanelError, primaryButton, secondaryButton } from './panelParts';
import SidePanel from './SidePanel';

const FALLBACK = 'Could not write the feedback. Check your connection and try again.';
const CALIBRATE_FALLBACK = 'Could not check score alignment right now. Try again in a minute.';

interface CalibrationResult {
  status: 'aligned' | 'review';
  headline: string;
  suggestion: string;
}

interface FeedbackWriterProps {
  key?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  interview: AssignedInterview;
  /** Throws an Error whose message can be shown. */
  onSave: (scores: Record<string, number>, didWell: string, workOn: string) => Promise<void>;
}

/** The candidate's name is not needed to write feedback, so it is taken out before the notes are sent. */
const withoutName = (notes: string, name: string) => {
  const parts = name.split(/\s+/).filter((part) => part.length > 1).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  if (!parts) return notes;
  return notes.replace(new RegExp(`(?<!\\p{L})(?:${parts})(?:\\s+(?:${parts}))*(?!\\p{L})`, 'giu'), 'the candidate');
};

/** Side panel: a score for each skill, and notes that become feedback the interviewer edits and approves. Use the interview id as `key`. */
export default function FeedbackWriter({ open, onOpenChange, interview, onSave }: FeedbackWriterProps) {
  // Notes written during the interview fill this in.
  const [notes, setNotes] = useState(() => (interview.didWell ? '' : notesText(interview)));
  const [didWell, setDidWell] = useState(interview.didWell);
  const [workOn, setWorkOn] = useState(interview.workOn);
  const [scores, setScores] = useState(() => Object.fromEntries(interview.scores.map(({ skill, score }): [string, number] => [skill, score])) as Record<string, number>);
  const [short, setShort] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [calibration, setCalibration] = useState<CalibrationResult | null>(null);
  const { loading, error, run } = useAI(FALLBACK);
  const calAI = useAI(CALIBRATE_FALLBACK);

  const checkCalibration = () => {
    if (calAI.loading || loading) return;
    if (interview.skills.some((skill) => !scores[skill]) || !didWell.trim() || !workOn.trim()) {
      setSaveError('Add scores and both feedback fields first to run the check.');
      return;
    }
    setSaveError('');
    void calAI.run(async () => {
      const res = await callAI(
        {
          feedbackCheck: {
            scores: Object.fromEntries(interview.skills.map((skill) => [skill, scores[skill]])),
            didWell: withoutName(didWell.trim(), interview.candidateName).slice(0, 2500),
            workOn: withoutName(workOn.trim(), interview.candidateName).slice(0, 2500),
          },
        },
        CALIBRATE_FALLBACK
      );
      setCalibration(res.feedbackCheck as CalibrationResult);
    });
  };

  const write = () => {
    if (loading) return;
    setShort(notes.trim().length < 20);
    if (notes.trim().length < 20) return;
    run(async () => {
      const { feedback } = await callAI({
        feedback: {
          skill: interview.skills[0],
          interviewType: 'Technical interview',
          notes: withoutName(notes, interview.candidateName).slice(0, 3000),
        },
      }, FALLBACK);
      setDidWell(feedback.didWell);
      setWorkOn(feedback.workOn);
    });
  };

  const save = async () => {
    if (loading || saving) return;
    if (interview.skills.some((skill) => !scores[skill])) {
      setSaveError('Give every skill a score.');
      return;
    }
    if (!didWell.trim() || !workOn.trim()) {
      setSaveError('Fill in both parts of the feedback.');
      return;
    }
    setSaving(true);
    setSaveError('');
    try {
      await onSave(Object.fromEntries(interview.skills.map((skill) => [skill, scores[skill]])), didWell.trim(), workOn.trim());
      onOpenChange(false);
    } catch (err) {
      setSaveError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SidePanel open={open} onOpenChange={onOpenChange} title="Write feedback" icon={FileEdit}>
      <form
        noValidate
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="flex-1 overflow-y-auto p-6" aria-busy={loading}>
          <h3 className="text-xl font-bold">{interview.candidateName}</h3>
          <p className="text-sm text-slate-900">{interview.skills.join(', ')}</p>

          <h4 className="mt-6 text-sm font-bold">Scores</h4>
          <p className="mt-0.5 text-sm text-slate-900">1 is weak, 3 is good enough for the job, 5 is excellent.</p>
          <div className="mt-3 space-y-4">
            {interview.skills.map((skill) => (
              <ScoreInput key={skill} skill={skill} score={scores[skill]} onChange={(score) => setScores((all) => ({ ...all, [skill]: score }))} />
            ))}
          </div>

          <label htmlFor="feedback-notes" className="mt-6 block text-sm font-bold">Your notes</label>
          <p id="feedback-notes-help" className="mt-0.5 text-sm text-slate-900">Short points are fine. AI writes them up clearly and adds nothing new.</p>
          <textarea
            id="feedback-notes"
            aria-describedby="feedback-notes-help feedback-notes-privacy"
            rows={5}
            maxLength={2800}
            readOnly={loading}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="good with hooks, slow to find render bug, did not test edge cases"
            className={cn(field, 'mt-3')}
          />
          <p id="feedback-notes-privacy" className="mt-2 text-xs text-slate-900">Your notes are sent to the AI without the candidate's name. Leave out other personal details.</p>
          <button type="button" aria-disabled={loading} onClick={write} className={cn(aiButton, 'mt-4 w-full')}>
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            {loading ? 'Writing...' : 'Write with AI'}
          </button>
          <p role="alert" className={short ? 'mt-3 text-sm text-red-600' : 'sr-only'}>{short && 'Write a few notes first.'}</p>
          <div className="mt-3"><PanelError error={error} /></div>

          <div className="mt-4 space-y-5 border-t border-slate-100 pt-6">
            <div>
              <label htmlFor="feedback-well" className="block text-sm font-bold text-emerald-600">What went well</label>
              <textarea id="feedback-well" maxLength={2000} rows={5} readOnly={loading} value={didWell} onChange={(e) => setDidWell(e.target.value)} className={cn(field, 'mt-2')} />
            </div>
            <div>
              <label htmlFor="feedback-work" className="block text-sm font-bold text-red-600">What to work on</label>
              <textarea id="feedback-work" maxLength={2000} rows={5} readOnly={loading} value={workOn} onChange={(e) => setWorkOn(e.target.value)} className={cn(field, 'mt-2')} />
            </div>

            <div className="pt-2 space-y-3">
              <button
                type="button"
                aria-disabled={calAI.loading || loading}
                onClick={checkCalibration}
                className={cn(secondaryButton, 'w-full')}
              >
                <Sparkles className="w-4 h-4 text-[#0085F7]" aria-hidden="true" />
                {calAI.loading ? 'Checking Scores...' : 'Check Scores Match Feedback with AI'}
              </button>
              <PanelError error={calAI.error} />
              {calibration && !calAI.loading && (
                <div
                  className={cn(
                    'rounded-2xl border p-4 text-sm space-y-1',
                    calibration.status === 'aligned'
                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                      : 'bg-amber-50/70 border-amber-200 text-amber-900'
                  )}
                >
                  <p className="font-bold flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    {calibration.headline}
                  </p>
                  <p className="text-xs leading-relaxed opacity-90">{calibration.suggestion}</p>
                </div>
              )}
              <HireSuggestion
                interview={interview}
                scores={scores}
                didWell={didWell}
                workOn={workOn}
                onMissing={() => setSaveError('Add scores and both feedback fields first to get a suggestion.')}
              />
            </div>
          </div>
        </div>
        <div className="border-t border-slate-200/60 bg-slate-50 p-4 shrink-0">
          {saveError && <p role="alert" className="mb-3 text-center text-sm font-medium text-red-600">{saveError}</p>}
          <button type="submit" aria-disabled={loading || saving} className={cn(primaryButton, 'w-full')}>{saving ? 'Saving...' : 'Approve and Save'}</button>
          <p className="mt-3 text-center text-xs text-slate-900">Check every sentence. The candidate sees it as soon as you save.</p>
        </div>
      </form>
    </SidePanel>
  );
}

function ScoreInput({ skill, score, onChange }: { key?: string; skill: string; score?: number; onChange: (score: number) => void }) {
  return (
    <fieldset>
      <legend className="text-sm text-slate-700">{skill}</legend>
      <div className="mt-1.5 grid grid-cols-5 gap-2">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className={cn('relative flex h-11 cursor-pointer items-center justify-center rounded-xl border text-sm font-bold transition-colors has-focus-visible:ring-3 has-focus-visible:ring-[#0085F7]/40', score === n ? 'border-[#0085F7] bg-[#0085F7] text-white' : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100')}>
            <input type="radio" name={`score-${skill}`} value={n} checked={score === n} onChange={() => onChange(n)} aria-label={`${skill}: ${n} of 5`} className="absolute inset-0 cursor-pointer opacity-0" />
            {n}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
