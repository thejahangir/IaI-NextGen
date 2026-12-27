import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BadgeCheck, Loader2, Star } from 'lucide-react';
import SidePanel from './SidePanel';
import { mailTo } from './homeLinks';
import { fetchSkillProof, type CheckedSkill, type SkillProof } from '../lib/talent';

/** Checked scores as plain bars that cannot be clicked. */
export function ScoreBars({ skills, limit }: { skills: CheckedSkill[]; limit?: number }) {
  const shown = limit ? skills.slice(0, limit) : skills;
  return (
    <ul className="space-y-2.5">
      {shown.map((s) => (
        <li key={s.skill}>
          <span className="flex items-center justify-between gap-3 text-sm">
            <span className="font-bold text-slate-800 truncate">{s.skill}</span>
            <span className="shrink-0 text-slate-900"><span className="font-bold text-slate-800">{s.score}</span> / 5</span>
          </span>
          <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
            <span className="block h-full rounded-full bg-brand" style={{ width: `${Math.min(5, s.score) * 20}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

const monthText = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });

/** What anyone with a Proof of Skill link sees, over the Home page. */
export function SkillProofPanel({ token }: { token: string }) {
  const navigate = useNavigate();
  const [state, setState] = useState<{ loading: boolean; error: string; proof: SkillProof | null }>({ loading: true, error: '', proof: null });

  useEffect(() => {
    let live = true;
    setState({ loading: true, error: '', proof: null });
    fetchSkillProof(token)
      .then((proof) => live && setState({ loading: false, error: '', proof }))
      .catch((err: Error) => live && setState({ loading: false, error: err.message, proof: null }));
    return () => {
      live = false;
    };
  }, [token]);

  const { proof } = state;
  const latest = proof?.skills.reduce((last, s) => (s.at > last ? s.at : last), '') ?? '';

  return (
    <SidePanel open onOpenChange={(open) => !open && navigate('/', { replace: true })} title="Proof of Skill" icon={BadgeCheck}>
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {state.loading ? (
          <p role="status" className="flex items-center gap-2 text-sm text-slate-900">
            <Loader2 className="w-4 h-4 animate-spin text-brand-strong" aria-hidden="true" /> Loading...
          </p>
        ) : state.error ? (
          <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-100 rounded-xl p-3">{state.error}</p>
        ) : !proof ? (
          <div role="status" className="rounded-2xl bg-slate-50 border border-slate-200/70 p-5">
            <p className="font-bold text-slate-800">This link does not work any more</p>
            <p className="mt-1 text-sm text-slate-900">The candidate turned it off or made a new one. Ask them for their latest link.</p>
          </div>
        ) : (
          <>
            <div>
              <p className="text-2xl font-bold font-heading text-slate-800">{proof.name}</p>
              <p className="mt-1 text-sm text-slate-900">{[proof.designation, proof.experience && `${proof.experience} experience`].filter(Boolean).join(', ') || 'Candidate'}</p>
            </div>

            {proof.interviews > 0 ? (
              <>
                <div className="rounded-2xl bg-blue-50 border border-blue-100 p-5 flex items-center gap-4">
                  <Star className="w-9 h-9 shrink-0 fill-amber-400 text-amber-400" aria-hidden="true" />
                  <div>
                    <p className="text-3xl font-bold font-heading text-slate-800">{proof.rating} <span className="text-base font-bold text-slate-900">of 5 overall</span></p>
                    <p className="text-sm text-slate-900">
                      From {proof.interviews} live {proof.interviews === 1 ? 'interview' : 'interviews'} with {proof.interviewers}{' '}
                      expert {proof.interviewers === 1 ? 'interviewer' : 'interviewers'}
                      {latest && `, last in ${monthText(latest)}`}
                    </p>
                  </div>
                </div>
                <section aria-labelledby="proof-skills">
                  <h2 id="proof-skills" className="font-bold text-slate-800 mb-3">Checked skills</h2>
                  <ScoreBars skills={proof.skills} />
                </section>
              </>
            ) : (
              <p className="text-sm text-slate-900 rounded-2xl bg-slate-50 border border-slate-200/70 p-4">No finished interviews yet. Scores show here after the first one.</p>
            )}

            <p className="text-sm text-slate-900 flex gap-2">
              <BadgeCheck className="w-5 h-5 shrink-0 text-emerald-600" aria-hidden="true" />
              These scores come from 60-minute live video interviews by IAmInterviewed's expert interviewers. The candidate cannot change them.
            </p>

            <div className="flex flex-wrap gap-3 pt-2 border-t border-slate-100">
              <a
                href={mailTo('I saw a Proof of Skill link and want to hire with IAmInterviewed')}
                className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center justify-center rounded-xl font-bold bg-brand text-white hover:bg-brand/90 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-brand/40"
              >
                Hire With Us
              </a>
              <Link
                to="/register"
                className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center justify-center rounded-xl font-bold border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-brand/40"
              >
                Get Your Own Proof
              </Link>
            </div>
          </>
        )}
      </div>
    </SidePanel>
  );
}
