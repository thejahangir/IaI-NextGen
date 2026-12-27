import { motion } from "motion/react";
import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2, ClipboardCheck, Star, UserCheck, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { homeButton, homeCard, mailTo } from "./homeLinks";

const POINTS = [
  { icon: UserCheck, text: "Interviewers are checked before they join" },
  { icon: ClipboardCheck, text: "A rating and written feedback for every skill" },
  { icon: Users, text: "Clients, recruiters, agencies and candidates in one place" },
];

// Clearly sample rows for the picture on the right. Ratings are out of 5, as in the app.
const SAMPLE = [
  { who: "Candidate A", role: "React Developer", rating: "4.6", status: "Selected", tone: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  { who: "Candidate B", role: "Java Developer", rating: "4.1", status: "Rated", tone: "bg-blue-50 text-brand-strong border-blue-200" },
  { who: "Candidate C", role: "Data Engineer", rating: "—", status: "Booked", tone: "bg-amber-50 text-amber-800 border-amber-200" },
];

const Hero = () => {
  return (
    <section className="relative pt-28 pb-16 lg:pt-36 lg:pb-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid lg:grid-cols-2 gap-10 lg:gap-14 items-center">
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <h1 className="text-4xl sm:text-5xl lg:text-[3.25rem] font-extrabold font-heading leading-[1.08] text-slate-900 text-balance">
              Technical interviews by experts, when you need them.
            </h1>
            <p className="mt-5 text-lg text-slate-900 max-w-xl leading-relaxed">
              Book an interview with a checked expert, get a clear rating for every skill, and decide with confidence. Your whole hiring team works
              in one place.
            </p>

            <div className="mt-8 flex flex-col sm:flex-row gap-3">
              <a href={mailTo("I want to start hiring with IAmInterviewed")} className={homeButton.primary}>
                Talk to Our Team
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </a>
              <a href="#how-it-works" className={homeButton.outline}>
                See How It Works
              </a>
            </div>
            <p className="mt-4 text-sm text-slate-900">
              Looking for a job?{" "}
              <Link to="/register" className="font-bold text-brand-strong hover:underline">
                Create a Free Candidate Account
              </Link>
            </p>

            <ul className="mt-10 pt-8 border-t border-border/50 grid sm:grid-cols-3 gap-4">
              {POINTS.map((p) => (
                <li key={p.text} className="flex items-start gap-3 text-sm text-slate-900">
                  <span className="w-9 h-9 rounded-xl bg-brand/10 text-brand-strong flex items-center justify-center shrink-0" aria-hidden="true">
                    <p.icon className="w-4 h-4" />
                  </span>
                  <span className="pt-1">{p.text}</span>
                </li>
              ))}
            </ul>
          </motion.div>

          {/* A sample screen, so people can see what the results look like */}
          <motion.figure
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.15 }}
            className={cn(homeCard, "p-5 sm:p-6 min-w-0")}
            aria-label="Sample screen with made-up candidates"
          >
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-border/50">
              <div>
                <p className="font-bold font-heading text-slate-900">Interview Results</p>
                <p className="text-sm text-slate-900">Frontend Lead job</p>
              </div>
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-accent/30 text-slate-900">Sample Screen</span>
            </div>

            <ul className="mt-4 space-y-3">
              {SAMPLE.map((c, i) => (
                <li
                  key={c.who}
                  className={cn(
                    "flex items-center gap-3 rounded-xl border p-3",
                    i === 0 ? "border-brand/40 bg-blue-50/50" : "border-border/50 bg-white"
                  )}
                >
                  <span className="w-10 h-10 rounded-full bg-brand/10 text-brand-strong font-bold text-sm flex items-center justify-center shrink-0" aria-hidden="true">
                    {c.who.slice(-1)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold text-sm text-slate-900 truncate">{c.who}</span>
                    <span className="block text-sm text-slate-900 truncate">{c.role}</span>
                  </span>
                  <span className="text-sm font-bold text-slate-900 inline-flex items-center gap-1 shrink-0">
                    <Star className="w-4 h-4 fill-accent text-accent" aria-hidden="true" />
                    {c.rating === "—" ? "Not yet" : `${c.rating} of 5`}
                  </span>
                  <span className={cn("hidden sm:inline-flex text-xs font-bold px-2.5 py-1 rounded-full border shrink-0", c.tone)}>{c.status}</span>
                </li>
              ))}
            </ul>

            <div className="mt-4 rounded-xl bg-slate-50 border border-border/50 p-4">
              <p className="text-sm font-bold text-slate-900">Candidate A: what the expert said</p>
              <ul className="mt-2 space-y-1.5 text-sm text-slate-900">
                <li className="flex gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                  Builds clean, tested components and explains choices well.
                </li>
                <li className="flex gap-2">
                  <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                  Could go deeper on page speed for large lists.
                </li>
              </ul>
            </div>
            <figcaption className="sr-only">An example of the results screen. The candidates are made up.</figcaption>
          </motion.figure>
        </div>
      </div>
    </section>
  );
};

export default Hero;
