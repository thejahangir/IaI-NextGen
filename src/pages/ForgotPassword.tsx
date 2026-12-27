import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { motion } from "motion/react";
import { Button } from "@/components/ui/button";
import PasswordForm from "../components/PasswordForm";
import { linkExpired, useAuth } from "../lib/auth";
import { ArrowRight, KeyRound, Mail } from "lucide-react";
import resetPhoto from "../assets/ing/auth-reset.jpg";
import AuthLayout, { FieldError, authField } from "../components/AuthLayout";

export default function ForgotPassword() {
  const navigate = useNavigate();
  // After opening the link from the email, the person chooses a new password here.
  const { user, loading, resetting, sendResetLink } = useAuth();
  const choosing = resetting && (loading || !!user);
  const [error, setError] = useState(linkExpired ? "This link has expired or was already used. Ask for a new one." : "");
  const [sending, setSending] = useState(false);
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [fieldError, setFieldError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const problem = !email.trim()
      ? "Enter your email address."
      : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        ? "This email address does not look right."
        : "";
    setFieldError(problem);
    if (problem) return;

    setError("");
    setSending(true);
    try {
      await sendResetLink(email);
      setSubmitted(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSending(false);
    }
  };

  return (
    <AuthLayout
      icon={<KeyRound className="w-6 h-6" />}
      title={choosing ? "Choose a New Password" : "Reset Password"}
      subtitle={choosing ? "Type it twice so we know it is right." : "Enter your email address and we will send you a link to reset your password."}
      side={{
        image: resetPhoto,
        heading: "Get back to your interviews",
        points: [
          "We email you a link that works once.",
          "Choose a new password and you are signed in.",
          "Your interviews, ratings and notes stay as they were.",
        ],
      }}
    >
      {choosing ? (
        <PasswordForm action="Save Password" onSaved={() => navigate("/dashboard", { replace: true })} />
      ) : !submitted ? (
        <form onSubmit={handleSubmit} className="space-y-3" noValidate>
          <div className="space-y-1.5">
            <label htmlFor="reset-email" className="text-sm font-semibold text-foreground">Email Address</label>
            <input
              id="reset-email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldError) setFieldError("");
              }}
              aria-invalid={!!fieldError || undefined}
              aria-describedby={fieldError ? "reset-email-error" : undefined}
              className={authField(!!fieldError)}
              placeholder="rahul@example.com"
            />
            <FieldError id="reset-email-error" text={fieldError} />
          </div>

          {error && (
            <div role="alert" className="p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm font-medium">
              {error}
            </div>
          )}

          <Button type="submit" disabled={sending} className="min-h-9 py-1.5 px-4 text-sm w-full rounded-xl font-bold shadow-sm bg-primary text-primary-foreground hover:bg-primary/90">
            {sending ? "Sending..." : "Send Reset Link"}
            <ArrowRight className="w-4 h-4 ml-2" aria-hidden="true" />
          </Button>

          <p className="text-center text-sm text-foreground">
            Remember your password?{" "}
            <Link to="/login" className="text-primary font-bold hover:underline">Sign In</Link>
          </p>
        </form>
      ) : (
        <motion.div
          role="status"
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-primary/5 border border-primary/20 rounded-2xl p-8 text-center"
        >
          <div className="w-14 h-14 bg-primary/15 rounded-full flex items-center justify-center mx-auto mb-4">
            <Mail className="w-7 h-7 text-primary" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-bold mb-2">Check Your Inbox</h2>
          <p className="text-foreground mb-6">
            If there is an account for <strong>{email}</strong>, we have sent it a link to reset the password.
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <Button onClick={() => navigate("/login")} variant="outline" className="min-h-9 py-1.5 px-4 text-sm flex-1 rounded-xl">
              Back to Sign In
            </Button>
            <Button onClick={() => setSubmitted(false)} variant="ghost" className="min-h-9 py-1.5 px-4 text-sm flex-1 rounded-xl">
              Use Another Email
            </Button>
          </div>
        </motion.div>
      )}
    </AuthLayout>
  );
}
