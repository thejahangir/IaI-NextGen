import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Bot, Info, RotateCcw, Send, Sparkles, User } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { callAI } from '../lib/ai';
import {
  cellText, describe, fillAnswer, hideNames, loadDatasets, peopleIn, runQuery, words,
  type Dataset, type Field, type Query, type QueryResult, type Role,
} from '../lib/assistData';

const FALLBACK = 'IaI Assist could not answer right now. Please try again.';

/** First questions to try, for each user type. */
const STARTERS: Record<Role, string[]> = {
  'Candidate': ['When is my next interview?', 'How many open jobs ask for React?', 'What is my average interview score?', 'Which companies viewed my profile?'],
  'Interviewer': ['How many interviews do I have next week?', 'How many interviews are waiting for an interviewer?', 'On which days have I added free times?', 'What skills do my interviews test most?'],
  'SuperAdmin': ['How many interviews are booked next week?', 'How many candidates have React skills?', 'Which skill do most candidates have?', 'How many interviewers take new interviews?'],
  'Account Manager': ['How many interviews are booked this week?', 'Which companies have open problems?', 'How many jobs are active?', 'How many candidates were selected this month?'],
  'Antern Client': ['How many candidates are in process?', 'How many interviews do we have this week?', 'Which agency sent the most candidates?', 'Which jobs are active?'],
  'Antern Recruiter': ['How many interviews are booked this week?', 'How many jobs are active?', 'Which skill do most candidates have?', 'How many candidates were selected this month?'],
  'Vendor': ['How many of our candidates were selected?', 'Which job has the most of our candidates?', 'How many interviews do our candidates have next week?', 'Which recruiter sent the most candidates?'],
  'Vendor Recruiter': ['How many of our candidates were selected?', 'Which jobs are shared with us?', 'How many interviews do our candidates have next week?', 'How many candidates are waiting for an interview?'],
};

interface Turn {
  id: number;
  question: string;
  /** The question as sent, with names swapped for tags. */
  sentQuestion: string;
  answer?: string;
  results?: QueryResult[];
  suggestions?: string[];
  error?: string;
}

const todayInIndia = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

