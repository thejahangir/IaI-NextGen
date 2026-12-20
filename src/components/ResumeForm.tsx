import { useEffect, useRef, useState } from 'react';
import { FileText, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '../lib/auth';
import { fetchProfile, fetchResume } from '../lib/profile';
import { getResume, setResume } from '../lib/resume';
import { focusRing, primaryButton, secondaryButton } from './panelParts';

/** Choose a resume and agree to send it to the AI. Nothing is sent before the candidate agrees. */
export default function ResumeForm({ action, loading, onSubmit }: { action: string; loading: boolean; onSubmit: (file: File) => void }) {
  const input = useRef(null as HTMLInputElement | null);
  const [file, setFile] = useState(getResume);
  const [savedName, setSavedName] = useState('');
  const [problem, setProblem] = useState('');
  const id = useAuth().user?.id ?? '';
  const name = file?.name ?? savedName;

  // Offers the resume from My Profile. Without it, the candidate can still choose a file.
  useEffect(() => {
    let active = true;
    if (!file) fetchProfile(id).then((p) => active && setSavedName(p.resumeName ?? ''), () => {});
    return () => {
      active = false;
    };
  }, []);

  const submit = async () => {
    if (loading) return;
    setProblem(name ? '' : 'Choose your resume first.');
    if (!name) return;
    try {
      onSubmit(file ?? (await fetchResume(id, savedName)));
    } catch (err) {
      setProblem((err as Error).message);
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="flex items-center gap-3 rounded-2xl border border-slate-200 p-4">
        <FileText className="w-5 h-5 shrink-0 text-[#0085F7]" aria-hidden="true" />
        <p className="min-w-0 flex-1 text-sm">
          <span className="block truncate font-bold">{name || 'No resume chosen'}</span>
          <span className="block text-slate-500">PDF or DOCX, up to 5 MB</span>
        </p>
        <button type="button" disabled={loading} onClick={() => input.current?.click()} className={cn(secondaryButton, 'shrink-0 px-4 py-2')}>
          {name ? 'Change' : 'Choose file'}
        </button>
        <input
          ref={input}
          type="file"
          accept=".pdf,.docx"
          aria-label="Choose your resume"
          className="hidden"
          onChange={(e) => {
            const next = e.target.files?.[0];
            e.target.value = '';
            if (!next) return;
            setResume(next);
            setFile(next);
            setProblem('');
          }}
        />
      </div>
      <p role="alert" className={problem ? 'mt-2 text-sm text-red-600' : 'sr-only'}>{problem}</p>

      <label className="mt-4 flex cursor-pointer items-start gap-3 text-sm">
        <input type="checkbox" required className={cn('mt-0.5 w-5 h-5 shrink-0 rounded accent-[#0085F7]', focusRing)} />
        <span>
          <span className="block font-bold">I agree to send my resume text to Google Gemini</span>
          <span className="mt-0.5 block text-slate-500 leading-relaxed">We first remove the email address, phone numbers and links we find. Everything else, such as your name and employers, is sent.</span>
        </span>
      </label>

      <button type="submit" aria-disabled={loading} className={cn(primaryButton, 'mt-5 w-full')}>
        <Sparkles className="w-4 h-4" aria-hidden="true" />
        {action}
      </button>
    </form>
  );
}
