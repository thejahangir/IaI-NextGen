import { HeartHandshake, MessageSquareText, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { homeCard } from "./homeLinks";

// Plain promises about the service, in place of reviews, until real customer reviews come in.
const PROMISES = [
  { icon: MessageSquareText, title: "Every rating is explained", desc: "No bare scores. Each rating comes with notes from the interviewer." },
  { icon: ShieldCheck, title: "Every interviewer is checked", desc: "Our team checks each interviewer's experience before they take interviews." },
  { icon: HeartHandshake, title: "A real person to talk to", desc: "Your account manager is there if a job or an interview needs help." },
];

const Testimonials = () => {
  return (
    <section className="py-16 lg:py-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <h2 className="text-3xl lg:text-4xl font-bold font-heading text-slate-900">What we promise</h2>
          <p className="mt-3 text-lg text-slate-900 leading-relaxed">Three things you can count on, whoever you are.</p>
        </div>
        <ul className="mt-10 grid md:grid-cols-3 gap-4">
          {PROMISES.map((p) => (
            <li key={p.title} className={cn(homeCard, "p-6")}>
              <span className="w-9 h-9 rounded-xl bg-accent/30 text-slate-900 flex items-center justify-center" aria-hidden="true">
                <p.icon className="w-4 h-4" />
              </span>
              <h3 className="mt-4 text-lg font-bold font-heading text-slate-900">{p.title}</h3>
              <p className="mt-1 text-sm text-slate-900 leading-relaxed">{p.desc}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

export default Testimonials;
