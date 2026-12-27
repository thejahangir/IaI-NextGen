import { Link, useParams } from "react-router-dom";
import { SkillProofPanel } from "../components/SkillProofParts";
import { ArrowRight } from "lucide-react";
import Navbar from "../components/Navbar";
import Hero from "../components/Hero";
import HowItWorks from "../components/HowItWorks";
import ValueProposition from "../components/ValueProposition";
import Features from "../components/Features";
import UserSegments from "../components/UserSegments";
import Testimonials from "../components/Testimonials";
import Footer from "../components/Footer";
import { mailTo } from "../components/homeLinks";

const CTASection = () => {
  return (
    <section className="pb-16 lg:pb-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="rounded-2xl bg-primary px-6 py-10 sm:px-10 lg:px-16 lg:py-14 text-white flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
          <div className="max-w-2xl">
            <h2 className="text-3xl lg:text-4xl font-bold font-heading leading-tight">Ready to hire with expert interviews?</h2>
            <p className="mt-3 text-lg text-white leading-relaxed">
              Tell us which roles you are hiring for, and we will set up your account and your first interviews.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 shrink-0">
            <a
              href={mailTo("I want to start hiring with IAmInterviewed")}
              className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center justify-center gap-2 rounded-xl font-bold bg-white text-slate-900 hover:bg-white/90 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-white/60"
            >
              Talk to Our Team
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </a>
            <Link
              to="/register"
              className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center justify-center rounded-xl font-bold border border-white/60 text-white hover:bg-white/10 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-white/60"
            >
              Create a Candidate Account
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
};

export default function LandingPage() {
  // A Proof of Skill link (/proof/...) opens over the Home page.
  const { token } = useParams();
  return (
    <div className="min-h-screen bg-background selection:bg-primary selection:text-white">
      {token && <SkillProofPanel token={token} />}
      <Navbar />
      <main>
        <Hero />
        <HowItWorks />
        <UserSegments />
        <ValueProposition />
        <Features />
        <Testimonials />
        <CTASection />
      </main>
      <Footer />
    </div>
  );
}
