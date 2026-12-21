import { useState } from 'react';
import { Check, Copy, FileEdit, Sparkles } from 'lucide-react';
import { callAI, useAI } from '../lib/ai';
import { mySkills } from '../lib/candidateSkills';
import { type Profile } from '../lib/profile';
import { aiButton, field, PanelError, PanelLoading, primaryButton } from './panelParts';
import SidePanel from './SidePanel';

interface RewriteItem {
  original: string;
  improved: string;
  reason: string;
}

interface BulletRewriteResult {
  targetRoleSummary: string;
  highlightSkills: string[];
  rewrites: RewriteItem[];
}

const FALLBACK = 'Could not improve your resume points right now. Check your connection and try again.';

const DEFAULT_BULLETS = [
  'Worked on frontend features in React for internal dashboard',
  'Built REST APIs using Node.js and helped optimize database queries',
  'Collaborated with QA team to fix bugs before production releases',
].join('\n');

/** Side panel to rewrite resume bullets with impact metrics and role tailoring via Gemini. */
export default function ResumeBulletCoach({
  open,
  onOpenChange,
  profile,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: Profile;
}) {
  const [targetRole, setTargetRole] = useState(profile.designation || 'Senior Software Engineer');
  const [rawBullets, setRawBullets] = useState(DEFAULT_BULLETS);
  const [result, setResult] = useState<BulletRewriteResult | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const { loading, error, run } = useAI(FALLBACK);

  const handleRewrite = () => {
    const bullets = rawBullets
      .split('\n')
      .map((line) => line.replace(/^[-*•]\s*/, '').trim())
      .filter(Boolean)
      .slice(0, 8);
    if (!targetRole.trim() || bullets.length === 0) return;

    void run(async () => {
      const data = await callAI(
        {
          bulletRewrite: {
            targetRole: targetRole.trim(),
            bullets,
            skills: mySkills(profile).slice(0, 25),
          },
        },
        FALLBACK
      );
      setResult(data.bulletRewrite);
    });
  };

  const copyBullet = async (idx: number, text: string) => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    await navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1800);
  };

  return (
    <SidePanel open={open} onOpenChange={onOpenChange} title="Improve resume points" icon={FileEdit}>
      <div className="flex-1 overflow-y-auto p-6 space-y-6" aria-busy={loading}>
        <div className="space-y-4">
          <div>
            <label htmlFor="bullet-target-role" className="block text-sm font-bold text-slate-700 mb-1.5">
              Job you are applying for
            </label>
            <input
              id="bullet-target-role"
              type="text"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              placeholder="e.g. Senior Frontend Engineer"
              className={field}
            />
          </div>

          <div>
            <label htmlFor="bullet-raw-lines" className="block text-sm font-bold text-slate-700 mb-1.5">
              Paste up to 8 points from your resume (one per line)
            </label>
            <textarea
              id="bullet-raw-lines"
              rows={5}
              value={rawBullets}
              onChange={(e) => setRawBullets(e.target.value)}
              placeholder="Paste your current resume points here..."
              className={`${field} resize-y`}
            />
          </div>

          <button
            type="button"
            disabled={loading || !targetRole.trim() || !rawBullets.trim()}
            onClick={handleRewrite}
            className={`${primaryButton} w-full`}
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            {loading ? 'Rewriting with Gemini...' : 'Improve my resume points'}
          </button>
        </div>

        <PanelLoading show={loading} text="Rewriting your resume points so they are clearer and stronger..." />
        {!loading && <PanelError error={error} onRetry={handleRewrite} />}

        {result && !loading && (
          <div className="space-y-5 pt-2 border-t border-slate-100">
            <div className="rounded-2xl bg-blue-50/60 border border-blue-100 p-4 space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-blue-700">What we changed</h4>
              <p className="text-sm text-slate-700 leading-relaxed">{result.targetRoleSummary}</p>
              {result.highlightSkills.length > 0 && (
                <div className="pt-2 flex flex-wrap gap-1.5">
                  <span className="text-xs font-bold text-slate-900 mr-1 self-center">Main change:</span>
                  {result.highlightSkills.map((sk) => (
                    <span key={sk} className={`${aiButton} px-2.5 py-1 text-xs rounded-lg`}>
                      {sk}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-3">
              {result.rewrites.map((item, idx) => (
                <div key={idx} className="rounded-2xl border border-slate-200 p-4 space-y-2 bg-white">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs text-slate-900 line-through">{item.original}</p>
                    <button
                      type="button"
                      onClick={() => void copyBullet(idx, item.improved)}
                      className="shrink-0 inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:text-blue-700"
                    >
                      {copiedIdx === idx ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedIdx === idx ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <p className="text-sm font-semibold text-slate-800 leading-relaxed">{item.improved}</p>
                  <p className="text-xs text-emerald-700 font-medium">{item.reason}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </SidePanel>
  );
}
