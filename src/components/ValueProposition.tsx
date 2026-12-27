import { BarChart3, Clock, Scale, Shield, Timer, UserCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { homeCard } from "./homeLinks";

const VALUES = [
  { icon: Clock, title: "Book When You Need", desc: "Ask for interviews when a role opens. No long setup first." },
  { icon: Timer, title: "Save Your Team's Time", desc: "Your own engineers no longer have to run every first-round interview." },
  { icon: UserCheck, title: "Real Experts", desc: "Each interview is taken by someone who works with that skill every day." },
  { icon: Scale, title: "Fair for Everyone", desc: "Every candidate gets the same kind of interview and the same scoring guide." },
  { icon: BarChart3, title: "Clear Feedback", desc: "A rating for each skill, what went well and what to work on." },
  { icon: Shield, title: "Someone to Call", desc: "If something goes wrong, raise it and our team follows it up with you." },
];

const ValueProposition = () => {
  return (
    <section className="py-16 lg:py-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-3 gap-10 lg:gap-14">
        <div>
          <h2 className="text-3xl lg:text-4xl font-bold font-heading text-slate-900">Why teams choose IAmInterviewed</h2>
          <p className="mt-3 text-lg text-slate-900 leading-relaxed">
            Hiring for technical roles takes a lot of your team's time. We take the first interviews off your hands and give you results you can
            trust.
          </p>
        </div>
        <ul className="lg:col-span-2 grid sm:grid-cols-2 gap-4">
          {VALUES.map((v) => (
            <li key={v.title} className={cn(homeCard, "p-5 flex gap-4")}>
              <span className="w-9 h-9 rounded-xl bg-brand/10 text-brand-strong flex items-center justify-center shrink-0" aria-hidden="true">
                <v.icon className="w-4 h-4" />
              </span>
              <div>
                <h3 className="font-bold font-heading text-slate-900">{v.title}</h3>
                <p className="mt-1 text-sm text-slate-900 leading-relaxed">{v.desc}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

export default ValueProposition;
