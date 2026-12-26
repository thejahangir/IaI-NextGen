import React, { useEffect, useState } from 'react';
import { 
  Building2, 
  Unlock, 
  Lock, 
  Clock,
  LayoutGrid,
  List as ListIcon,
  Sparkles,
  RefreshCw,
  UserCircle,
  Calendar,
  Briefcase,
  ShieldAlert
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { callAI, useAI } from '../../lib/ai';
import { mySkills } from '../../lib/candidateSkills';
import { profileStrength, useProfile } from '../../lib/profile';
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
  const [viewsLoading, setViewsLoading] = useState(true);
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
      setViewsLoading(false);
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
            <span className="px-3 py-1 bg-blue-100 text-brand-strong text-sm font-bold rounded-full">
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
              <Sparkles className="w-4 h-4 text-brand-strong" aria-hidden="true" />
              Views Summary
            </button>
          )}

        {/* View Toggle: only when there is something to show */}
        {profileViews.length > 0 && (
        <div className="flex p-1 bg-slate-100 rounded-xl border border-slate-200/60">
          <button
            type="button"
            aria-label="Show as a table"
            title="Show as a table"
            aria-pressed={viewMode === 'grid'}
            onClick={() => setViewMode('grid')}
            className={cn(
              "p-2 rounded-lg transition-all",
              viewMode === 'grid' 
                ? "bg-white text-brand-strong shadow-sm" 
                : "text-slate-900 hover:text-brand-strong"
            )}
          >
            <ListIcon className="w-5 h-5" />
          </button>
          <button
            type="button"
            aria-label="Show as cards"
            title="Show as cards"
            aria-pressed={viewMode === 'list'}
            onClick={() => setViewMode('list')}
            className={cn(
              "p-2 rounded-lg transition-all",
              viewMode === 'list' 
                ? "bg-white text-brand-strong shadow-sm" 
                : "text-slate-900 hover:text-brand-strong"
            )}
          >
            <LayoutGrid className="w-5 h-5" />
          </button>
        </div>
        )}
        </div>
      </div>

      <SidePanel open={insightOpen} onOpenChange={setInsightOpen} title="Who viewed your profile" icon={Sparkles}>
        <div className="flex-1 overflow-y-auto p-6 space-y-6" aria-busy={aiLoading}>
          <PanelLoading show={aiLoading} text="Looking at which companies viewed and unlocked your profile..." />
          {!aiLoading && <PanelError error={aiError} onRetry={analyzeViews} />}

          {insight && !aiLoading && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-blue-600">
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
                <h4 className="text-sm font-bold text-slate-900">Follow-up tip</h4>
                <p className="text-sm text-slate-700 leading-relaxed">{insight.targetCompaniesTip}</p>
                <Link
                  to="/dashboard/candidate/apply"
                  className="inline-block mt-1 text-xs font-bold text-brand-strong hover:underline"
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
      {viewsLoading ? (
        <div role="status" className="bg-white rounded-3xl p-8 text-center shadow-sm border border-slate-200/60 text-slate-900">Loading who viewed your profile...</div>
      ) : profileViews.length === 0 ? (
        <div className="bg-white rounded-3xl p-6 md:p-8 shadow-sm border border-slate-200/60">
          <h2 className="text-xl font-bold text-slate-800">Nobody has viewed your profile yet</h2>
          <p className="mt-1 text-slate-900">Companies look at profiles that are complete, rated and active. These three steps help the most:</p>
          {profile?.isConfidential && (
            <p className="mt-4 flex items-start gap-2 rounded-2xl bg-amber-50 border border-amber-200 p-4 text-sm text-slate-900">
              <ShieldAlert className="w-5 h-5 shrink-0 text-amber-600" aria-hidden="true" />
              <span>Your profile is set to confidential, so only companies you apply to can see it. You can change this in My Profile.</span>
            </p>
          )}
          <ul className="mt-6 grid gap-4 md:grid-cols-3">
            {[
              {
                icon: UserCircle,
                title: 'Complete your profile',
                text: profile ? `Your profile is ${profileStrength(profile)}% complete. Add the missing details and your resume.` : 'Add your details and your resume.',
                to: '/dashboard/candidate/profile',
                action: 'Go to My Profile',
              },
              {
                icon: Calendar,
                title: 'Get a skill rating',
                text: 'Companies trust a rating from an expert interviewer. Book a 60-minute interview.',
                to: '/dashboard/candidate/schedule',
                action: 'Book Interview',
              },
              {
                icon: Briefcase,
                title: 'Apply to jobs',
                text: 'Companies you apply to see your profile and often look at it soon after.',
                to: '/dashboard/candidate/apply',
                action: 'Find Jobs',
              },
            ].map(({ icon: Icon, title, text, to, action }) => (
              <li key={title} className="flex flex-col rounded-2xl border border-slate-200/70 bg-slate-50/60 p-5">
                <span className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 text-brand-strong flex items-center justify-center" aria-hidden="true">
                  <Icon className="w-5 h-5" />
                </span>
                <p className="mt-3 font-bold text-slate-900">{title}</p>
                <p className="mt-1 text-sm text-slate-900 flex-1">{text}</p>
                <Link to={to} className="mt-4 self-start min-h-9 py-1.5 px-4 text-sm inline-flex items-center bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl font-bold transition-colors">
                  {action}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : viewMode === 'grid' ? (
        /* ================= DATA GRID (TABLE) VIEW ================= */
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm animate-in fade-in slide-in-from-bottom-2 duration-300">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-sm font-bold text-slate-900">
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
                          <h3 className="text-sm font-bold text-slate-800 group-hover:text-brand-strong transition-colors">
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
                  <h3 className="text-[15px] font-bold text-slate-800 group-hover:text-brand-strong transition-colors leading-none">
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
