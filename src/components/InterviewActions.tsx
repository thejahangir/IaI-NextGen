import { useState } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { Menu } from '@base-ui/react/menu';
import { CalendarClock, CalendarPlus, CalendarX } from 'lucide-react';
import { cn } from '@/lib/utils';
import { cancelInterview, dayLabel, endOf, requestNewTime, timeText, useOpenTimes, type MyInterview } from '../lib/interviews';
import { PanelError, PanelLoading } from './panelParts';
import SidePanel from './SidePanel';

const focusRing = 'outline-none focus-visible:ring-3 focus-visible:ring-[#0085F7]/40';
const textButton = `inline-flex min-h-10 items-center gap-1.5 rounded text-sm font-bold text-blue-600 hover:underline underline-offset-4 ${focusRing}`;
const button = `flex-1 inline-flex items-center justify-center px-5 py-3 rounded-xl text-sm font-bold transition-colors ${focusRing}`;

const utcStamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, '');

const eventDetails = (i: MyInterview) => ({
  title: `Interview: ${i.skills.join(', ')}`,
  start: utcStamp(i.at),
  end: utcStamp(endOf(i.at)),
  details: i.interviewer ? `With ${i.interviewer}. Join: ${i.meetingLink}` : 'The meeting link will be on your IAmInterviewed dashboard.',
});

function googleUrl(i: MyInterview) {
  const { title, start, end, details } = eventDetails(i);
  const query = new URLSearchParams({ action: 'TEMPLATE', text: title, dates: `${start}/${end}`, details, location: i.meetingLink });
  return `https://calendar.google.com/calendar/render?${query}`;
}

