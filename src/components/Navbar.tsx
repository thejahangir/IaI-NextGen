import { useState } from "react";
import { Link } from "react-router-dom";
import { Menu, X } from "lucide-react";
import logo from "../assets/ing/Logo-IAmInterviewed-Trans.png";
import { ThemeToggle } from "./ThemeToggle";
import { HOME_SECTIONS, homeButton } from "./homeLinks";

const linkClass = "min-h-9 py-1.5 px-3 text-sm inline-flex items-center rounded-xl font-semibold text-slate-900 hover:bg-primary/5 hover:text-primary transition-colors";

const Navbar = () => {
  const [isOpen, setIsOpen] = useState(false);
  const close = () => setIsOpen(false);

  return (
    <nav aria-label="Main" className="fixed top-3 left-0 right-0 z-50 px-3 sm:px-4">
      <div className="max-w-7xl mx-auto bg-white/90 backdrop-blur-md border border-border/50 shadow-sm rounded-2xl">
        <div className="px-4 sm:px-6 flex justify-between items-center gap-3 h-16">
          <Link to="/" className="flex items-center shrink-0 rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-brand/40" aria-label="IAmInterviewed Home">
            <img src={logo} alt="IAmInterviewed" className="iami-logo" />
          </Link>

          {/* Wide screens: links, then Sign In and Create Account */}
          <div className="hidden lg:flex items-center gap-1">
            {HOME_SECTIONS.map((s) => (
              <a key={s.href} href={s.href} className={linkClass}>
                {s.label}
              </a>
            ))}
          </div>
          <div className="hidden lg:flex items-center gap-2">
            <ThemeToggle />
            <Link to="/login" className={homeButton.outline}>
              Sign In
            </Link>
            <Link to="/register" className={homeButton.primary}>
              Create Account
            </Link>
          </div>

          {/* Phones and tablets */}
          <div className="lg:hidden flex items-center gap-2">
            <ThemeToggle />
            <span className="hidden sm:block">
              <Link to="/login" className={homeButton.outline}>
                Sign In
              </Link>
            </span>
            <button
              type="button"
              onClick={() => setIsOpen((v) => !v)}
              className="w-9 h-9 inline-flex items-center justify-center rounded-xl text-slate-900 hover:bg-primary/5 transition-colors"
              aria-expanded={isOpen}
              aria-controls="home-menu"
              aria-label={isOpen ? "Close Menu" : "Open Menu"}
            >
              {isOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {isOpen && (
          <div id="home-menu" className="lg:hidden border-t border-border/50 px-4 pb-4 pt-3">
            <div className="flex flex-col gap-1">
              {HOME_SECTIONS.map((s) => (
                <a key={s.href} href={s.href} onClick={close} className={linkClass}>
                  {s.label}
                </a>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2 mt-3">
              <Link to="/login" onClick={close} className={homeButton.outline}>
                Sign In
              </Link>
              <Link to="/register" onClick={close} className={homeButton.primary}>
                Create Account
              </Link>
            </div>
          </div>
        )}
      </div>
    </nav>
  );
};

export default Navbar;
