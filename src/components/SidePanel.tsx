import { type ReactNode } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { X, type LucideIcon } from 'lucide-react';

interface SidePanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  icon: LucideIcon;
  children: ReactNode;
}

/** Panel that slides in from the right, like Notifications. The page behind it does not move. */
export default function SidePanel({ open, onOpenChange, title, icon: Icon, children }: SidePanelProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 bg-black/20 backdrop-blur-sm z-[110] transition-opacity duration-300 data-[starting-style]:opacity-0 data-[ending-style]:opacity-0 motion-reduce:transition-none" />
        <Dialog.Popup className="fixed inset-y-0 right-0 z-[120] flex w-full sm:w-[480px] flex-col bg-white text-slate-800 shadow-2xl border-l border-slate-200/60 outline-none transition-transform duration-300 ease-out data-[starting-style]:translate-x-full data-[ending-style]:translate-x-full motion-reduce:transition-none">
          <div className="h-16 flex items-center justify-between px-6 border-b border-slate-200/60 shrink-0">
            <Dialog.Title className="text-lg font-bold font-heading flex items-center gap-2">
              <Icon className="w-5 h-5 text-[#0085F7]" aria-hidden="true" />
              {title}
            </Dialog.Title>
            <Dialog.Close aria-label="Close" className="p-2 -mr-2 rounded-xl hover:bg-slate-100 text-slate-900 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-[#0085F7]/40">
              <X className="w-5 h-5" aria-hidden="true" />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
