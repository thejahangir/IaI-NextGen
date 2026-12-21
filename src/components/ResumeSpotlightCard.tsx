import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Download, FileText, Sparkles, UploadCloud } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatRelativeTime } from '../../lib/supabase';
import { useAuth } from '../lib/auth';
import { mySkills } from '../lib/candidateSkills';
import { downloadResume, profileStrength, uploadResume, type Profile } from '../lib/profile';
import { setResume } from '../lib/resume';
import ResumeBulletCoach from './ResumeBulletCoach';

interface ResumeSpotlightCardProps {
  profile: Profile | null;
  profileError: string;
  onReloadProfile: () => void;
  onChange: (resume: Pick<Profile, 'resumeName' | 'resumeUpdatedAt'>) => void;
}

/** Elevated top-of-dashboard resume card with drag-and-drop upload, download, profile strength, and AI bullet coaching. */
export default function ResumeSpotlightCard({
  profile,
  profileError,
  onReloadProfile,
  onChange,
}: ResumeSpotlightCardProps) {
  const userId = useAuth().user?.id ?? '';
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState<'' | 'upload' | 'download'>('');
  const [error, setError] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [coachOpen, setCoachOpen] = useState(false);

  const runAction = async (kind: 'upload' | 'download', action: () => Promise<void>) => {
    if (!userId || busy) return;
    setBusy(kind);
    setError('');
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong with your resume.');
    } finally {
      setBusy('');
    }
  };

  const handleFile = (file?: File) => {
    if (!file) return;
    void runAction('upload', async () => {
      onChange(await uploadResume(userId, file));
      setResume(file);
    });
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    handleFile(file);
  };

  if (!profile) {
    return (
      <section aria-labelledby="my-resume-top" className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200/70">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-blue-50 text-[#0085F7] flex items-center justify-center border border-blue-100 shrink-0">
              <FileText className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="my-resume-top" className="text-base font-bold text-slate-800">My resume</h2>
              <p role={profileError ? 'alert' : 'status'} className="text-sm text-slate-900">
                {profileError || 'Loading your resume details...'}
              </p>
            </div>
          </div>
          {profileError && (
            <button
              type="button"
              onClick={onReloadProfile}
              className="text-sm font-bold text-[#0085F7] hover:underline"
            >
              Try Again
            </button>
          )}
        </div>
      </section>
    );
  }

  const { resumeName, resumeUpdatedAt, designation, primarySkill } = profile;
  const skillsList = mySkills(profile).slice(0, 4);
  const strength = profileStrength(profile);
  const updatedText = resumeUpdatedAt ? formatRelativeTime(resumeUpdatedAt).toLowerCase() : '';

  return (
    <>
      <section
        aria-labelledby="my-resume-top"
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setIsDragging(false);
        }}
        onDrop={handleDrop}
        className={cn(
          'relative overflow-hidden rounded-3xl bg-white p-5 sm:p-6 shadow-sm border transition-all',
          isDragging
            ? 'border-2 border-dashed border-[#0085F7] bg-blue-50/40'
            : 'border-slate-200/70 hover:border-blue-200/80'
        )}
      >
        <div className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-blue-50/80 blur-2xl" />

        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          {/* Left: File identity, freshness badge, and recruiter-visible highlights */}
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-50 to-indigo-50 text-[#0085F7] flex items-center justify-center border border-blue-100 shrink-0 shadow-sm">
              <FileText className="w-6 h-6" aria-hidden="true" />
            </div>

            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 id="my-resume-top" className="text-lg font-bold font-heading text-slate-800">
                  My resume
                </h2>
                {resumeName ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/70 text-xs font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Recruiter-ready
                  </span>
                ) : (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200/70 text-xs font-bold">
                    Upload needed
                  </span>
                )}
                <span className="text-xs font-semibold text-slate-900">
                  Profile {strength}% complete
                </span>
              </div>

              <p role="status" className="text-sm text-slate-900 truncate">
                {busy === 'upload'
                  ? 'Uploading your resume...'
                  : resumeName
                    ? `${resumeName}${updatedText ? ` • Updated ${updatedText}` : ''}`
                    : 'Drag and drop your resume (PDF or Word file) here, or click Upload (up to 5 MB).'}
              </p>

              {(designation || primarySkill || skillsList.length > 0) && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {designation && (
                    <span className="px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold">
                      {designation}
                    </span>
                  )}
                  {skillsList.map((skill) => (
                    <span
                      key={skill}
                      className="px-2.5 py-0.5 rounded-lg bg-blue-50/70 text-blue-700 border border-blue-100 text-xs font-medium"
                    >
                      {skill}
                    </span>
                  ))}
                  <Link
                    to="/dashboard/candidate/profile"
                    className="ml-1 text-xs font-bold text-[#0085F7] hover:underline"
                  >
                    Edit Profile →
                  </Link>
                </div>
              )}
            </div>
          </div>

          {/* Right: Actions */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={!!busy}
              onClick={() => inputRef.current?.click()}
              className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center justify-center gap-2 rounded-xl font-bold bg-[#0085F7] hover:bg-[#0085F7]/90 text-white shadow-sm shadow-[#0085F7]/20 transition-all disabled:opacity-60"
            >
              <UploadCloud className="w-4 h-4" aria-hidden="true" />
              {resumeName ? 'Update Resume' : 'Upload Resume'}
            </button>

            {resumeName && (
              <button
                type="button"
                disabled={!!busy}
                onClick={() => void runAction('download', () => downloadResume(userId, resumeName))}
                className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center justify-center gap-2 rounded-xl font-bold bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 transition-colors disabled:opacity-60"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                Download
              </button>
            )}

            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => setCoachOpen(true)}
              className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center justify-center gap-2 rounded-xl font-bold bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-100 transition-colors"
            >
              <Sparkles className="w-4 h-4 text-[#0085F7]" aria-hidden="true" />
              Improve Resume with AI
            </button>

            <input
              ref={inputRef}
              type="file"
              accept=".pdf,.docx"
              aria-label="Choose a resume file"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                handleFile(file);
              }}
            />
          </div>
        </div>

        {error && (
          <p role="alert" className="mt-3 text-sm font-medium text-red-600">
            {error}
          </p>
        )}
      </section>

      <ResumeBulletCoach open={coachOpen} onOpenChange={setCoachOpen} profile={profile} />
    </>
  );
}
