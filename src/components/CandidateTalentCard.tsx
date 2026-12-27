import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, Check, Copy, ExternalLink, Mail, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  dismissPoolInvite,
  newProofLink,
  proofUrl,
  setInPool,
  turnOffProofLink,
  useMyPoolInvites,
  useMyPoolPlace,
  useMyProofLink,
} from '../lib/talent';

const focusRing = 'outline-none focus-visible:ring-3 focus-visible:ring-brand/40';
const smallPrimary = `inline-flex items-center justify-center gap-1.5 min-h-7 py-1 px-3 text-xs bg-brand hover:bg-brand/90 text-white rounded-xl font-bold transition-colors disabled:opacity-60 ${focusRing}`;
const smallSecondary = `inline-flex items-center justify-center gap-1.5 min-h-7 py-1 px-3 text-xs bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl font-bold transition-colors disabled:opacity-60 ${focusRing}`;
const textLink = `inline-flex items-center gap-1 rounded text-xs font-bold text-blue-600 hover:underline underline-offset-4 disabled:opacity-60 ${focusRing}`;

/** The rating needed to join the Second Chance Pool. */
export const POOL_MIN_RATING = 3.5;

/**
 * Proof of Skill link and the Second Chance Pool, on the candidate dashboard.
 * rating: the overall rating, or null before the first scored interview.
 */
export default function CandidateTalentCard({ accountId, rating }: { accountId: string; rating: number | null }) {
  const link = useMyProofLink();
  const pool = useMyPoolPlace();
  const invites = useMyPoolInvites();
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const token = link.items[0] ?? '';
  const inPool = pool.items.length > 0;
  const canJoin = rating !== null && rating >= POOL_MIN_RATING;

  const run = async (what: string, action: () => Promise<void>, done: string, reload: () => Promise<void>) => {
    setBusy(what);
    setMessage(null);
    try {
      await action();
      await reload();
      setMessage({ error: false, text: done });
    } catch (err) {
      setMessage({ error: true, text: (err as Error).message });
    } finally {
      setBusy('');
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(proofUrl(token));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setMessage({ error: true, text: 'Could not copy. Select the link and copy it yourself.' });
    }
  };

  return (
    <section aria-labelledby="share-scores" className="bg-white rounded-3xl shadow-sm border border-slate-200/60 p-6">
      <h2 id="share-scores" className="text-lg font-bold text-slate-800 flex items-center gap-2">
        <BadgeCheck className="w-5 h-5 text-brand-strong" aria-hidden="true" />
        Share Your Scores
      </h2>

      {invites.items.length > 0 && (
        <div className="mt-4 rounded-2xl bg-amber-50 border border-amber-100 p-4">
          <p className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Mail className="w-4 h-4 text-amber-600" aria-hidden="true" />
            {invites.items.length === 1 ? 'An employer invited you to apply' : `${invites.items.length} employers invited you to apply`}
          </p>
          <ul className="mt-2 space-y-2">
            {invites.items.slice(0, 3).map((inv) => (
              <li key={inv.id} className="flex items-start justify-between gap-3">
                <span className="min-w-0 text-sm">
                  <span className="block font-bold text-slate-800 truncate">{inv.title}</span>
                  <span className="block text-slate-900">{inv.company}, {inv.jobCode}</span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <Link to="/dashboard/candidate/apply" className={smallPrimary}>View Job</Link>
                  <button
                    type="button"
                    disabled={busy === inv.id}
                    onClick={() => run(inv.id, () => dismissPoolInvite(inv.id), 'Invite removed.', invites.reload)}
                    className={textLink}
                    aria-label={`Dismiss the invite for ${inv.title}`}
                  >
                    Dismiss
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4">
        <p className="text-sm font-bold text-slate-900">Proof of Skill link</p>
        {rating === null ? (
          <p className="mt-1 text-sm text-slate-900">After your first scored interview, you can share your checked scores with one link.</p>
        ) : link.error ? (
          <p role="alert" className="mt-1 text-sm text-red-700">{link.error}</p>
        ) : token ? (
          <>
            <p className="mt-1 text-sm text-slate-900">Send it with your job applications. It shows your checked scores, never your contact details.</p>
            <input
              readOnly
              value={proofUrl(token)}
              aria-label="Your Proof of Skill link"
              onFocus={(e) => e.currentTarget.select()}
              className="mt-2 w-full min-h-9 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900"
            />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button type="button" onClick={copy} className={smallPrimary}>
                {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                {copied ? 'Copied' : 'Copy Link'}
              </button>
              <a href={proofUrl(token)} target="_blank" rel="noreferrer" className={smallSecondary}>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                Preview
              </a>
              <button
                type="button"
                disabled={busy === 'link'}
                onClick={() => run('link', () => turnOffProofLink(accountId), 'Your link is turned off. Nobody can open it now.', link.reload)}
                className={textLink}
              >
                Turn Off Link
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="mt-1 text-sm text-slate-900">One link that shows any employer your checked scores. Your contact details are never shown.</p>
            <button
              type="button"
              disabled={busy === 'link' || link.loading}
              onClick={() => run('link', () => newProofLink(accountId), 'Your link is ready. Copy it and share it.', link.reload)}
              className={cn(smallPrimary, 'mt-2')}
            >
              Make My Link
            </button>
          </>
        )}
      </div>

      <div className="mt-5 pt-4 border-t border-slate-100">
        <p className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <Users className="w-4 h-4 text-brand-strong" aria-hidden="true" />
          Second Chance Pool
        </p>
        {!canJoin && !inPool ? (
          <p className="mt-1 text-sm text-slate-900">
            Reach {POOL_MIN_RATING} of 5 overall to join. Then other employers can find you, even if a job did not work out.
          </p>
        ) : pool.error ? (
          <p role="alert" className="mt-1 text-sm text-red-700">{pool.error}</p>
        ) : (
          <label className="mt-2 flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={inPool}
              disabled={busy === 'pool' || pool.loading}
              onChange={(e) =>
                run(
                  'pool',
                  () => setInPool(accountId, e.target.checked),
                  e.target.checked ? 'You are in the Second Chance Pool. Employers can now invite you.' : 'You left the Second Chance Pool.',
                  pool.reload,
                )
              }
              className={cn('mt-0.5 w-5 h-5 shrink-0 rounded accent-brand', focusRing)}
            />
            <span className="text-sm text-slate-900">
              <span className="block font-bold">Show me to other employers</span>
              They see your scores and job title, not your name or contact details, and can invite you to apply.
              {inPool && !canJoin && <span className="block mt-1 text-amber-700">Your rating is below {POOL_MIN_RATING} now, so employers do not see you until it goes up.</span>}
            </span>
          </label>
        )}
      </div>

      {message && (
        <p role={message.error ? 'alert' : 'status'} className={cn('mt-3 text-sm', message.error ? 'text-red-700' : 'text-emerald-700 font-bold')}>
          {message.text}
        </p>
      )}
    </section>
  );
}
