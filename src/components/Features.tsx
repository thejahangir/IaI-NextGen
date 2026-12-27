import { CalendarClock, ClipboardCheck, FileText, LifeBuoy, Sparkles, Video } from "lucide-react";
import { cn } from "@/lib/utils";
import { homeCard } from "./homeLinks";

const FEATURES = [
  { icon: ClipboardCheck, title: "Same Format Every Time", desc: "Set questions and a scoring guide, so every candidate is judged the same way." },
  { icon: FileText, title: "Full Interview Report", desc: "A rating out of 5 for each skill, with notes on what went well and what to work on." },
  { icon: CalendarClock, title: "Easy Booking", desc: "Candidates pick a free time, and interviewers pick up interviews that match their skills." },
  { icon: Video, title: "Online Interviews", desc: "Interviews happen on a video call, so people can join from anywhere." },
  { icon: Sparkles, title: "Helpful Tools", desc: "Built-in helpers sum up results, draft messages and show what needs you today." },
  { icon: LifeBuoy, title: "Complaints Followed Up", desc: "Raise a problem with any interview and our team tracks it until it is fixed." },
];

const Features = () => {
  return (
    <section className="py-16 lg:py-24 bg-slate-50 border-y border-border/50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <h2 className="text-3xl lg:text-4xl font-bold font-heading text-slate-900">Everything in one place</h2>
          <p className="mt-3 text-lg text-slate-900 leading-relaxed">From booking the interview to making the decision, nothing has to leave the platform.</p>
        </div>
        <ul className="mt-10 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {FEATURES.map((f) => (
            <li key={f.title} className={cn(homeCard, "p-5")}>
              <span className="w-9 h-9 rounded-xl bg-brand/10 text-brand-strong flex items-center justify-center" aria-hidden="true">
                <f.icon className="w-4 h-4" />
              </span>
              <h3 className="mt-4 font-bold font-heading text-slate-900">{f.title}</h3>
              <p className="mt-1 text-sm text-slate-900 leading-relaxed">{f.desc}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

export default Features;
