import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { setResume } from "./resume";

// Supabase keeps the login. The role comes from the accounts table, which browsers cannot change,
// and the database checks it again on every request (see supabase/auth.sql).

export type UserRole = "SuperAdmin" | "Vendor Recruiter" | "Antern Recruiter" | "Vendor" | "Candidate" | "Interviewer" | "Antern Client" | "Account Manager";

export interface SessionUser {
  id: string;
  email: string;
  role: UserRole;
  name: string;
}

interface AuthValue {
  user: SessionUser | null;
  /** True until we know who is signed in. */
  loading: boolean;
  /** Why the account of a signed-in person could not be loaded. */
  error: string;
  retry: () => void;
  /** True after a deliberate sign-out, so the next login starts at the dashboard. */
  signedOut: boolean;
  /** True after opening a password reset link, until a new password is saved. */
  resetting: boolean;
  login: (email: string, password: string) => Promise<void>;
  /** Returns true when the person must first confirm their email address. */
  register: (name: string, email: string, password: string) => Promise<boolean>;
  sendResetLink: (email: string) => Promise<void>;
  setPassword: (password: string) => Promise<void>;
  changePassword: (current: string, next: string) => Promise<void>;
  logout: () => Promise<void>;
}

const ROLE_HOME: Record<UserRole, string> = {
  "SuperAdmin": "/dashboard/superadmin",
  "Account Manager": "/dashboard/account-manager",
  "Antern Client": "/dashboard/antern-client",
  "Antern Recruiter": "/dashboard/antern-recruiter",
  "Vendor": "/dashboard/vendor",
  "Vendor Recruiter": "/dashboard/vendor-recruiter",
  "Interviewer": "/dashboard/interviewer",
  "Candidate": "/dashboard/candidate",
};

const CONNECTION = "Could not connect. Check your internet and try again.";
const MESSAGES: Record<string, string> = {
  invalid_credentials: "The email or password is not correct.",
  email_not_confirmed: "Confirm your email address first. Open the link we sent you.",
  over_request_rate_limit: "Too many tries. Wait a few minutes and try again.",
  over_email_send_rate_limit: "Too many emails were sent. Try again in an hour.",
  email_address_not_authorized: "Emails cannot be sent to this address yet. Ask the IAmInterviewed team for help.",
  email_address_invalid: "This email address cannot be used.",
  user_already_exists: "There is already an account with this email. Sign in instead.",
  email_exists: "There is already an account with this email. Sign in instead.",
  signup_disabled: "New accounts are closed right now.",
  weak_password: "This password is too easy to guess. Choose a longer one.",
  same_password: "Choose a password that is different from the old one.",
  session_not_found: "This link has expired. Ask for a new one.",
};

/** Supabase's answer as an Error whose message can be shown. */
const check = (error: { code?: string } | null) => {
  if (error) throw new Error(MESSAGES[error.code ?? ""] ?? CONNECTION);
};

const client = () => {
  if (!supabase) throw new Error("Supabase is not connected. Check the .env.local file.");
  return supabase;
};

// Read before Supabase removes it from the address: links in our emails open the app with this.
const openedLink = new URLSearchParams(typeof window === "undefined" ? "" : window.location.hash.slice(1));
/** True when the app was opened with an old or used email link. */
export const linkExpired = openedLink.has("error_code");

async function fetchAccount(id: string): Promise<SessionUser> {
  const { data, error } = await client().from("accounts").select("id, email, full_name, role").eq("id", id).maybeSingle();
  if (error) {
    throw new Error(["PGRST205", "42P01"].includes(error.code) ? "Login is not set up yet. Run supabase/auth.sql in the Supabase SQL Editor." : CONNECTION);
  }
  if (!data) throw new Error("There is no account for this login. Ask the IAmInterviewed team for help.");
  return { id: data.id, email: data.email, role: data.role, name: data.full_name };
}

