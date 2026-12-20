import { useState } from 'react';
import { Video } from 'lucide-react';
import { timeText } from '../lib/interviews';
import { field, PanelError, primaryButton } from './panelParts';
import SidePanel from './SidePanel';

interface MeetingLinkPanelProps {
  /** The interview id, so each interview starts with its own link. */
  key?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  action: string;
  interview: { at: Date; skills: string[]; meetingLink?: string };
  onSave: (link: string) => Promise<void>;
}

/** Side panel where the interviewer enters the meeting link for one interview. */
export default function MeetingLinkPanel({ open, onOpenChange, title, action, interview, onSave }: MeetingLinkPanelProps) {
  const [link, setLink] = useState(interview.meetingLink ?? '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      await onSave(link);
      onOpenChange(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SidePanel open={open} onOpenChange={onOpenChange} title={title} icon={Video}>
      <form
        noValidate
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="flex-1 overflow-y-auto p-6">
          <h3 className="text-xl font-bold">{interview.skills.join(', ')}</h3>
          <p className="text-sm text-slate-500">
            {interview.at.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}, {timeText(interview.at)}
          </p>
          <label htmlFor="meeting-link" className="mt-6 block text-sm font-bold">Meeting link</label>
          <p id="meeting-link-help" className="mt-0.5 text-sm text-slate-500">Create a meeting in Google Meet, Zoom or Teams and paste its link. The candidate sees it at once.</p>
          <input
            id="meeting-link"
            type="url"
            aria-describedby="meeting-link-help"
            maxLength={500}
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="https://meet.google.com/..."
            className={`${field} mt-3`}
          />
          <div className="mt-4"><PanelError error={error} /></div>
        </div>
        <div className="border-t border-slate-200/60 bg-slate-50 p-4 shrink-0">
          <button type="submit" aria-disabled={saving} className={`${primaryButton} w-full`}>{saving ? 'Saving...' : action}</button>
        </div>
      </form>
    </SidePanel>
  );
}
