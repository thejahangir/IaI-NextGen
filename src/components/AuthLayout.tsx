import { useState, type KeyboardEvent, type ReactNode, type Ref } from "react";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import { ArrowLeft, CheckCircle2, Eye, EyeOff } from "lucide-react";
import { ThemeToggle } from "./ThemeToggle";
import logo from "../assets/ing/Logo-IAmInterviewed-Trans.png";

/** Same height as the fields inside the app. */
export const authField = (bad?: boolean) =>
  `flex h-11 w-full rounded-xl border bg-background px-4 text-base shadow-sm transition-all focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50 ${
    bad
      ? "border-destructive/60 focus-visible:ring-destructive/20 focus-visible:border-destructive"
      : "border-input focus-visible:ring-primary focus-visible:border-primary"
  }`;

/** The message under a field when it is wrong. Its line is always kept, so the page does not move. */
export function FieldError({ id, text }: { id: string; text?: string }) {
  return (
    <p id={id} aria-live="polite" className="min-h-5 text-sm leading-5 font-medium text-destructive">
      <AnimatePresence initial={false}>
        {text && (
          <motion.span key={text} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            {text}
          </motion.span>
        )}
      </AnimatePresence>
    </p>
  );
}

/** A password box with a Show / Hide button and a Caps Lock note. */
export function PasswordInput({
  id, value, onChange, autoComplete, bad, describedBy, inputRef,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
  bad?: boolean;
  describedBy?: string;
  inputRef?: Ref<HTMLInputElement>;
}) {
  const [shown, setShown] = useState(false);
  const [caps, setCaps] = useState(false);
  const checkCaps = (e: KeyboardEvent<HTMLInputElement>) => setCaps(e.getModifierState?.("CapsLock") ?? false);
  return (
    <>
      <div className="relative">
        <input
          id={id}
          ref={inputRef}
          type={shown ? "text" : "password"}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyUp={checkCaps}
          onKeyDown={checkCaps}
          onBlur={() => setCaps(false)}
          aria-invalid={bad || undefined}
          aria-describedby={[describedBy, caps ? `${id}-caps` : ""].filter(Boolean).join(" ") || undefined}
          className={`${authField(bad)} ${caps ? "pr-40" : "pr-12"}`}
        />
        <button
          type="button"
          onClick={() => setShown((s) => !s)}
          aria-label={shown ? "Hide Password" : "Show Password"}
          aria-pressed={shown}
          className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 inline-flex items-center justify-center rounded-lg text-foreground hover:bg-secondary"
        >
          {shown ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
        </button>
        {caps && (
          <span
            id={`${id}-caps`}
            className="absolute right-11 top-1/2 -translate-y-1/2 rounded-lg bg-accent/25 px-2 py-0.5 text-xs font-bold text-amber-800 dark:text-amber-300"
          >
            Caps Lock Is On
          </span>
        )}
      </div>
    </>
  );
}

/** The frame shared by Sign In, Create Account and Reset Password. */
export default function AuthLayout({
  icon, title, subtitle, side, children,
}: {
  icon: ReactNode;
  title: string;
  subtitle: ReactNode;
  side: { heading: string; points: string[]; image: string };
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen w-full flex bg-background">
      {/* Brand side */}
      <aside className="hidden lg:flex w-1/2 sticky top-0 h-screen bg-primary text-white overflow-hidden">
        {/* The photo takes the brand blue, then fades into it where the words sit. */}
        <img src={side.image} alt="" aria-hidden="true" className="absolute inset-0 w-full h-full object-cover mix-blend-luminosity opacity-70" />
        <div className="absolute inset-0 bg-gradient-to-t from-primary via-primary/80 to-primary/10" aria-hidden="true" />
        <div className="absolute -top-28 -right-28 w-[22rem] h-[22rem] rounded-full border-[2.5rem] border-accent/90" aria-hidden="true" />
        <div className="relative z-10 mt-auto max-w-xl px-12 pb-16">
          <h2 className="text-4xl font-extrabold font-heading leading-tight mb-10">{side.heading}</h2>
          <ul className="space-y-5">
            {side.points.map((p) => (
              <li key={p} className="flex items-start gap-3 text-lg leading-snug">
                <CheckCircle2 className="w-6 h-6 shrink-0 text-accent mt-0.5" aria-hidden="true" />
                <span>{p}</span>
              </li>
            ))}
          </ul>
        </div>
      </aside>

      {/* Form side */}
      <main className="w-full lg:w-1/2 flex flex-col min-h-screen">
        <header className="flex items-center justify-between gap-4 px-6 sm:px-10 pt-6">
          <Link to="/" aria-label="IAmInterviewed Home Page" className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <img src={logo} alt="IAmInterviewed" className="iami-logo !w-[130px] sm:!w-[180px]" />
          </Link>
          <div className="flex items-center gap-2">
            <Link
              to="/"
              className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-1.5 rounded-xl border border-border/60 bg-background font-semibold text-slate-900 shadow-sm hover:bg-primary/5 hover:text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Back to Home Page</span>
              <span className="sm:hidden">Home</span>
            </Link>
            <ThemeToggle className="border border-border/60 shadow-sm" />
          </div>
        </header>

        <div className="flex-1 flex items-start justify-center px-6 sm:px-10 pt-8 pb-10 lg:pt-[10vh]">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="w-full max-w-md"
          >
            <div className="mb-8">
              <div className="flex items-center gap-4 mb-2">
                <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center shrink-0 text-primary">
                  {icon}
                </div>
                <h1 className="text-3xl font-extrabold font-heading text-foreground tracking-tight">{title}</h1>
              </div>
              <p className="text-foreground text-base">{subtitle}</p>
            </div>
            {children}
          </motion.div>
        </div>
      </main>
    </div>
  );
}
