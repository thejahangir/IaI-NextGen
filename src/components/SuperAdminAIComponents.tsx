import { useEffect, useState } from 'react';
import {
  Sparkles,
  CheckCircle2,
  Loader2,
  ArrowRight,
  ShieldAlert,
  Lightbulb,
} from 'lucide-react';
import SidePanel from './SidePanel';
import { HelperResult } from './HelperResult';
import { withoutNames } from './HiringAIComponents';
import { PanelError, PanelLoading, PointList, secondaryButton } from './panelParts';
import { callAI, useAI } from '../lib/ai';

export interface AdminBriefingResult {
  headline: string;
  riskLevel: 'Low' | 'Moderate' | 'Elevated' | string;
  highlights: string[];
  nextActions: string[];
}

export interface CandidateTriageResult {
  summary: string;
  strengths: string[];
  watchouts: string[];
  recommendation: string;
}

export interface TaxonomySuggestionItem {
  title: string;
  subtitle: string;
  description: string;
}

export interface TaxonomySuggestResult {
  summary: string;
  suggestions: TaxonomySuggestionItem[];
}

/** A small summary tile. The summary opens in a panel on the right, so the page does not grow. */
export function AdminBriefingCard({
  title,
  subtitle,
  scope,
  summaryData,
  buttonLabel = 'Quick Summary',
  onActionClick,
}: {
  title: string;
  subtitle: string;
  scope: string;
  summaryData: Record<string, unknown>;
  buttonLabel?: string;
  onActionClick?: (action: string) => void;
}) {
  const [result, setResult] = useState<AdminBriefingResult | null>(null);
  const ai = useAI('Could not get the summary right now. Please try again.');

  const runBriefing = () => {
    void ai.run(async () => {
      const res = await callAI(
        { adminBriefing: { scope, summaryData } },
        'Could not get the summary right now. Please try again.'
      );
      if (res.adminBriefing) setResult(res.adminBriefing as AdminBriefingResult);
    });
  };

  return (
    <section className="@container bg-white rounded-2xl border border-border/50 shadow-sm p-4 space-y-3">
      <div className="flex flex-col @md:flex-row @md:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <span className="w-9 h-9 shrink-0 rounded-xl bg-brand/10 text-brand-strong flex items-center justify-center" aria-hidden="true">
            <Sparkles className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900">{title}</h3>
            <p className="text-xs text-slate-900 mt-0.5 line-clamp-2" title={subtitle}>{subtitle}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={runBriefing}
          disabled={ai.loading}
          className="min-h-7 py-1 px-3 text-xs inline-flex items-center justify-center gap-2 bg-blue-50 hover:bg-blue-100 text-brand-strong rounded-xl font-bold transition-colors shrink-0 self-start @md:self-center disabled:opacity-60"
        >
          {ai.loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />}
          {ai.loading ? 'Working...' : result ? 'Refresh Summary' : buttonLabel}
        </button>
      </div>

      <HelperResult
        title={title}
        icon={Sparkles}
        loading={ai.loading}
        error={ai.error}
        ready={!!result}
        onAgain={runBriefing}
        againLabel="Refresh Summary"
        busyText="Reading the numbers..."
      >
        {result && (
          <div className="space-y-5">
            <div className="rounded-xl bg-slate-50 border border-slate-100 px-4 py-3 space-y-2">
              <span
                className={`inline-flex px-2.5 py-1 rounded-full text-xs font-bold ${
                  result.riskLevel === 'Elevated'
                    ? 'bg-rose-100 text-rose-700'
                    : result.riskLevel === 'Moderate'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                Risk: {result.riskLevel}
              </span>
              <p className="text-sm font-semibold text-slate-900">{result.headline}</p>
            </div>

            <div className="space-y-2">
              <h4 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Lightbulb className="w-4 h-4 text-amber-600" aria-hidden="true" />
                What Stands Out
              </h4>
              <ul className="space-y-2">
                {result.highlights.map((item, i) => (
                  <li key={i} className="flex items-start gap-2 text-slate-900">
                    <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2">
              <h4 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                What to Do Next
              </h4>
              <ul className="space-y-2">
                {result.nextActions.map((act, i) => (
                  <li key={i} className="flex items-start justify-between gap-2 text-slate-900">
                    <span className="flex items-start gap-2">
                      <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
                      <span>{act}</span>
                    </span>
                    {onActionClick && (
                      <button
                        type="button"
                        onClick={() => onActionClick(act)}
                        className="text-brand-strong hover:underline font-bold shrink-0 inline-flex items-center gap-0.5"
                      >
                        Go <ArrowRight className="w-3 h-3" aria-hidden="true" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
            <p className="text-xs text-slate-900">The summary can be wrong. Check the numbers before you act on it.</p>
          </div>
        )}
      </HelperResult>
    </section>
  );
}

/** Keys that hold a name, contact detail, link or record id. They never leave the browser. */
const PERSONAL_KEY = /^(name|full_?name|candidate_?name|first_?name|last_?name|interviewer_?name|recruiter(_?name)?|email(_?id)?|phone|mobile(_?number)?|contact.*|address|company(_?name)?|client(_?name)?|vendor(_?name)?|agency(_?name)?|linkedin|github|avatar|photo|.*url|resume.*|id|db_?id|.*_id|.*Id)$/i;
const NAME_KEY = /^(name|full_?name|candidate_?name|first_?name|last_?name)$/i;

/** A copy of the record without names, contact details, links or ids. Names inside free text become "the candidate". */
export function withoutPersonal(subject: Record<string, unknown>): Record<string, unknown> {
  const names = Object.entries(subject).filter(([k, v]) => NAME_KEY.test(k) && typeof v === 'string').map(([, v]) => v as string);
  const clean = (v: unknown, depth: number): unknown => {
    if (typeof v === 'string') return withoutNames(v, names);
    if (Array.isArray(v)) return depth > 3 ? [] : v.slice(0, 30).map((x) => clean(x, depth + 1));
    if (v && typeof v === 'object') {
      if (depth > 3) return {};
      return Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([k]) => !PERSONAL_KEY.test(k)).map(([k, x]) => [k, clean(x, depth + 1)]));
    }
    return v;
  };
  return clean(subject, 0) as Record<string, unknown>;
}

/** Slide-over AI panel for assessing a candidate, panelist, bypass request, or release match. */
export function AdminTriagePanel({
  open,
  onOpenChange,
  title,
  mode,
  subject,
  subjectLabel,
  actionLabel,
  onApplyAction,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  mode: string;
  subject: Record<string, unknown> | null;
  subjectLabel: string;
  actionLabel?: string;
  onApplyAction?: (recommendation: string) => void;
}) {
  const [data, setData] = useState<CandidateTriageResult | null>(null);
  const ai = useAI('Could not analyze this record right now. Please try again.');

  const runTriage = () => {
    if (!subject) return;
    void ai.run(async () => {
      const res = await callAI(
        { candidateTriage: { mode, subject: withoutPersonal(subject) } },
        'Could not analyze this record right now. Please try again.'
      );
      if (res.candidateTriage) setData(res.candidateTriage as CandidateTriageResult);
    });
  };

  useEffect(() => {
    setData(null);
    if (open && subject) runTriage();
  }, [open, subjectLabel]);

  return (
    <SidePanel open={open} onOpenChange={onOpenChange} title={title} icon={Sparkles}>
      <div className="flex-1 overflow-y-auto p-6 space-y-6" aria-busy={ai.loading}>
        {subjectLabel && (
          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-brand-strong">Details being checked</p>
            <p className="text-sm font-bold text-slate-900 mt-1">{subjectLabel}</p>
          </div>
        )}

        <PanelLoading show={ai.loading} text="Checking the details..." />
        {!ai.loading && <PanelError error={ai.error} onRetry={runTriage} />}

        {data && !ai.loading && (
          <div className="space-y-5">
            <p className="text-sm text-slate-700 leading-relaxed bg-blue-50/60 border border-blue-100 rounded-2xl p-4">
              {data.summary}
            </p>

            <dl className="space-y-4 text-sm">
              <PointList
                title="Strengths"
                className="text-emerald-700"
                points={data.strengths}
                empty="No standout strengths captured yet."
              />
              <PointList
                title="Things to check"
                className="text-amber-700"
                points={data.watchouts}
                empty="No big problems found."
              />
            </dl>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-1.5">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-brand-strong" aria-hidden="true" />
                Suggested decision
              </p>
              <p className="text-sm font-semibold text-slate-800">{data.recommendation}</p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button type="button" onClick={() => onOpenChange(false)} className={`${secondaryButton} flex-1`}>
                Close
              </button>
              {actionLabel && onApplyAction && (
                <button
                  type="button"
                  onClick={() => {
                    onApplyAction(data.recommendation);
                    onOpenChange(false);
                  }}
                  className="min-h-9 py-1.5 px-4 text-sm flex-1 inline-flex items-center justify-center gap-2 rounded-xl font-bold bg-brand hover:bg-brand/90 text-white shadow-sm shadow-brand/20"
                >
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  {actionLabel}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </SidePanel>
  );
}

/** Reusable slide-over / modal helper for AI catalog & taxonomy suggestions with 1-click insert. */
export function AdminTaxonomyPanel({
  open,
  onOpenChange,
  title,
  mode,
  contextLabel,
  existingItems,
  onAcceptItem,
  acceptLabel = 'Add to Catalog',
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  mode: string;
  contextLabel: string;
  existingItems: string[];
  /** False when the item was not saved, so it can be tried again. */
  onAcceptItem: (item: TaxonomySuggestionItem) => Promise<boolean | void> | boolean | void;
  acceptLabel?: string;
}) {
  const [data, setData] = useState<TaxonomySuggestResult | null>(null);
  const [added, setAdded] = useState<Record<string, boolean>>({});
  const ai = useAI('Could not generate suggestions right now. Please try again.');

  const generate = () => {
    if (!contextLabel) return;
    setAdded({});
    void ai.run(async () => {
      const res = await callAI(
        { taxonomySuggest: { mode, contextLabel, existingItems } },
        'Could not generate suggestions right now. Please try again.'
      );
      if (res.taxonomySuggest) setData(res.taxonomySuggest as TaxonomySuggestResult);
    });
  };

  useEffect(() => {
    setData(null);
    if (open && contextLabel) generate();
  }, [open, contextLabel, mode]);

  return (
    <SidePanel open={open} onOpenChange={onOpenChange} title={title} icon={Sparkles}>
      <div className="flex-1 overflow-y-auto p-6 space-y-5" aria-busy={ai.loading}>
        <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-brand-strong">Area</p>
          <p className="text-sm font-bold text-slate-900 mt-1">{contextLabel}</p>
        </div>

        <PanelLoading show={ai.loading} text="Getting suggestions..." />
        {!ai.loading && <PanelError error={ai.error} onRetry={generate} />}

        {data && !ai.loading && (
          <div className="space-y-4">
            <p className="text-xs font-medium text-slate-900 bg-blue-50/60 border border-blue-100 rounded-xl p-3">
              {data.summary}
            </p>
            <div className="space-y-3">
              {data.suggestions.map((item, i) => {
                const isDone = Boolean(added[item.title]);
                return (
                  <div key={`${item.title}-${i}`} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-bold text-slate-900">{item.title}</h4>
                        {item.subtitle && (
                          <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold">
                            {item.subtitle}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={isDone}
                        onClick={async () => {
                          if ((await onAcceptItem(item)) === false) return;
                          setAdded((prev) => ({ ...prev, [item.title]: true }));
                        }}
                        className={`min-h-7 py-1 px-3 text-xs rounded-xl font-bold transition-colors shrink-0 ${
                          isDone
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-brand hover:bg-brand/90 text-white'
                        }`}
                      >
                        {isDone ? 'Added' : acceptLabel}
                      </button>
                    </div>
                    <p className="text-xs text-slate-900 leading-relaxed">{item.description}</p>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </SidePanel>
  );
}
