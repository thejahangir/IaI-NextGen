import { useState } from 'react';
import { Loader2, Scale, Sparkles } from 'lucide-react';
import { callAI, useAI } from '../lib/ai';
import { fetchRatingBalance, type RatingBalanceRow } from '../lib/aiData';
import { useList } from '../lib/jobs';
import { PointList } from './panelParts';

const FALLBACK = 'Could not explain your scores right now. Please try again.';

interface Explanation {
  summary: string;
  points: string[];
  tip: string;
}

/** How a gap to other interviewers reads. Small gaps count as in line. */
function gapText(row: RatingBalanceRow) {
  if (row.othersAverage === null) return { text: 'Too few scores to compare', tone: 'text-slate-900' };
  const gap = Math.round((row.myAverage - row.othersAverage) * 10) / 10;
  if (Math.abs(gap) < 0.5) return { text: 'In line with others', tone: 'text-emerald-700' };
  return gap > 0
    ? { text: `${gap.toFixed(1)} higher than others`, tone: 'text-amber-700' }
    : { text: `${Math.abs(gap).toFixed(1)} lower than others`, tone: 'text-rose-700' };
}

/** Interviewer dashboard: average score per skill next to other interviewers, with an AI explanation. */
export default function RatingBalanceCard() {
  const { items: rows, loading, error, reload } = useList(fetchRatingBalance);
  const [explanation, setExplanation] = useState(null as Explanation | null);
  const ai = useAI(FALLBACK);

  const explain = () =>
    ai.run(async () => {
      const { ratingBalance } = await callAI({ ratingBalance: { rows: rows.slice(0, 20) } }, FALLBACK);
      setExplanation(ratingBalance as Explanation);
    });

  return (
    <section aria-labelledby="rating-balance-title" className="bg-white rounded-2xl border border-border/50 shadow-sm p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 id="rating-balance-title" className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Scale className="w-4 h-4 text-brand-strong" aria-hidden="true" />
            My rating balance
          </h2>
          <p className="text-xs text-slate-900 mt-0.5">Your average score for each skill, next to the average of other interviewers.</p>
        </div>
        {rows.length > 0 && (
          <button
            type="button"
            onClick={explain}
            disabled={ai.loading}
            className="min-h-7 py-1 px-3 text-xs inline-flex items-center justify-center gap-2 bg-blue-50 hover:bg-blue-100 text-brand-strong rounded-xl font-bold transition-colors shrink-0 disabled:opacity-60 outline-none focus-visible:ring-3 focus-visible:ring-brand/40"
          >
            {ai.loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />}
            {ai.loading ? 'Explaining...' : explanation ? 'Explain Again' : 'Explain Why'}
          </button>
        )}
      </div>

      {error ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-rose-50 border border-rose-100 px-4 py-2.5 text-xs text-rose-600">
          {error}
          <button type="button" onClick={reload} className="font-bold underline">Try Again</button>
        </div>
      ) : loading ? (
        <p role="status" className="text-xs text-slate-900">Loading your scores...</p>
      ) : rows.length === 0 ? (
        <p className="text-xs text-slate-900">Your balance appears here after you score your first interview.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-slate-900">
              <tr className="border-b border-slate-100">
                <th scope="col" className="py-2 pr-4 font-bold">Skill</th>
                <th scope="col" className="py-2 pr-4 font-bold">Your average</th>
                <th scope="col" className="py-2 pr-4 font-bold">Others' average</th>
                <th scope="col" className="py-2 font-bold">Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => {
                const gap = gapText(row);
                return (
                  <tr key={row.skill}>
                    <th scope="row" className="py-2.5 pr-4 font-bold text-slate-800">{row.skill}</th>
                    <td className="py-2.5 pr-4 text-slate-700">
                      {row.myAverage.toFixed(1)} <span className="text-xs text-slate-900">from {row.myCount} {row.myCount === 1 ? 'score' : 'scores'}</span>
                    </td>
                    <td className="py-2.5 pr-4 text-slate-700">
                      {row.othersAverage === null ? '–' : row.othersAverage.toFixed(1)}{' '}
                      <span className="text-xs text-slate-900">from {row.othersCount} {row.othersCount === 1 ? 'score' : 'scores'}</span>
                    </td>
                    <td className={`py-2.5 text-xs font-bold ${gap.tone}`}>{gap.text}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {ai.error && (
        <p role="alert" className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-100 rounded-xl px-4 py-2.5">{ai.error}</p>
      )}
      {explanation && !ai.error && (
        <div className="space-y-3 pt-3 border-t border-slate-100 text-sm">
          <p className="font-semibold text-slate-800">{explanation.summary}</p>
          <dl className="space-y-3">
            <PointList title="What stands out" className="text-slate-800" points={explanation.points} />
            <PointList title="Tip" className="text-emerald-700" points={[explanation.tip]} />
          </dl>
          <p className="text-xs text-slate-900">A different average can be right when your candidates were different. Suggestions can be wrong.</p>
        </div>
      )}
    </section>
  );
}
