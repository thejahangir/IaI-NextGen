import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, Loader2, MessageCircleQuestion, Sparkles, Wrench } from 'lucide-react';
import { cn } from '@/lib/utils';
import { callAI, useAI } from '../lib/ai';
import { fetchCleanupReport, fetchPlatformFacts, fixCleanupItem, type CleanupItem, type CleanupKind } from '../lib/aiData';
import { useList } from '../lib/jobs';
import { focusRing } from './panelParts';

const card = 'bg-white rounded-2xl border border-blue-100 shadow-sm p-5 space-y-4';
const aiChip = 'inline-flex items-center justify-center gap-2 px-4 py-2 bg-blue-50 hover:bg-blue-100 text-brand-strong rounded-xl text-xs font-bold transition-colors shrink-0 disabled:opacity-60';

// ---- Data clean-up finder ----

const KINDS: Record<CleanupKind, { title: string; why: string; fix?: string; link?: { to: string; label: string } }> = {
  bad_free_time: { title: 'Free times that cannot be read', why: 'Candidates cannot book these times.', fix: 'Delete' },
  client_without_company: {
    title: 'Client logins without a company', why: 'They see no jobs or candidates.',
    link: { to: '/dashboard/superadmin/company/onboard', label: 'Link on Company On Board' },
  },
  stale_interview: {
    title: 'Interviews still scheduled after 2 days', why: 'They make the numbers wrong.',
    link: { to: '/dashboard/superadmin/interviews', label: 'Open Interviews' },
  },
  duplicate_phone: {
    title: 'Candidates with the same phone number', why: 'They may be the same person twice.',
    link: { to: '/dashboard/superadmin/candidate/registered', label: 'Open Registered Candidates' },
  },
  expired_job: { title: 'Active jobs past their end date', why: 'Candidates may apply to closed jobs.', fix: 'Close job' },
};
const ORDER = Object.keys(KINDS) as CleanupKind[];
const PRIORITY_FALLBACK = 'Could not order the problems right now. Please try again.';

function CleanupRow({ item, onFixed }: { item: CleanupItem; onFixed: () => void; key?: string }) {
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const fix = KINDS[item.kind].fix;
  const save = async () => {
    setSaving(true);
    setError('');
    try {
      await fixCleanupItem(item);
      onFixed();
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  };
  return (
    <li className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-2">
      <div className="min-w-0 text-xs">
        <p className="font-bold text-slate-800 break-words">{item.label || '(empty)'}</p>
        <p className="text-slate-900 break-words">{item.detail}</p>
        {error && <p role="alert" className="text-rose-600">{error}</p>}
      </div>
      {fix && (
        confirming ? (
          <div className="flex gap-2 shrink-0">
            <button type="button" onClick={() => setConfirming(false)} disabled={saving} className="min-h-7 py-1 px-3 text-xs rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-slate-900">Cancel</button>
            <button type="button" onClick={save} disabled={saving} className="min-h-7 py-1 px-3 text-xs rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-100 font-bold text-rose-600 disabled:opacity-60">
              {saving ? 'Saving...' : `Yes, ${fix.toLowerCase()}`}
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirming(true)} className="min-h-7 py-1 px-3 text-xs shrink-0 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 font-bold text-slate-700">{fix}</button>
        )
      )}
    </li>
  );
}

