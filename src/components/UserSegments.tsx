import { Link } from "react-router-dom";
import { ArrowRight, Building2, Check, GraduationCap, Laptop } from "lucide-react";
import { cn } from "@/lib/utils";
import { homeButton, homeCard, mailTo } from "./homeLinks";

// Clients, interviewers and agencies are set up by our team; only candidates sign up themselves.
const SEGMENTS = [
  {
    id: "employers",
    icon: Building2,
    title: "For Employers",
    lead: "Hire with expert interviews",
    desc: "Clients, their recruiters and partner agencies share one place for jobs, candidates and results.",
    points: ["Expert-led interviews", "A report for every skill", "Compare candidates side by side"],
    cta: { label: "Talk to Our Team", href: mailTo("I want to hire with IAmInterviewed") },
  },
  {
    id: "interviewers",
    icon: Laptop,
    title: "For Interviewers",
    lead: "Interview in your own time",
    desc: "Share what you know. Take interviews in the skills you work with, when you are free.",
    points: ["Choose your free times", "A short, clear rating form", "See your past interviews"],
    cta: { label: "Join as an Interviewer", href: mailTo("I want to join as an interviewer") },
  },
  {
    id: "candidates",
    icon: GraduationCap,
    title: "For Candidates",
    lead: "Show what you can do",
    desc: "Get interviewed by someone who knows your field, and learn from the feedback.",
    points: ["A fair, structured interview", "Feedback from an expert", "Apply to open jobs"],
    cta: { label: "Create Account", to: "/register" },
  },
] as const;

const UserSegments = () => {
  return (
    <section className="py-16 lg:py-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <h2 className="text-3xl lg:text-4xl font-bold font-heading text-slate-900">Made for every role</h2>
          <p className="mt-3 text-lg text-slate-900 leading-relaxed">Whether you hire, interview or are looking for your next job, there is a place for you.</p>
        </div>

        <div className="mt-10 grid md:grid-cols-3 gap-4">
          {SEGMENTS.map((s) => (
            <article key={s.id} id={s.id} className={cn(homeCard, "p-6 flex flex-col scroll-mt-24")}>
              <div className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-brand/10 text-brand-strong flex items-center justify-center" aria-hidden="true">
                  <s.icon className="w-4 h-4" />
                </span>
                <h3 className="text-lg font-bold font-heading text-slate-900">{s.title}</h3>
              </div>
              <p className="mt-4 text-xl font-bold font-heading text-slate-900">{s.lead}</p>
              <p className="mt-2 text-sm text-slate-900 leading-relaxed">{s.desc}</p>
              <ul className="mt-4 space-y-2 flex-grow">
                {s.points.map((p) => (
                  <li key={p} className="flex items-center gap-2 text-sm text-slate-900">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                    {p}
                  </li>
                ))}
              </ul>
              <div className="mt-6">
                {"to" in s.cta ? (
                  <Link to={s.cta.to} className={cn(homeButton.primary, "w-full")}>
                    {s.cta.label}
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                ) : (
                  <a href={s.cta.href} className={cn(homeButton.primary, "w-full")}>
                    {s.cta.label}
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </a>
                )}
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
};

export default UserSegments;
