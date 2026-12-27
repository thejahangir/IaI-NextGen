import { useState } from "react";
import { Award, Calendar, CheckCircle2, ClipboardCheck, FileText, Search, UserPlus } from "lucide-react";
import { cn } from "@/lib/utils";
import { homeCard } from "./homeLinks";

const STEPS = {
  employers: [
    { icon: UserPlus, title: "Post a Job", desc: "Add the role and the skills you need." },
    { icon: Calendar, title: "Book Interviews", desc: "We give each interview to an expert in that skill." },
    { icon: FileText, title: "Read the Report", desc: "See a rating for each skill and what the expert noticed." },
    { icon: CheckCircle2, title: "Decide", desc: "Compare candidates side by side and pick the best fit." },
  ],
  interviewers: [
    { icon: Award, title: "Get Invited", desc: "Our team checks your experience and adds you to the panel." },
    { icon: Calendar, title: "Add Your Free Times", desc: "Choose when you are free to take interviews." },
    { icon: ClipboardCheck, title: "Take Interviews", desc: "Pick up interviews that match your skills." },
    { icon: FileText, title: "Share Your Rating", desc: "Fill in a short form with a rating and notes for each skill." },
  ],
  candidates: [
    { icon: UserPlus, title: "Create an Account", desc: "Sign up for free and add your skills and resume." },
    { icon: Search, title: "Apply to Jobs", desc: "Find open jobs that match what you do." },
    { icon: Calendar, title: "Book Your Interview", desc: "Pick a time that suits you to meet an expert." },
    { icon: CheckCircle2, title: "Get Feedback", desc: "See your rating and what to work on next." },
  ],
};

const TABS = [
  { id: "employers", label: "Employers" },
  { id: "interviewers", label: "Interviewers" },
  { id: "candidates", label: "Candidates" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const HowItWorks = () => {
  const [tab, setTab] = useState<TabId>("employers");

  return (
    <section id="how-it-works" className="py-16 lg:py-24 bg-slate-50 border-y border-border/50 scroll-mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <h2 className="text-3xl lg:text-4xl font-bold font-heading text-slate-900">How it works</h2>
          <p className="mt-3 text-lg text-slate-900 leading-relaxed">Four steps for each person. Pick yours.</p>
        </div>

        <div role="tablist" aria-label="Who You Are" className="mt-8 inline-flex flex-wrap gap-2">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`how-tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls="how-panel"
              onClick={() => setTab(t.id)}
              className={cn(
                "min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold transition-colors",
                tab === t.id ? "bg-primary text-white" : "bg-white border border-slate-200 text-slate-900 hover:bg-slate-100"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        <ol id="how-panel" role="tabpanel" aria-labelledby={`how-tab-${tab}`} className="mt-8 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {STEPS[tab].map((step, i) => (
            <li key={step.title} className={cn(homeCard, "p-5")}>
              <div className="flex items-center justify-between">
                <span className="w-9 h-9 rounded-xl bg-brand/10 text-brand-strong flex items-center justify-center" aria-hidden="true">
                  <step.icon className="w-4 h-4" />
                </span>
                <span className="text-sm font-bold text-slate-900">Step {i + 1}</span>
              </div>
              <h3 className="mt-4 text-lg font-bold font-heading text-slate-900">{step.title}</h3>
              <p className="mt-1 text-sm text-slate-900 leading-relaxed">{step.desc}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
};

export default HowItWorks;
