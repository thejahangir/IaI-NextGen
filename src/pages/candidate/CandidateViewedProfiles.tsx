import React, { useEffect, useState } from 'react';
import { 
  Building2, 
  Unlock, 
  Lock, 
  Clock,
  LayoutGrid,
  List as ListIcon,
  Sparkles,
  RefreshCw
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { callAI, useAI } from '../../lib/ai';
import { mySkills } from '../../lib/candidateSkills';
import { useProfile } from '../../lib/profile';
import { PanelError, PanelLoading, PointList, secondaryButton, textButton } from '../../components/panelParts';
import SidePanel from '../../components/SidePanel';
import { cn } from '@/lib/utils';
import { supabase, formatRelativeTime } from '../../../lib/supabase';

interface ViewInsightData {
  summary: string;
  unlockDrivers: string[];
  profileTweaks: string[];
  targetCompaniesTip: string;
}

const INSIGHT_FALLBACK = 'Could not analyze profile views right now. Check your connection and try again.';

const COLOR_BADGES = [
  'bg-blue-50 text-blue-600 border-blue-100',
  'bg-indigo-50 text-indigo-600 border-indigo-100',
  'bg-emerald-50 text-emerald-600 border-emerald-100',
  'bg-rose-50 text-rose-600 border-rose-100',
  'bg-amber-50 text-amber-600 border-amber-100',
];

export default function CandidateViewedProfiles() {
  const { user } = useAuth();
  const { profile } = useProfile();
  const [profileViews, setProfileViews] = useState<any[]>([]);
  const [viewMode, setViewMode] = React.useState<'grid' | 'list'>('grid');
  const [insightOpen, setInsightOpen] = useState(false);
  const [insight, setInsight] = useState<ViewInsightData | null>(null);
  const { loading: aiLoading, error: aiError, run: runAI } = useAI(INSIGHT_FALLBACK);

  const analyzeViews = () => {
    if (profileViews.length === 0) return;
    void runAI(async () => {
      const res = await callAI(
        {
          viewInsight: {
            views: profileViews.slice(0, 30).map((v) => ({
              company: v.company,
              designation: v.designation,
              hasAccess: Boolean(v.hasAccess),
            })),
            skills: mySkills(profile).slice(0, 20),
          },
        },
        INSIGHT_FALLBACK
      );
      setInsight(res.viewInsight as ViewInsightData);
    });
  };

  useEffect(() => {
    if (insightOpen && !insight && !aiError && profileViews.length > 0) {
      analyzeViews();
    }
  }, [insightOpen, profileViews.length]);

  useEffect(() => {
    const loadViews = async () => {
      let query = supabase
        .from('candidate_profile_views')
        .select('id, company_name, designation, job_code, has_access, viewed_at')
        .order('viewed_at', { ascending: false });
      if (user?.id) {
        query = query.or(`candidate_account_id.eq.${user.id},candidate_account_id.is.null`);
      }
      const { data } = await query;
      setProfileViews(
        (data ?? []).map((v: any, idx: number) => ({
          id: v.id,
          company: v.company_name,
          designation: v.designation,
          jobCode: v.job_code,
          hasAccess: Boolean(v.has_access),
          viewedAt: formatRelativeTime(v.viewed_at),
          companyColor: COLOR_BADGES[idx % COLOR_BADGES.length],
        }))
      );
    };
    void loadViews();
  }, [user?.id]);

  return (
    <div className="w-full space-y-8 pb-12">
      
      {/* Header & Toggle */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <h1 className="text-3xl font-bold font-heading text-slate-800 flex items-center gap-3">
            Who Viewed Your Profile
            <span className="px-3 py-1 bg-blue-100 text-[#0085F7] text-sm font-bold rounded-full">
              {profileViews.length} Views
            </span>
          </h1>
          <p className="text-slate-900 mt-1">
            Track which companies and recruiters are actively looking at your resume.
          </p>
        </div>

        {/* Action + View Toggle */}
        <div className="flex items-center gap-3 self-start shrink-0">
          {profileViews.length > 0 && (
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => setInsightOpen(true)}
              className="min-h-9 py-1.5 px-4 text-sm bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-100 rounded-xl font-bold transition-colors inline-flex items-center gap-2"
            >
              <Sparkles className="w-4 h-4 text-[#0085F7]" aria-hidden="true" />
              AI View Summary
            </button>
          )}

        {/* View Toggle */}
        <div className="flex p-1 bg-slate-100 rounded-xl border border-slate-200/60">
          <button
            onClick={() => setViewMode('grid')}
            className={cn(
              "p-2 rounded-lg transition-all",
              viewMode === 'grid' 
                ? "bg-white text-[#0085F7] shadow-sm" 
                : "text-slate-900 hover:text-[#0085F7]"
            )}
          >
            <ListIcon className="w-5 h-5" />
          </button>
          <button
            onClick={() => setViewMode('list')}
            className={cn(
              "p-2 rounded-lg transition-all",
              viewMode === 'list' 
                ? "bg-white text-[#0085F7] shadow-sm" 
                : "text-slate-900 hover:text-[#0085F7]"
            )}
          >
            <LayoutGrid className="w-5 h-5" />
          </button>
        </div>
        </div>
      </div>

      <SidePanel open={insightOpen} onOpenChange={setInsightOpen} title="Who viewed your profile" icon={Sparkles}>
        <div className="flex-1 overflow-y-auto p-6 space-y-6" aria-busy={aiLoading}>
          <PanelLoading show={aiLoading} text="Looking at which companies viewed and unlocked your profile..." />
          {!aiLoading && <PanelError error={aiError} onRetry={analyzeViews} />}

          {insight && !aiLoading && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-blue-600">
                  Recruiter Interest Pattern
                </span>
                <button type="button" onClick={analyzeViews} className={textButton}>
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  Refresh
                </button>
              </div>

              <p className="text-sm text-slate-700 leading-relaxed bg-blue-50/50 border border-blue-100 rounded-2xl p-4">
                {insight.summary}
              </p>

              <dl className="space-y-5 text-sm">
                <PointList
                  title="Why recruiters are viewing your profile"
                  className="text-slate-800"
                  points={insight.unlockDrivers}
                />
                <PointList
                  title="Profile tweaks to boost unlocks"
                  className="text-emerald-700"
                  points={insight.profileTweaks}
                />
              </dl>

              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900">Follow-up tip</h4>
                <p className="text-sm text-slate-700 leading-relaxed">{insight.targetCompaniesTip}</p>
                <Link
                  to="/dashboard/candidate/apply"
                  className="inline-block mt-1 text-xs font-bold text-[#0085F7] hover:underline"
                >
                  Browse Matching Open Jobs →
                </Link>
              </div>

              <button type="button" onClick={() => setInsightOpen(false)} className={`${secondaryButton} w-full`}>
                Done
              </button>
            </div>
          )}
        </div>
      </SidePanel>

      {/* Main Layout Area */}
      {profileViews.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center shadow-sm border border-slate-200">
          <p className="font-bold text-slate-800">Nobody has viewed your profile yet</p>
          <p className="mt-1 text-sm text-slate-900">Apply for jobs so that recruiters can see your profile.</p>
        </div>
      ) : viewMode === 'grid' ? (
        /* ================= DATA GRID (TABLE) VIEW ================= */
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm animate-in fade-in slide-in-from-bottom-2 duration-300">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-900 uppercase tracking-wider">
                  <th className="px-6 py-4">Company</th>
                  <th className="px-6 py-4">Designation</th>
                  <th className="px-6 py-4">Job Code</th>
                  <th className="px-6 py-4 text-center">Has Access</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {profileViews.map((view) => (
                  <tr key={view.id} className="hover:bg-slate-50/50 transition-colors group">
                    {/* Company Column */}
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-4">
                        <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center border shrink-0", view.companyColor)}>
                          <Building2 className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-slate-800 group-hover:text-[#0085F7] transition-colors">
                            {view.company}
                          </h3>
                          <div className="flex items-center gap-1 mt-0.5 text-xs font-medium text-slate-900">
                            <Clock className="w-3 h-3 text-slate-900" />
                            {view.viewedAt}
                          </div>
                        </div>
                      </div>
                    </td>
                    
                    {/* Designation Column */}
                    <td className="px-6 py-4">
                      <span className="text-sm font-medium text-slate-700">{view.designation}</span>
                    </td>
                    
                    {/* Job Code Column */}
                    <td className="px-6 py-4">
                      {view.jobCode ? (
                        <span className="text-xs font-bold text-slate-900 bg-slate-100 px-2 py-1 rounded-md border border-slate-200">
                          {view.jobCode}
                        </span>
                      ) : (
                        <span className="text-sm text-slate-900">None</span>
                      )}
                    </td>
                    
                    {/* Has Access Column */}
                    <td className="px-6 py-4">
                      <div className="flex justify-center">
                        {view.hasAccess ? (
                          <div className="flex items-center gap-1.5 text-emerald-600 bg-emerald-50 px-3 py-1.5 rounded-full border border-emerald-100">
                            <Unlock className="w-3.5 h-3.5" />
                            <span className="text-xs font-bold">Unlocked</span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 text-slate-900 bg-slate-100 px-3 py-1.5 rounded-full border border-slate-200">
                            <Lock className="w-3.5 h-3.5" />
                            <span className="text-xs font-bold">Limited</span>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* ================= SOCIAL COMMENT FEED (LIST) VIEW ================= */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
          {profileViews.map((view) => (
            <div key={view.id} className="flex gap-4 p-5 bg-white rounded-3xl border border-slate-200/60 shadow-sm hover:shadow-md hover:border-slate-300 transition-all group">
              
              {/* Avatar (Left side) */}
              <div className="shrink-0">
                <div className={cn("w-12 h-12 rounded-full flex items-center justify-center border", view.companyColor)}>
                  <Building2 className="w-5 h-5" />
                </div>
              </div>
              
              {/* Comment Content (Right side) */}
              <div className="flex-1 min-w-0 pt-0.5">
                
                {/* Comment Header: Name & Time */}
                <div className="flex items-center flex-wrap gap-2 mb-1.5">
                  <h3 className="text-[15px] font-bold text-slate-800 group-hover:text-[#0085F7] transition-colors leading-none">
                    {view.company}
                  </h3>
                  <span className="text-slate-300 text-xs leading-none">•</span>
                  <span className="text-sm font-medium text-slate-900 flex items-center gap-1 leading-none">
                    <Clock className="w-3.5 h-3.5 opacity-70" />
                    {view.viewedAt}
                  </span>
                </div>

                {/* Comment Body */}
                <div className="text-slate-700 text-sm mb-3 leading-relaxed max-w-2xl bg-slate-50 p-3 rounded-2xl border border-slate-100">
                  <p className="font-medium text-slate-800 mb-1">{view.jobCode ? 'Viewed your profile for an open role:' : 'Viewed your profile:'}</p>
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-bold">{view.designation}</span>
                    {view.jobCode && (
                      <>
                        <span className="text-slate-300">•</span>
                        <span className="text-slate-900 font-mono text-xs bg-white px-1.5 py-0.5 rounded border border-slate-200">
                          {view.jobCode}
                        </span>
                      </>
                    )}
                  </p>
                </div>

                {/* Comment Footer (Actions / Badges) */}
                <div className="flex items-center gap-4 mt-2">
                  {view.hasAccess ? (
                    <div className="flex items-center gap-1.5 text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-100">
                      <Unlock className="w-3.5 h-3.5" />
                      <span className="text-xs font-bold">Profile Unlocked</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 text-slate-900 bg-slate-100 px-2.5 py-1 rounded-full border border-slate-200">
                      <Lock className="w-3.5 h-3.5" />
                      <span className="text-xs font-bold">Limited View</span>
                    </div>
                  )}
                </div>

              </div>
            </div>
          ))}
        </div>
      )}

    </div>
  );
}
