import { useRef, useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import { Button } from "@/components/ui/button";
import { landingPath, useAuth, type UserRole } from "../lib/auth";
import { ArrowRight, ShieldCheck, Mail, Lock } from "lucide-react";
import { ThemeToggle } from "../components/ThemeToggle";

// Made by supabase/demo_accounts.sql. The password is not kept in the code.
const DEMO_EMAILS: Record<UserRole, string> = {
  "SuperAdmin": "superadmin@iaminterviewed.com",
  "Account Manager": "accountmanager@company.com",
  "Antern Client": "client@company.com",
  "Antern Recruiter": "recruiter@company.com",
  "Vendor": "vendor@agency.com",
  "Vendor Recruiter": "vendorrecruiter@iaminterviewed.com",
  "Interviewer": "interviewer@iaminterviewed.com",
  "Candidate": "candidate@gmail.com",
};

export default function Login() {
  const { user, error: accountError, retry, login } = useAuth();
  const passwordInput = useRef<HTMLInputElement>(null);
  const [sending, setSending] = useState(false);
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const handleDemoFill = (role: UserRole) => {
    setEmail(DEMO_EMAILS[role]);
    setPassword("");
    setFieldErrors({});
    passwordInput.current?.focus();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    
    const errors: Record<string, string> = {};
    if (!email.trim()) {
      errors.email = "Email Address is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.email = "Please enter a valid email address.";
    }
    if (!password) {
      errors.password = "Password is required.";
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }
    
    setFieldErrors({});

    // On success the redirect below takes over.
    setSending(true);
    try {
      await login(email, password);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSending(false);
    }
  };

  if (user) {
    return <Navigate to={landingPath(user.role, location.state?.from)} replace />;
  }

  return (
    <div className="min-h-screen w-full flex bg-background relative">
      <div className="fixed top-4 right-4 z-50">
        <ThemeToggle className="bg-white/80 border border-border/60 shadow-sm backdrop-blur-md" />
      </div>
      
      {/* Left Column - Image & Branding */}
      <div className="hidden lg:flex w-1/2 relative bg-primary/5 items-center justify-center overflow-hidden">
        {/* Background gradient effects */}
        <div className="absolute top-0 left-0 w-full h-full bg-gradient-to-br from-primary/20 via-primary/5 to-transparent z-0" />
        <div className="absolute -bottom-[20%] -left-[10%] w-[40rem] h-[40rem] bg-accent/20 rounded-full blur-[120px] pointer-events-none" />
        <div className="absolute -top-[10%] -right-[10%] w-[30rem] h-[30rem] bg-primary/20 rounded-full blur-[100px] pointer-events-none" />
        
        <div className="relative z-10 p-12 max-w-2xl text-center">
          <motion.div 
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.7 }}
            className="mb-8 relative"
          >
            <div className="absolute inset-0 bg-white/20 rounded-3xl blur-xl" />
            <img 
              src="https://images.unsplash.com/photo-1573164713988-8665fc963095?ixlib=rb-4.0.3&auto=format&fit=crop&w=1769&q=80" 
              alt="Tech Interview" 
              className="relative rounded-3xl shadow-2xl border-4 border-white/50 object-cover w-full h-[400px]"
            />
          </motion.div>
          <motion.div 
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.2 }}
          >
            <h2 className="text-4xl font-extrabold font-heading text-foreground mb-6">
              Empowering the Next Generation of Tech Teams
            </h2>
            <p className="text-lg text-muted-foreground">
              Connect with top-tier talent and industry-expert interviewers to streamline your hiring process.
            </p>
          </motion.div>
        </div>
      </div>

      {/* Right Column - Form */}
      <div className="w-full lg:w-1/2 flex flex-col justify-center items-center p-6 sm:p-12 relative dark:bg-slate-950">
        <div className="w-full max-w-md mx-auto">
          
          <motion.div 
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5 }}
          >
            <div className="mb-8 text-left">
              <div className="flex items-center gap-4 mb-2">
                <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-6 h-6 text-primary" />
                </div>
                <h1 className="text-3xl sm:text-4xl font-extrabold font-heading text-foreground tracking-tight">
                  Welcome Back
                </h1>
              </div>
              <p className="text-muted-foreground text-lg">
                Log in to your IAmInterviewed account.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6" noValidate>
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <label className="text-sm font-semibold text-foreground flex items-center gap-2">
                    <Mail className="w-4 h-4 text-muted-foreground" />
                    Email Address
                  </label>
                  <AnimatePresence>
                    {fieldErrors.email && (
                      <motion.span 
                        initial={{ opacity: 0, x: 10 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: 10 }}
                        className="text-[11px] text-destructive font-medium"
                      >
                        {fieldErrors.email}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>
                <input
                  type="email"
                  aria-label="Email Address"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (fieldErrors.email) setFieldErrors({...fieldErrors, email: ""});
                  }}
                  className={`flex h-14 w-full rounded-xl border bg-background px-4 py-2 text-base shadow-sm transition-all focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50 ${
                    fieldErrors.email 
                      ? "border-destructive/50 focus-visible:ring-destructive/20 focus-visible:border-destructive" 
                      : "border-input focus-visible:ring-primary focus-visible:border-primary"
                  }`}
                  placeholder="rahul@example.com"
                />
              </div>

              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <label className="text-sm font-semibold text-foreground flex items-center gap-2">
                    <Lock className="w-4 h-4 text-muted-foreground" />
                    Password
                  </label>
                  <div className="flex items-center gap-3">
                    <AnimatePresence>
                      {fieldErrors.password && (
                        <motion.span 
                          initial={{ opacity: 0, x: 10 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: 10 }}
                          className="text-[11px] text-destructive font-medium"
                        >
                          {fieldErrors.password}
                        </motion.span>
                      )}
                    </AnimatePresence>
                    <Link to="/forgot-password" className="text-sm font-medium text-primary hover:underline">
                      Forgot password?
                    </Link>
                  </div>
                </div>
                <input
                  ref={passwordInput}
                  type="password"
                  aria-label="Password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) setFieldErrors({...fieldErrors, password: ""});
                  }}
                  className={`flex h-14 w-full rounded-xl border bg-background px-4 py-2 text-base shadow-sm transition-all focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50 ${
                    fieldErrors.password 
                      ? "border-destructive/50 focus-visible:ring-destructive/20 focus-visible:border-destructive" 
                      : "border-input focus-visible:ring-primary focus-visible:border-primary"
                  }`}
                  placeholder="••••••••"
                />
              </div>

              {(error || accountError) && (
                <motion.div 
                  role="alert"
                  initial={{ opacity: 0, height: 0 }} 
                  animate={{ opacity: 1, height: 'auto' }} 
                  className="p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm font-medium flex items-center gap-2"
                >
                  <div className="w-1.5 h-1.5 rounded-full bg-destructive" />
                  {error || accountError}
                  {!error && <button type="button" onClick={retry} className="ml-auto shrink-0 underline">Try Again</button>}
                </motion.div>
              )}

              <Button type="submit" disabled={sending} className="min-h-9 py-1.5 px-4 text-sm w-full rounded-xl font-bold shadow-lg transition-all hover:scale-[1.02] bg-primary text-primary-foreground hover:bg-primary/90 mt-4">
                {sending ? "Signing In..." : "Sign In"}
                <ArrowRight className="w-5 h-5 ml-2" />
              </Button>

              <div className="text-center mt-6">
                <span className="text-muted-foreground text-sm">Don't have an account? </span>
                <Link to="/register" className="text-primary font-bold text-sm hover:underline">Sign Up</Link>
              </div>
            </form>

            {/* Quick Demo Logins */}
            <div className="mt-6 pt-6 border-t border-border">
              <p className="text-sm font-medium text-muted-foreground mb-4">
                Demo accounts (fills in the email)
              </p>
              <div className="flex flex-col gap-3">
                {[
                  ["SuperAdmin", "Account Manager"],
                  ["Antern Client", "Antern Recruiter"],
                  ["Vendor", "Vendor Recruiter"],
                  ["Interviewer", "Candidate"]
                ].map((row, idx) => (
                  <div key={idx} className="flex flex-wrap gap-2 justify-start">
                    {(row as UserRole[]).map((r) => (
                      <button
                        key={r}
                        onClick={() => handleDemoFill(r)}
                        type="button"
                        className="min-h-7 py-1 px-3 text-xs font-semibold bg-secondary text-secondary-foreground rounded-lg hover:bg-secondary/80 transition-colors border border-border/50"
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-8 text-center">
              <Link to="/" className="text-sm text-muted-foreground hover:text-foreground font-medium transition-colors">
                ← Back to Homepage
              </Link>
            </div>
            
          </motion.div>
        </div>
      </div>
    </div>
  );
}
