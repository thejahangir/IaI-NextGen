import { useEffect, useState } from 'react';
import { BookOpen, CheckCircle2, Compass, Layers, RefreshCw, Sparkles } from 'lucide-react';
import { callAI, useAI } from '../lib/ai';
import type { AssignedInterview, InterviewRequest } from '../lib/interviews';
import { CandidateBrief } from './InterviewerAITools';
import { PanelError, PanelLoading, PointList, secondaryButton, textButton } from './panelParts';
import SidePanel from './SidePanel';

// ---- Screen 1: Pre-Interview Question & Rubric Kit (InterviewerDashboard) ----

interface InterviewerGuideData {
  focusPlan: string;
  questions: {
    skill: string;
    question: string;
    strongSignal: string;
    weakSignal: string;
  }[];
}

const GUIDE_FALLBACK = 'Could not generate an interviewer question kit right now. Check your connection and try again.';

export function InterviewerGuidePanel({
  open,
  onOpenChange,
  interview,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  interview: AssignedInterview | null;
}) {
  const storageKey = interview ? `iai-guide-${interview.id}` : '';
  const [data, setData] = useState<InterviewerGuideData | null>(null);
  const { loading, error, run } = useAI(GUIDE_FALLBACK);

  const generate = () => {
    if (!interview) return;
    void run(async () => {
      const res = await callAI(
        {
          interviewerGuide: {
            skills: interview.skills.slice(0, 6),
            experience: (interview.experience || '').slice(0, 80),
          },
        },
        GUIDE_FALLBACK
      );
      const next = res.interviewerGuide as InterviewerGuideData;
      setData(next);
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Ignore storage errors.
      }
    });
  };

  useEffect(() => {
    if (!interview) {
      setData(null);
      return;
    }
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null');
      setData(saved);
      if (open && !saved) generate();
    } catch {
      setData(null);
      if (open) generate();
    }
  }, [open, interview?.id]);

  return (
    <SidePanel open={open} onOpenChange={onOpenChange} title="AI Interview Guide" icon={BookOpen}>
      <div className="flex-1 overflow-y-auto p-6 space-y-6" aria-busy={loading}>
        {interview && (
          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-blue-600 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              Your interview plan
            </p>
            <h3 className="text-base font-bold text-slate-800 mt-1">{interview.candidateName}</h3>
            <p className="text-xs text-slate-900 mt-0.5">
              {interview.skills.join(', ')} {interview.experience ? `• ${interview.experience}` : ''}
            </p>
          </div>
        )}

        {interview && <CandidateBrief interview={interview} />}

        <PanelLoading show={loading} text="Writing follow-up questions and a scoring guide..." />
        {!loading && <PanelError error={error} onRetry={generate} />}

        {data && !loading && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900">How to use the 60 minutes</h4>
              <button type="button" onClick={generate} className={textButton}>
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                Regenerate
              </button>
            </div>

            <p className="text-sm text-slate-700 leading-relaxed bg-blue-50/50 border border-blue-100 rounded-2xl p-4">
              {data.focusPlan}
            </p>

            <div className="space-y-4">
              {data.questions.map((q, idx) => (
                <div key={idx} className="rounded-2xl border border-slate-200 p-4 space-y-2.5 bg-white">
                  <span className="inline-block px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-700 text-xs font-bold">
                    {q.skill}
                  </span>
                  <p className="text-sm font-bold text-slate-800 leading-snug">{q.question}</p>
                  <div className="pt-2 border-t border-slate-100 space-y-1.5 text-xs">
                    <p className="text-emerald-700">
                      <strong>What a 5 out of 5 looks like:</strong> {q.strongSignal}
                    </p>
                    <p className="text-rose-700">
                      <strong>What a 2 out of 5 looks like:</strong> {q.weakSignal}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <button type="button" onClick={() => onOpenChange(false)} className={`${secondaryButton} w-full`}>
              Close Guide
            </button>
          </div>
        )}
      </div>
    </SidePanel>
  );
}

// ---- Screen 2: Pre-Pickup Scope & Fit Preview (InterviewerPickupSchedule) ----

interface PickupMatchData {
  fitSummary: string;
  depthExpectation: string;
  focusTips: string[];
}

const PICKUP_FALLBACK = 'Could not evaluate request fit right now. Check your connection and try again.';

export function PickupScopePanel({
  open,
  onOpenChange,
  request,
  panelistSkills,
  bookedCountOnDay,
  onConfirmPickup,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  request: InterviewRequest | null;
  panelistSkills: string[];
  bookedCountOnDay: number;
  onConfirmPickup: (req: InterviewRequest) => void;
}) {
  const [data, setData] = useState<PickupMatchData | null>(null);
  const { loading, error, run } = useAI(PICKUP_FALLBACK);

  const analyze = () => {
    if (!request) return;
    void run(async () => {
      const res = await callAI(
        {
          pickupMatch: {
            panelistSkills: panelistSkills.slice(0, 20),
            bookedCountOnDay,
            request: {
              skills: request.skills.slice(0, 8),
              experience: (request.experience || '').slice(0, 80),
            },
          },
        },
        PICKUP_FALLBACK
      );
      setData(res.pickupMatch as PickupMatchData);
    });
  };

  useEffect(() => {
    setData(null);
    if (open && request) analyze();
  }, [open, request?.id]);

  return (
    <SidePanel open={open} onOpenChange={onOpenChange} title="Check before you pick up" icon={Layers}>
      <div className="flex-1 overflow-y-auto p-6 space-y-6" aria-busy={loading}>
        {request && (
          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider text-blue-600 flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5" aria-hidden="true" />
              About this interview request
            </p>
            <p className="text-sm font-bold text-slate-800">{request.skills.join(', ')}</p>
            <p className="text-xs text-slate-900">
              Experience: {request.experience || 'Not specified'} • {bookedCountOnDay} existing {bookedCountOnDay === 1 ? 'slot' : 'slots'} on this date
            </p>
          </div>
        )}

        <PanelLoading show={loading} text="Checking how well this fits your skills..." />
        {!loading && <PanelError error={error} onRetry={analyze} />}

        {data && !loading && (
          <div className="space-y-6">
            <p className="text-sm text-slate-700 leading-relaxed bg-blue-50/50 border border-blue-100 rounded-2xl p-4">
              {data.fitSummary}
            </p>

            <div className="rounded-2xl border border-slate-200 p-4 space-y-1.5 bg-white">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-700">Expected level</p>
              <p className="text-sm text-slate-700 leading-relaxed">{data.depthExpectation}</p>
            </div>

            <dl className="text-sm">
              <PointList
                title="Topics to ask about first"
                className="text-emerald-700"
                points={data.focusTips}
                empty="Start with how the system is built and how problems are found and fixed."
              />
            </dl>

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button type="button" onClick={() => onOpenChange(false)} className={`${secondaryButton} flex-1`}>
                Back
              </button>
              {request && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenChange(false);
                    onConfirmPickup(request);
                  }}
                  className="min-h-9 py-1.5 px-4 text-sm flex-1 inline-flex items-center justify-center gap-2 rounded-xl font-bold bg-[#0085F7] hover:bg-[#0085F7]/90 text-white shadow-sm shadow-[#0085F7]/20"
                >
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  Pick Up Interview
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </SidePanel>
  );
}