export default function IaIAssist() {
  const { user } = useAuth();
  const role = (user?.role ?? 'Candidate') as Role;
  const [datasets, setDatasets] = useState<Dataset[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const tags = useRef(new Map<string, string>());
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const nextId = useRef(1);

  const load = () => {
    if (!user) return;
    setLoadError('');
    setDatasets(null);
    loadDatasets(role, user.id)
      .then(setDatasets)
      .catch(() => setLoadError('Your information could not be loaded. Check your connection and try again.'));
  };
  useEffect(load, [user?.id, role]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [turns]);

  const ask = async (raw: string) => {
    const question = raw.trim();
    if (!question || busy || !datasets) return;
    const names = peopleIn(datasets);
    const sentQuestion = hideNames(question, names, tags.current);
    const id = nextId.current++;
    setTurns((all) => [...all, { id, question, sentQuestion }]);
    setText('');
    setBusy(true);
    try {
      // Earlier answers go back without names too.
      const history = turns
        .filter((t) => t.answer)
        .slice(-5)
        .map((t) => ({ question: t.sentQuestion, answer: hideNames(t.answer!, names, tags.current).slice(0, 1500) }));
      const { assist } = await callAI(
        { assist: { role, today: todayInIndia(), question: sentQuestion.slice(0, 600), history, datasets: describe(datasets) } },
        FALLBACK,
      );
      const queries: Query[] = Array.isArray(assist?.queries) ? assist.queries : [];
      const results = queries.map((q) => runQuery(q, datasets, tags.current));
      const answer = fillAnswer(String(assist?.reply ?? ''), results, tags.current);
      setTurns((all) => all.map((t) => (t.id === id ? { ...t, answer, results, suggestions: assist?.suggestions ?? [] } : t)));
    } catch (err) {
      setTurns((all) => all.map((t) => (t.id === id ? { ...t, error: (err as Error).message || FALLBACK } : t)));
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void ask(text);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void ask(text);
    }
  };

  const lastSuggestions = [...turns].reverse().find((t) => t.suggestions?.length)?.suggestions ?? [];
  const ready = Boolean(datasets) && !busy;

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold font-heading text-slate-800">IaI Assist</h1>
          <p className="text-slate-900 mt-2">Ask a question about your interviews, jobs, candidates and more. Answers come from the information your account can see.</p>
        </div>
        {turns.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setTurns([]);
              tags.current.clear();
            }}
            className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl font-bold transition-colors"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            Start Again
          </button>
        )}
      </div>

      <section className="bg-white rounded-3xl shadow-sm border border-slate-200/60 flex flex-col min-h-[60vh]">
        {/* The conversation */}
        <div className="flex-1 p-4 sm:p-6 space-y-6" aria-live="polite">
          {loadError ? (
            <div role="alert" className="rounded-2xl bg-red-50 border border-red-100 p-4 text-sm text-red-700">
              {loadError}{' '}
              <button type="button" onClick={load} className="font-bold underline">Try Again</button>
            </div>
          ) : !datasets ? (
            <p role="status" className="text-slate-900">Reading your information...</p>
          ) : turns.length === 0 ? (
            <div className="max-w-2xl">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-2xl bg-blue-50 border border-blue-100 text-[#0085F7] flex items-center justify-center" aria-hidden="true">
                  <Bot className="w-5 h-5" />
                </span>
                <p className="font-bold text-slate-900">Hello{user?.name ? `, ${user.name.split(' ')[0]}` : ''}. What would you like to know?</p>
              </div>
              <p className="mt-3 text-sm text-slate-900">
                I can count, list and compare: {datasets.map((d) => d.about.toLowerCase()).join(', ')}. I can also tell you where to find things in the app.
              </p>
              <p className="mt-5 text-sm font-bold text-slate-900">Try one of these:</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {STARTERS[role].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void ask(q)}
                    className="min-h-9 py-1.5 px-4 text-sm rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-100 font-bold text-left transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            turns.map((t) => <TurnView key={t.id} turn={t} datasets={datasets} />)
          )}
          {busy && (
            <p role="status" className="flex items-center gap-2 text-sm text-slate-900">
              <Sparkles className="w-4 h-4 text-[#0085F7] animate-pulse" aria-hidden="true" />
              Looking it up...
            </p>
          )}
          <div ref={endRef} />
        </div>

        {/* Follow-up ideas and the question box */}
        <div className="border-t border-slate-100 p-4 sm:p-5 space-y-3">
          {lastSuggestions.length > 0 && !busy && (
            <div className="flex flex-wrap gap-2" aria-label="Questions you could ask next">
              {lastSuggestions.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void ask(q)}
                  className="min-h-7 py-1 px-3 text-xs rounded-xl bg-white hover:bg-slate-50 text-slate-900 border border-slate-200 font-bold text-left transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          )}
          <form onSubmit={onSubmit} className="flex items-end gap-2">
            <label htmlFor="assist-question" className="sr-only">Your question</label>
            <textarea
              id="assist-question"
              ref={inputRef}
              rows={1}
              value={text}
              maxLength={600}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={onKeyDown}
              disabled={!datasets}
              placeholder="Type your question, for example: how many interviews are booked next week?"
              className="flex-1 resize-none max-h-40 px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0085F7]/20 focus:border-[#0085F7] disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!ready || !text.trim()}
              className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 bg-[#0085F7] hover:bg-[#0085F7]/90 text-white rounded-xl font-bold shadow-sm shadow-[#0085F7]/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              Ask
            </button>
          </form>
          <p className="text-xs text-slate-900">
            Names and contact details stay on your device. Only questions and counts are used to write the answer.
          </p>
        </div>
      </section>
    </div>
  );
}

function TurnView({ turn, datasets }: { turn: Turn; datasets: Dataset[]; key?: number }) {
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <div className="flex items-start gap-2 max-w-[85%]">
          <p className="rounded-2xl rounded-tr-md bg-[#0085F7] text-white px-4 py-2.5 text-sm whitespace-pre-line">{turn.question}</p>
          <span className="w-8 h-8 shrink-0 rounded-full bg-slate-100 text-slate-900 flex items-center justify-center" aria-hidden="true">
            <User className="w-4 h-4" />
          </span>
        </div>
      </div>
      {(turn.answer !== undefined || turn.error) && (
        <div className="flex items-start gap-2">
          <span className="w-8 h-8 shrink-0 rounded-full bg-blue-50 border border-blue-100 text-[#0085F7] flex items-center justify-center" aria-hidden="true">
            <Bot className="w-4 h-4" />
          </span>
          <div className="min-w-0 flex-1 space-y-3">
            {turn.error ? (
              <p role="alert" className="rounded-2xl rounded-tl-md bg-red-50 border border-red-100 px-4 py-2.5 text-sm text-red-700">{turn.error}</p>
            ) : (
              <>
                <p className="w-fit max-w-full rounded-2xl rounded-tl-md bg-slate-50 border border-slate-200/70 px-4 py-2.5 text-sm text-slate-900 whitespace-pre-line">{turn.answer}</p>
                {turn.results?.map((r) => <ResultView key={r.id} result={r} datasets={datasets} />)}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function ResultView({ result, datasets }: { result: QueryResult; datasets: Dataset[]; key?: string }) {
  const [open, setOpen] = useState(false);
  if (result.error) return <p className="text-sm text-slate-900">{result.error}</p>;

  const how = (
    <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1 rounded text-xs font-bold text-blue-600 hover:underline underline-offset-4"
      >
        <Info className="w-3.5 h-3.5" aria-hidden="true" />
        {open ? 'Hide How This Was Counted' : 'How This Was Counted'}
      </button>
      {open && <p className="mt-1 text-xs text-slate-900">Counted from {result.described.charAt(0).toLowerCase() + result.described.slice(1)}: {result.total} {result.total === 1 ? 'match' : 'matches'}.</p>}
    </div>
  );

  if (result.groups.length > 0) {
    const top = result.groups[0].count || 1;
    return (
      <div className="rounded-2xl border border-slate-200/70 bg-white p-4 space-y-3 max-w-2xl">
        <ul className="space-y-2">
          {result.groups.map((g) => (
            <li key={g.label} className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-3 text-sm">
              <span className="truncate text-slate-900" title={g.label}>{g.label}</span>
              <span className="h-2 rounded-full bg-slate-100 overflow-hidden" aria-hidden="true">
                <span className="block h-full rounded-full bg-[#0085F7]" style={{ width: `${(g.count / top) * 100}%` }} />
              </span>
              <span className="font-bold text-slate-900 tabular-nums">{g.count}</span>
            </li>
          ))}
        </ul>
        {how}
      </div>
    );
  }

  if (result.rows.length > 0) {
    // Only the columns that have something in them, at most seven.
    const columns: Field[] = result.columns.filter((c) => result.rows.some((r) => cellText(c, r[c.name]) !== '')).slice(0, 7);
    return (
      <div className="rounded-2xl border border-slate-200/70 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left">
                {columns.map((c) => <th key={c.name} scope="col" className="px-3 py-2 font-bold text-slate-900 whitespace-nowrap capitalize">{words(c.name)}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {result.rows.map((row, i) => (
                <tr key={i}>
                  {columns.map((c) => <td key={c.name} className="px-3 py-2 text-slate-900 align-top">{cellText(c, row[c.name])}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="px-3 py-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-slate-900">{result.rows.length < result.total ? `Showing ${result.rows.length} of ${result.total}` : `${result.total} in all`}</span>
          {how}
        </div>
      </div>
    );
  }

  // A count or a number: the answer already says it; show how it was counted.
  return datasets.length ? how : null;
}
