import { useRef, useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { landingPath, useAuth, type UserRole } from "../lib/auth";
import { ArrowRight, ShieldCheck } from "lucide-react";
import loginPhoto from "../assets/ing/auth-login.jpg";
import AuthLayout, { FieldError, PasswordInput, authField } from "../components/AuthLayout";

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
    if (!email.trim()) errors.email = "Enter your email address.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "This email address does not look right.";
    if (!password) errors.password = "Enter your password.";

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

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
    <AuthLayout
      icon={<ShieldCheck className="w-6 h-6" />}
      title="Welcome Back"
      subtitle="Sign in to your IAmInterviewed account."
      side={{
        image: loginPhoto,
        heading: "Fair hiring, based on real interviews",
        points: [
          "Every candidate is interviewed by an expert in the same skill.",
          "Clear ratings and notes after each interview.",
          "One place for clients, agencies, interviewers and candidates.",
        ],
      }}
    >
      <form onSubmit={handleSubmit} className="space-y-3" noValidate>
        <div className="space-y-1.5">
          <label htmlFor="login-email" className="text-sm font-semibold text-foreground">Email Address</label>
          <input
            id="login-email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (fieldErrors.email) setFieldErrors({ ...fieldErrors, email: "" });
            }}
            aria-invalid={!!fieldErrors.email || undefined}
            aria-describedby={fieldErrors.email ? "login-email-error" : undefined}
            className={authField(!!fieldErrors.email)}
            placeholder="rahul@example.com"
          />
          <FieldError id="login-email-error" text={fieldErrors.email} />
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between items-center">
            <label htmlFor="login-password" className="text-sm font-semibold text-foreground">Password</label>
            <Link to="/forgot-password" className="text-sm font-semibold text-primary hover:underline">
              Forgot Password?
            </Link>
          </div>
          <PasswordInput
            id="login-password"
            inputRef={passwordInput}
            autoComplete="current-password"
            value={password}
            onChange={(v) => {
              setPassword(v);
              if (fieldErrors.password) setFieldErrors({ ...fieldErrors, password: "" });
            }}
            bad={!!fieldErrors.password}
            describedBy={fieldErrors.password ? "login-password-error" : undefined}
          />
          <FieldError id="login-password-error" text={fieldErrors.password} />
        </div>

        {(error || accountError) && (
          <motion.div
            role="alert"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm font-medium flex items-center gap-2"
          >
            <span>{error || accountError}</span>
            {!error && (
              <button type="button" onClick={retry} className="ml-auto shrink-0 min-h-7 py-1 px-3 text-xs font-bold rounded-xl border border-destructive/30 hover:bg-destructive/10">
                Try Again
              </button>
            )}
          </motion.div>
        )}

        <Button type="submit" disabled={sending} className="min-h-9 py-1.5 px-4 text-sm w-full rounded-xl font-bold shadow-sm bg-primary text-primary-foreground hover:bg-primary/90">
          {sending ? "Signing In..." : "Sign In"}
          <ArrowRight className="w-4 h-4 ml-2" aria-hidden="true" />
        </Button>

        <p className="text-center text-sm text-foreground">
          New candidate?{" "}
          <Link to="/register" className="text-primary font-bold hover:underline">Create Account</Link>
        </p>
      </form>

      {/* Quick demo logins */}
      <section aria-labelledby="demo-title" className="mt-8 pt-6 border-t border-border">
        <h2 id="demo-title" className="text-sm font-bold text-foreground">Demo Accounts</h2>
        <p className="text-sm text-foreground mb-3">Pick a role to fill in the email, then type the password.</p>
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(DEMO_EMAILS) as UserRole[]).map((r) => (
            <button
              key={r}
              onClick={() => handleDemoFill(r)}
              type="button"
              aria-pressed={email === DEMO_EMAILS[r]}
              className={`min-h-7 py-1 px-3 text-xs font-semibold rounded-xl border transition-colors text-left ${
                email === DEMO_EMAILS[r]
                  ? "bg-primary/10 border-primary text-primary"
                  : "bg-secondary text-secondary-foreground border-border/50 hover:bg-secondary/80"
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </section>
    </AuthLayout>
  );
}