/** Where to go after login: the page first asked for if the role may open it, else the role's dashboard. */
export function landingPath(role: UserRole, from?: string): string {
  const home = ROLE_HOME[role];
  const path = from?.split(/[?#]/)[0];
  return from && (path === home || path?.startsWith(`${home}/`)) ? from : home;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  // undefined: not known yet. null: signed out.
  const [userId, setUserId] = useState<string | null | undefined>(supabase ? undefined : null);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [signedOut, setSignedOut] = useState(false);
  const [resetting, setResetting] = useState(openedLink.get("type") === "recovery" && !linkExpired);

  // Also hears logins and logouts made in other tabs.
  useEffect(() => {
    const listener = supabase?.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") setResetting(true);
      setUserId(session?.user.id ?? null);
    });
    return () => listener?.data.subscription.unsubscribe();
  }, []);

  // The link in an email may open the home page, so go to the right page from there.
  useEffect(() => {
    if (resetting || linkExpired) navigate("/forgot-password", { replace: true });
    else if (openedLink.get("type") === "signup") navigate("/dashboard", { replace: true });
  }, [resetting]);

  useEffect(() => {
    let active = true;
    setUser(null);
    setError("");
    // A resume chosen by one person must not be there for the next one.
    setResume(null);
    if (userId) {
      fetchAccount(userId).then(
        (account) => active && setUser(account),
        (err: Error) => active && setError(err.message),
      );
    }
    return () => {
      active = false;
    };
  }, [userId, attempt]);

  const login = async (email: string, password: string) => {
    check((await client().auth.signInWithPassword({ email: email.trim(), password })).error);
    setSignedOut(false);
  };

  const register = async (name: string, email: string, password: string) => {
    const { data, error: failed } = await client().auth.signUp({
      email: email.trim(),
      password,
      options: { data: { full_name: name.trim() }, emailRedirectTo: `${window.location.origin}/dashboard` },
    });
    check(failed);
    setSignedOut(false);
    return !data.session;
  };

  const sendResetLink = async (email: string) =>
    check((await client().auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/forgot-password` })).error);

  const setPassword = async (password: string) => {
    check((await client().auth.updateUser({ password })).error);
    setResetting(false);
  };

  const changePassword = async (current: string, next: string) => {
    const { error: wrong } = await client().auth.signInWithPassword({ email: user?.email ?? "", password: current });
    if (wrong?.code === "invalid_credentials") throw new Error("The current password is not correct.");
    check(wrong);
    check((await client().auth.updateUser({ password: next })).error);
  };

  const logout = async () => {
    setSignedOut(true);
    // Only this browser: other devices stay signed in.
    await supabase?.auth.signOut({ scope: "local" });
    setResetting(false);
    setUserId(null);
  };

  const loading = userId === undefined || (!!userId && user?.id !== userId && !error);

  return (
    <AuthContext.Provider
      value={{
        user: user?.id === userId ? user : null, loading, error, retry: () => setAttempt((n) => n + 1), signedOut, resetting,
        login, register, sendResetLink, setPassword, changePassword, logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}

/** Shown while the login is checked, or when the account cannot be loaded. */
function AccountStatus() {
  const { error, retry, logout } = useAuth();
  const button = "px-6 py-2.5 rounded-xl text-sm font-bold transition-colors";
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-6 bg-background p-6 text-center">
      <p role={error ? "alert" : "status"} className="max-w-md text-muted-foreground">{error || "Loading your account..."}</p>
      {error && (
        <div className="flex gap-3">
          <button type="button" onClick={retry} className={`${button} bg-primary text-white hover:bg-primary/90`}>Try Again</button>
          <button type="button" onClick={logout} className={`${button} bg-secondary text-foreground hover:bg-secondary/80`}>Sign Out</button>
        </div>
      )}
    </div>
  );
}

/** Signed out: go to login. Wrong role: go to the user's own dashboard. */
export function RequireRole({ role, children }: { role: UserRole; children: ReactNode }) {
  const { user, loading, error, signedOut } = useAuth();
  const location = useLocation();

  if (loading || error) return <AccountStatus />;
  if (!user) {
    const from = location.pathname + location.search + location.hash;
    return <Navigate to="/login" replace state={signedOut ? null : { from }} />;
  }
  if (user.role !== role) return <Navigate to={ROLE_HOME[user.role]} replace />;
  return <>{children}</>;
}

/** /dashboard sends each user to their own dashboard. */
export function DashboardRedirect() {
  const { user, loading, error } = useAuth();
  if (loading || error) return <AccountStatus />;
  return <Navigate to={user ? ROLE_HOME[user.role] : "/login"} replace />;
}
