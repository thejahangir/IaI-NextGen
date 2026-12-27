/** Links shared by the Home page parts. */
export const CONTACT_EMAIL = "hello@iaminterviewed.com";

/** Opens an email to the team with the subject filled in. */
export const mailTo = (subject: string) => `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}`;

/** The sections the menu and footer point at. */
export const HOME_SECTIONS = [
  { href: "#employers", label: "For Employers" },
  { href: "#interviewers", label: "For Interviewers" },
  { href: "#candidates", label: "For Candidates" },
  { href: "#how-it-works", label: "How It Works" },
] as const;

/** One look for every Home page button: the same two sizes as inside the app. */
export const homeButton = {
  primary:
    "min-h-9 py-1.5 px-4 text-sm inline-flex items-center justify-center gap-2 rounded-xl font-bold bg-primary text-white hover:bg-primary/90 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-brand/40",
  outline:
    "min-h-9 py-1.5 px-4 text-sm inline-flex items-center justify-center gap-2 rounded-xl font-bold bg-white border border-slate-200 text-slate-900 hover:bg-slate-50 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-brand/40",
};

/** The plain card used across the app (My Profile style). */
export const homeCard = "bg-white rounded-2xl border border-border/50 shadow-sm";
