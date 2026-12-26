import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import { Button } from "@/components/ui/button";
import PasswordForm from "../components/PasswordForm";
import { linkExpired, useAuth } from "../lib/auth";
import { ArrowRight, KeyRound, Mail } from "lucide-react";
import { ThemeToggle } from "../components/ThemeToggle";

export default function ForgotPassword() {
  const navigate = useNavigate();
  // After opening the link from the email, the person chooses a new password here.
  const { user, loading, resetting, sendResetLink } = useAuth();
  const choosing = resetting && (loading || !!user);
  const [error, setError] = useState(linkExpired ? "This link has expired or was already used. Ask for a new one." : "");
  const [sending, setSending] = useState(false);
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    const errors: Record<string, string> = {};
    if (!email.trim()) {
      errors.email = "Email Address is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.email = "Please enter a valid email address.";
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }
    
    setFieldErrors({});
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
    <div className="min-h-screen w-full flex bg-background relative">
      <div className="fixed top-4 right-4 z-50">
        <ThemeToggle className="bg-white/80 border border-border/60 shadow-sm backdrop-blur-md" />
      </div>
      
      {/* Left Column - Image & Branding */}
      <div className="hidden lg:flex w-1/2 relative bg-primary/5 items-center justify-center overflow-hidden">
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
              src="https://images.unsplash.com/photo-1516383740770-fbcc5ccbece0?ixlib=rb-4.0.3&auto=format&fit=crop&w=1769&q=80" 
              alt="Secure Access" 
              className="relative rounded-3xl shadow-2xl border-4 border-white/50 object-cover w-full h-[400px]"
            />
          </motion.div>
          <motion.div 
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.2 }}
          >
            <h2 className="text-4xl font-extrabold font-heading text-foreground mb-6">
              Secure Account Recovery
            </h2>
            <p className="text-lg text-muted-foreground">
              Get back to managing your interviews quickly and securely.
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
            <div className="mb-10 text-left">
              <div className="w-14 h-14 bg-primary/10 rounded-2xl flex items-center justify-center mb-6">
                <KeyRound className="w-7 h-7 text-primary" />
              </div>
              <h1 className="text-4xl font-extrabold font-heading text-foreground tracking-tight mb-3">
                {choosing ? "Choose a New Password" : "Reset Password"}
              </h1>
              <p className="text-muted-foreground text-lg">
                {choosing ? "Use at least 8 characters." : "Enter your email address and we'll send you a link to reset your password."}
              </p>
            </div>

            {choosing ? (
              <PasswordForm action="Save Password" onSaved={() => navigate("/dashboard", { replace: true })} />
            ) : !submitted ? (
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

                {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}

                <Button type="submit" disabled={sending} className="min-h-9 py-1.5 px-4 text-sm w-full rounded-xl font-bold shadow-lg transition-all hover:scale-[1.02] bg-primary text-primary-foreground hover:bg-primary/90 mt-4">
                  {sending ? "Sending..." : "Send Reset Link"}
                  <ArrowRight className="w-5 h-5 ml-2" />
                </Button>
                
                <div className="text-center mt-6">
                  <span className="text-muted-foreground text-sm">Remember your password? </span>
                  <Link to="/login" className="text-primary font-bold text-sm hover:underline">Sign In</Link>
                </div>
              </form>
            ) : (
              <motion.div 
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="bg-primary/5 border border-primary/20 rounded-2xl p-8 text-center"
              >
                <div className="w-16 h-16 bg-primary/20 rounded-full flex items-center justify-center mx-auto mb-4">
                  <svg className="w-8 h-8 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                  </svg>
                </div>
                <h3 className="text-xl font-bold mb-2">Check your inbox</h3>
                <p className="text-muted-foreground mb-6">
                  If there is an account for <strong>{email}</strong>, we have sent it a link to reset the password.
                </p>
                <Button onClick={() => navigate("/login")} variant="outline" className="min-h-9 py-1.5 px-4 text-sm w-full rounded-xl">
                  Return to Login
                </Button>
              </motion.div>
            )}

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