/** SuperAdmin dashboard: records that need attention, two safe fixes, and an AI order of what to fix first. */
export function DataCleanupCard() {
  const navigate = useNavigate();
  const { items, loading, error, reload } = useList(fetchCleanupReport);
  const [openKind, setOpenKind] = useState('' as CleanupKind | '');
  const [priority, setPriority] = useState(null as { summary: string; order: { kind: CleanupKind; why: string }[] } | null);
  const ai = useAI(PRIORITY_FALLBACK);
  const counts = Object.fromEntries(ORDER.map((k) => [k, items.filter((i) => i.kind === k).length])) as Record<CleanupKind, number>;
  const total = items.length;

  const askOrder = () =>
    ai.run(async () => {
      const { cleanupPriorities } = await callAI({ cleanupPriorities: { counts } }, PRIORITY_FALLBACK);
      setPriority(cleanupPriorities);
    });

  return (
    <section aria-labelledby="cleanup-title" className={card}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 id="cleanup-title" className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Wrench className="w-4 h-4 text-brand-strong" aria-hidden="true" />
            Data clean-up
          </h3>
          <p className="text-xs text-slate-900 mt-0.5">Records that need a look. At most 50 of each kind are listed.</p>
        </div>
        {total > 0 && (
          <button type="button" onClick={askOrder} disabled={ai.loading} className={aiChip}>
            {ai.loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />}
            {ai.loading ? 'Thinking...' : 'What to Fix First'}
          </button>
        )}
      </div>

      {error ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-rose-50 border border-rose-100 px-4 py-2.5 text-xs text-rose-600">
          {error}
          <button type="button" onClick={reload} className="font-bold underline">Try Again</button>
        </div>
      ) : loading && total === 0 ? (
        <p role="status" className="text-xs text-slate-900">Checking the data...</p>
      ) : total === 0 ? (
        <p className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl px-4 py-2.5">Nothing to clean up. The data looks tidy.</p>
      ) : (
        <ul className="divide-y divide-slate-100 border-y border-slate-100">
          {ORDER.filter((k) => counts[k] > 0).map((kind) => {
            const info = KINDS[kind];
            const open = openKind === kind;
            return (
              <li key={kind}>
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setOpenKind(open ? '' : kind)}
                  className={cn('w-full flex items-center justify-between gap-3 py-3 text-left rounded-lg', focusRing)}
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-slate-800">{info.title}</span>
                    <span className="block text-xs text-slate-900">{info.why}</span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">{counts[kind]}</span>
                    <ChevronDown className={cn('w-4 h-4 text-slate-900 transition-transform', open && 'rotate-180')} aria-hidden="true" />
                  </span>
                </button>
                {open && (
                  <div className="pb-3">
                    {info.link && (
                      <button type="button" onClick={() => navigate(info.link!.to)} className="mb-1 text-xs font-bold text-brand-strong hover:underline">
                        {info.link.label}
                      </button>
                    )}
                    <ul className="divide-y divide-slate-50 max-h-64 overflow-y-auto pr-1">
                      {items.filter((i) => i.kind === kind).map((item) => (
                        <CleanupRow key={item.id} item={item} onFixed={reload} />
                      ))}
                    </ul>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {ai.error && <p role="alert" className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-100 rounded-xl px-4 py-2.5">{ai.error}</p>}
      {priority && !ai.error && (
        <div className="space-y-2 text-xs">
          <p className="text-sm font-semibold text-slate-800">{priority.summary}</p>
          <ol className="space-y-1.5">
            {priority.order.filter((o) => KINDS[o.kind]).map((o, i) => (
              <li key={o.kind} className="text-slate-700">
                <span className="font-bold">{i + 1}. {KINDS[o.kind].title}:</span> {o.why}
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}

// ---- Ask about the platform ----

const ASK_FALLBACK = 'Could not answer right now. Please try again.';
const EXAMPLES = ['How many interviews were completed in the last 7 days?', 'Which skill has the lowest average rating?', 'How many upcoming interviews have no interviewer?'];

/** SuperAdmin dashboard: a question in plain English, answered from live counts only. */
export function AskPlatformCard() {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState(null as { question: string; answer: string; basedOn: string[]; cannotAnswer: boolean } | null);
  const ai = useAI(ASK_FALLBACK);

  const ask = (text: string) => {
    const q = text.trim().slice(0, 300);
    if (!q) return;
    setQuestion(q);
    ai.run(async () => {
      const facts = await fetchPlatformFacts();
      const { platformAnswer } = await callAI({ platformAnswer: { question: q, facts } }, ASK_FALLBACK);
      setAnswer({ question: q, ...platformAnswer });
    });
  };

  return (
    <section aria-labelledby="ask-title" className={card}>
      <div>
        <h3 id="ask-title" className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <MessageCircleQuestion className="w-4 h-4 text-brand-strong" aria-hidden="true" />
          Ask about the platform
        </h3>
        <p className="text-xs text-slate-900 mt-0.5">Answers come from today's counts and averages only, never from names or contact details.</p>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(question);
        }}
        className="flex flex-col sm:flex-row gap-2"
      >
        <input
          type="text"
          aria-label="Your question"
          value={question}
          maxLength={300}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask a question, such as: how many open jobs need React?"
          className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-4 h-10 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
        />
        <button type="submit" disabled={ai.loading || !question.trim()} className="min-h-9 py-1.5 px-4 text-sm self-center inline-flex items-center justify-center gap-2 bg-primary text-white font-bold rounded-xl hover:bg-primary/90 transition-all disabled:opacity-60">
          {ai.loading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Sparkles className="w-4 h-4" aria-hidden="true" />}
          {ai.loading ? 'Asking...' : 'Ask'}
        </button>
      </form>
      {!answer && !ai.loading && (
        <ul className="flex flex-wrap gap-2" aria-label="Example questions">
          {EXAMPLES.map((example) => (
            <li key={example}>
              <button type="button" onClick={() => ask(example)} className="px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-medium text-slate-900">
                {example}
              </button>
            </li>
          ))}
        </ul>
      )}
      {ai.error && <p role="alert" className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-100 rounded-xl px-4 py-2.5">{ai.error}</p>}
      {answer && !ai.error && !ai.loading && (
        <div role="status" className="rounded-xl bg-slate-50 border border-slate-100 p-4 space-y-2 text-sm">
          <p className="text-xs text-slate-900">{answer.question}</p>
          <p className={cn('leading-relaxed', answer.cannotAnswer ? 'text-amber-800' : 'text-slate-800 font-medium')}>{answer.answer}</p>
          {answer.basedOn.length > 0 && <p className="text-xs text-slate-900">Based on: {answer.basedOn.join('; ')}</p>}
          <p className="text-xs text-slate-900">Answers can be wrong. Check important numbers on their pages.</p>
        </div>
      )}
    </section>
  );
}
