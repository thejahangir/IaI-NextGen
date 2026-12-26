import { useRef, useState } from 'react';
import { Download, UploadCloud } from 'lucide-react';
import { formatRelativeTime } from '../../lib/supabase';
import { useAuth } from '../lib/auth';
import { downloadResume, uploadResume, type Profile } from '../lib/profile';
import { setResume } from '../lib/resume';

interface ResumeButtonsProps {
  profile: Profile;
  onChange: (resume: Pick<Profile, 'resumeName' | 'resumeUpdatedAt'>) => void;
}

/** Upload and download of the candidate's stored resume. Used on the dashboard and My Profile. */
export default function ResumeButtons({ profile, onChange }: ResumeButtonsProps) {
  const id = useAuth().user?.id ?? '';
  const input = useRef(null as HTMLInputElement | null);
  const [busy, setBusy] = useState('' as '' | 'upload' | 'download');
  const [error, setError] = useState('');
  const { resumeName, resumeUpdatedAt } = profile;

  const run = async (kind: 'upload' | 'download', action: () => Promise<void>) => {
    setBusy(kind);
    setError('');
    try {
      await action();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy('');
    }
  };

  const button = 'flex-1 min-h-9 py-1.5 px-4 rounded-xl text-sm font-bold transition-colors flex items-center justify-center gap-2 border disabled:opacity-60 outline-none focus-visible:ring-3 focus-visible:ring-[#0085F7]/40';

  return (
    <>
      <p role="status" className="mt-1 text-sm text-slate-900 break-words">
        {busy === 'upload' ? 'Uploading your resume...' : resumeName ? `${resumeName}, updated ${formatRelativeTime(resumeUpdatedAt ?? '').toLowerCase()}` : 'No resume yet. Add a PDF or Word file, up to 5 MB.'}
      </p>
      <div className="mt-4 flex gap-3">
        <button type="button" disabled={!!busy} onClick={() => input.current?.click()} className={`${button} bg-[#0085F7] hover:bg-[#0085F7]/90 text-white border-[#0085F7]`}>
          <UploadCloud className="w-4 h-4" aria-hidden="true" />
          {resumeName ? 'Update' : 'Upload'}
        </button>
        {resumeName && (
          <button type="button" disabled={!!busy} onClick={() => run('download', () => downloadResume(id, resumeName))} className={`${button} bg-white hover:bg-slate-50 text-slate-700 border-slate-200`}>
            <Download className="w-4 h-4" aria-hidden="true" />
            Download
          </button>
        )}
        <input
          ref={input}
          type="file"
          accept=".pdf,.docx"
          aria-label="Choose a resume file"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            run('upload', async () => {
              onChange(await uploadResume(id, file));
              setResume(file);
            });
          }}
        />
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
    </>
  );
}