function downloadCalendarFile(i: MyInterview) {
  const { title, start, end, details } = eventDetails(i);
  const escape = (text: string) => text.replace(/[\\,;]/g, '\\$&');
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//IAmInterviewed//EN', 'BEGIN:VEVENT',
    `UID:${i.id}@iaminterviewed`, `DTSTAMP:${utcStamp(new Date())}`, `DTSTART:${start}`, `DTEND:${end}`,
    `SUMMARY:${escape(title)}`, `DESCRIPTION:${escape(details)}`, `LOCATION:${escape(i.meetingLink)}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Interview soon', 'TRIGGER:-PT15M', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ];
  // Calendar files allow at most 75 characters per line; longer lines continue after a space.
  const text = lines.map((line) => line.replace(/(.{70})(?=.)/g, '$1\r\n ')).join('\r\n') + '\r\n';
  const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Interview.ics';
  a.click();
  URL.revokeObjectURL(url);
}

const dayText = (d: Date) => d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

/** "Add to calendar", "Reschedule" and "Cancel" for one booked interview. */
export default function InterviewActions({ interview, canChange, onChanged }: { interview: MyInterview; canChange: boolean; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');

  const cancel = async () => {
    if (!confirm('Cancel this interview?')) return;
    setError('');
    try {
      await cancelInterview(interview.id);
      onChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  };
  const menuItem = 'block w-full cursor-pointer rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 outline-none data-[highlighted]:bg-slate-100';

  return (
    <div className="mt-3">
      <div className="flex flex-wrap gap-x-6">
        <Menu.Root>
          <Menu.Trigger className={textButton}>
            <CalendarPlus className="w-4 h-4" aria-hidden="true" />
            Add to Calendar
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner align="start" sideOffset={4} className="z-50">
              <Menu.Popup className="w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg outline-none">
                <Menu.Item className={menuItem} render={<a href={googleUrl(interview)} target="_blank" rel="noreferrer" />}>
                  Google Calendar
                </Menu.Item>
                <Menu.Item className={menuItem} onClick={() => downloadCalendarFile(interview)}>
                  Outlook or Apple Calendar
                </Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
        {canChange && (
          <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)} className={textButton}>
            <CalendarClock className="w-4 h-4" aria-hidden="true" />
            {interview.newTime ? 'Change Request' : 'Reschedule'}
          </button>
        )}
        {canChange && (
          <button type="button" onClick={cancel} className={textButton}>
            <CalendarX className="w-4 h-4" aria-hidden="true" />
            Cancel Interview
          </button>
        )}
      </div>
      <p role="status" className={interview.newTime ? 'mt-1 text-sm text-slate-900' : 'sr-only'}>
        {interview.newTime && `New time requested: ${dayText(interview.newTime)}, ${timeText(interview.newTime)}. Keep the current time until it is confirmed.`}
      </p>
      {error && <p role="alert" className="mt-1 text-sm text-red-600">{error}</p>}
      <SidePanel open={open} onOpenChange={setOpen} title="Reschedule interview" icon={CalendarClock}>
        <RescheduleForm
          interview={interview}
          onSent={() => {
            setOpen(false);
            onChanged();
          }}
        />
      </SidePanel>
    </div>
  );
}

function RescheduleForm({ interview, onSent }: { interview: MyInterview; onSent: () => void }) {
  const openTimes = useOpenTimes(interview.id);
  const [chosenDate, setChosenDate] = useState('');
  const [chosenSlot, setSlot] = useState('');
  // A time that is no longer free does not count.
  const slot = openTimes.items.some((t) => t.value === chosenSlot) ? chosenSlot : '';
  const freeDays = [...new Set<string>(openTimes.items.map((t) => t.date))];
  const date = freeDays.includes(chosenDate) ? chosenDate : freeDays[0] ?? '';
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  const send = async () => {
    if (sending || !slot) return;
    setSending(true);
    setError('');
    try {
      await requestNewTime(interview.id, slot);
      onSent();
    } catch (err) {
      setError((err as Error).message);
      setSending(false);
      // Someone else may have booked this time.
      void openTimes.reload();
    }
  };

  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <div className="flex-1 space-y-6 overflow-y-auto p-6">
        <p className="text-sm text-slate-900 leading-relaxed">{interview.interviewer ? `Choose a new time. Your interview stays at the current time until ${interview.interviewer} confirms the new one.` : 'Choose a new time. It changes at once, because no interviewer has picked up this interview yet.'}</p>
        <PanelLoading show={openTimes.loading && freeDays.length === 0} text="Loading free times..." />
        <PanelError error={openTimes.error} onRetry={openTimes.reload} />
        {!openTimes.loading && !openTimes.error && freeDays.length === 0 && (
          <p className="rounded-2xl bg-slate-50 border border-slate-100 p-5 text-sm text-slate-900">
            {interview.interviewer
              ? `${interview.interviewer} has no other free time at the moment. Keep this time, or cancel this interview and book a new one.`
              : 'No interviewer is free at another time. Please check again later.'}
          </p>
        )}
        {freeDays.length > 0 && (
          <>
            <div>
              <label htmlFor="new-date" className="text-sm font-bold text-slate-700">New date</label>
              <select
                id="new-date"
                value={date}
                onChange={(e) => {
                  setChosenDate(e.target.value);
                  setSlot('');
                }}
                className="mt-2 w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-base sm:text-sm font-medium text-slate-700 outline-none transition-all focus:ring-2 focus:ring-[#0085F7]/20 focus:border-[#0085F7]"
              >
                {freeDays.map((d) => <option key={d} value={d}>{dayLabel(d)}</option>)}
              </select>
            </div>
            <fieldset>
              <legend className="text-sm font-bold text-slate-700">New time (India time)</legend>
              <div className="mt-2 space-y-2">
                {openTimes.items.filter((t) => t.date === date).map(({ value, label }) => (
                  <label key={value} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-slate-200 px-4 text-sm font-medium transition-colors hover:bg-slate-50 has-checked:border-[#0085F7] has-checked:bg-blue-50">
                    <input
                      type="radio"
                      name="new-slot"
                      required
                      value={value}
                      checked={slot === value}
                      onChange={() => setSlot(value)}
                      className={cn('h-4 w-4 shrink-0 rounded-full accent-[#0085F7]', focusRing)}
                    />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
          </>
        )}
        <PanelError error={error} />
      </div>
      <div className="flex gap-3 border-t border-slate-200/60 bg-slate-50 p-4 shrink-0">
        <Dialog.Close className={cn(button, 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200')}>Cancel</Dialog.Close>
        <button type="submit" disabled={freeDays.length === 0} className={cn(button, 'disabled:opacity-50 bg-[#0085F7] hover:bg-[#0085F7]/90 text-white shadow-sm shadow-[#0085F7]/20')}>{sending ? 'Sending...' : interview.interviewer ? 'Send Request' : 'Change Time'}</button>
      </div>
    </form>
  );
}
