import { Link } from "react-router-dom";
import { Mail } from "lucide-react";
import logo from "../assets/ing/Logo-IAmInterviewed-Trans.png";
import { CONTACT_EMAIL, HOME_SECTIONS, mailTo } from "./homeLinks";

const linkClass = "text-sm text-slate-900 hover:text-primary transition-colors";

const Footer = () => {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="bg-slate-50 border-t border-border/50 pt-12 pb-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
          <div className="lg:col-span-2 space-y-4">
            <Link to="/" aria-label="IAmInterviewed Home" className="inline-block">
              <img src={logo} alt="IAmInterviewed" className="iami-logo-footer" />
            </Link>
            <p className="text-sm text-slate-900 leading-relaxed max-w-sm">
              An interview service where checked experts interview your candidates and share a clear rating for every skill.
            </p>
          </div>

          <nav aria-label="Home Page Sections">
            <h2 className="text-sm font-bold text-slate-900 mb-4">On This Page</h2>
            <ul className="space-y-3">
              {HOME_SECTIONS.map((s) => (
                <li key={s.href}>
                  <a href={s.href} className={linkClass}>
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div>
            <h2 className="text-sm font-bold text-slate-900 mb-4">Get Started</h2>
            <ul className="space-y-3">
              <li>
                <Link to="/login" className={linkClass}>
                  Sign In
                </Link>
              </li>
              <li>
                <Link to="/register" className={linkClass}>
                  Create Account
                </Link>
              </li>
              <li>
                <a href={mailTo("A question for IAmInterviewed")} className={`${linkClass} inline-flex items-center gap-2`}>
                  <Mail className="w-4 h-4 text-brand-strong" aria-hidden="true" />
                  {CONTACT_EMAIL}
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-border/50 text-sm text-slate-900">
          <p>© {currentYear} IAmInterviewed. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
