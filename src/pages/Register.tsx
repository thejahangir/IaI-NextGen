import { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { useAuth } from "../lib/auth";
import { ArrowRight, Info, Mail, UserPlus } from "lucide-react";
import registerPhoto from "../assets/ing/auth-register.jpg";
import AuthLayout, { FieldError, PasswordInput, authField } from "../components/AuthLayout";
import { STRENGTH, strengthOf } from "../components/PasswordForm";

export default function Register() {
  const { user, register } = useAuth();
  const [sending, setSending] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const clear = (key: string) => {
    if (fieldErrors[key]) setFieldErrors({ ...fieldErrors, [key]: "" });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const errors: Record<string, string> = {};
    if (!name.trim()) errors.name = "Enter your full name.";
    if (!email.trim()) errors.email = "Enter your email address.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "This email address does not look right.";
    if (!password) errors.password = "Choose a password.";
    else if (password.length < 8) errors.password = "Use at least 8 characters.";
    if (password && again !== password) errors.again = "The two passwords are not the same.";

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    // Without email confirmation the person is signed in, and the redirect below takes over.
    setSending(true);
    try {
      setConfirmEmail(await register(name, email, password));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSending(false);
    }
  };

  if (user) return <Navigate to="/dashboard" replace />;

  const strength = strengthOf(password);
  const mismatch = again.length > 0 && again !== password;
  const matches = again.length > 0 && again === password;

  return (
    <AuthLayout
      icon={<UserPlus className="w-6 h-6" />}
      title="Create Account"
      subtitle="Fill in your details to start as a candidate."
      side={{
        image: registerPhoto,
        heading: "Show what you can really do",
        points: [
          "Get interviewed by an expert in your skill.",
          "See your rating and what to work on after every interview.",
          "Practise with questions made for the jobs you want.",
        ],
      }}
    >
      {confirmEmail ? (
        <div role="status" className="bg-primary/5 border border-primary/20 rounded-2xl p-8 text-center">
          <Mail className="w-10 h-10 text-primary mx-auto mb-4" aria-hidden="true" />
          <h2 className="text-xl font-bold mb-2">Check Your Inbox</h2>
          <p className="text-foreground">
            Open the link we sent to <strong>{email}</strong> to finish your account. If you already have an account,{" "}
            <Link to="/login" className="text-primary font-bold hover:underline">Sign In</Link>.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3" noValidate>
          <div className="space-y-1.5">
            <label htmlFor="reg-name" className="text-sm font-semibold text-foreground">Full Name</label>
            <input
              id="reg-name"
              type="text"
              autoComplete="name"
              maxLength={150}
              value={name}
              onChange={(e) => { setName(e.target.value); clear("name"); }}
              aria-invalid={!!fieldErrors.name || undefined}
              aria-describedby={fieldErrors.name ? "reg-name-error" : undefined}
              className={authField(!!fieldErrors.name)}
              placeholder="Rohan Gupta"
            />
            <FieldError id="reg-name-error" text={fieldErrors.name} />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="reg-email" className="text-sm font-semibold text-foreground">Email Address</label>
            <input
              id="reg-email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => { setEmail(e.target.value); clear("email"); }}
              aria-invalid={!!fieldErrors.email || undefined}
              aria-describedby={fieldErrors.email ? "reg-email-error" : undefined}
              className={authField(!!fieldErrors.email)}
              placeholder="rahul@example.com"
            />
            <FieldError id="reg-email-error" text={fieldErrors.email} />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="reg-password" className="text-sm font-semibold text-foreground">Password</label>
            <PasswordInput
              id="reg-password"
              autoComplete="new-password"
              value={password}
              onChange={(v) => { setPassword(v); clear("password"); }}
              bad={!!fieldErrors.password}
              describedBy="reg-strength"
            />
            <div id="reg-strength" aria-live="polite">
              <div className="flex gap-1" aria-hidden="true">
                {[1, 2, 3, 4].map((n) => (
                  <span key={n} className={`h-1.5 flex-1 rounded-full ${n <= strength ? STRENGTH[strength].bar : "bg-secondary"}`} />
                ))}
              </div>
              <p id="reg-password-error" className={`mt-1 min-h-10 text-sm leading-5 ${fieldErrors.password ? "font-medium text-destructive" : "text-foreground"}`}>
                {fieldErrors.password ? (
                  fieldErrors.password
                ) : password ? (
                  <>
                    Strength: <span className={`font-bold ${STRENGTH[strength].text}`}>{STRENGTH[strength].label}</span>
                    {strength < 3 && ". Add capitals, numbers and a symbol."}
                  </>
                ) : (
                  "At least 8 characters. Longer is safer."
                )}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="reg-again" className="text-sm font-semibold text-foreground">Confirm Password</label>
            <PasswordInput
              id="reg-again"
              autoComplete="new-password"
              value={again}
              onChange={(v) => { setAgain(v); clear("again"); }}
              bad={mismatch || !!fieldErrors.again}
              describedBy="reg-match"
            />
            <p id="reg-match" aria-live="polite" className={`min-h-5 text-sm leading-5 font-medium ${mismatch || fieldErrors.again ? "text-destructive" : "text-emerald-700 dark:text-emerald-400"}`}>
              {mismatch || fieldErrors.again ? "The two passwords are not the same." : matches ? "The passwords match." : ""}
            </p>
          </div>

          {error && (
            <motion.div
              role="alert"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm font-medium"
            >
              {error}
            </motion.div>
          )}

          <Button type="submit" disabled={sending} className="min-h-9 py-1.5 px-4 text-sm w-full rounded-xl font-bold shadow-sm bg-primary text-primary-foreground hover:bg-primary/90">
            {sending ? "Creating Your Account..." : "Create Account"}
            <ArrowRight className="w-4 h-4 ml-2" aria-hidden="true" />
          </Button>

          <p className="text-center text-sm text-foreground">
            Already have an account?{" "}
            <Link to="/login" className="text-primary font-bold hover:underline">Sign In</Link>
          </p>

          <p className="flex items-start gap-2 rounded-xl bg-secondary/60 border border-border p-3 text-sm text-foreground">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-primary" aria-hidden="true" />
            <span>This page is for candidates. Interviewers, clients and agencies get an invite from the IAmInterviewed team.</span>
          </p>
        </form>
      )}
    </AuthLayout>
  );
}
