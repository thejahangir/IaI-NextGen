import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { authenticateUser, mockUsers, type MockUser, type UserRole } from "./mockCredentials";

// Client-side only: this controls what the UI shows. Once there is a backend,
// the server must check the session and role on every request as well.

export type SessionUser = Omit<MockUser, "passwordHash">;

interface AuthValue {
  user: SessionUser | null;
  /** True after a deliberate sign-out, so the next login starts at the dashboard. */
  signedOut: boolean;
  login: (email: string, password: string) => boolean;
  logout: () => void;
}

const STORAGE_KEY = "iai-session";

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

const toSessionUser = ({ email, role, name }: MockUser): SessionUser => ({ email, role, name });

// Only the email is stored. The role is always looked up, so editing the
// stored value cannot pair an account with a different role.
function readSession(): SessionUser | null {
  try {
    const email = localStorage.getItem(STORAGE_KEY);
    const match = mockUsers.find((u) => u.email === email);
    return match ? toSessionUser(match) : null;
  } catch {
    return null;
  }
}

function writeSession(email: string | null) {
  try {
    if (email) localStorage.setItem(STORAGE_KEY, email);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage is blocked: the session lasts until the page is reloaded.
  }
}

/** Where to go after login: the page first asked for if the role may open it, else the role's dashboard. */
export function landingPath(role: UserRole, from?: string): string {
  const home = ROLE_HOME[role];
  const path = from?.split(/[?#]/)[0];
  return from && (path === home || path?.startsWith(`${home}/`)) ? from : home;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(readSession);
  const [signedOut, setSignedOut] = useState(false);

  // Follow logins and logouts made in other tabs (key is null when storage is cleared).
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY || e.key === null) setUser(readSession());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const login = (email: string, password: string) => {
    const match = authenticateUser(email, password);
    if (!match) return false;
    writeSession(match.email);
    setSignedOut(false);
    setUser(toSessionUser(match));
    return true;
  };

  const logout = () => {
    writeSession(null);
    setSignedOut(true);
    setUser(null);
  };

  return <AuthContext.Provider value={{ user, signedOut, login, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}

/** Signed out: go to login. Wrong role: go to the user's own dashboard. */
export function RequireRole({ role, children }: { role: UserRole; children: ReactNode }) {
  const { user, signedOut } = useAuth();
  const location = useLocation();

  if (!user) {
    const from = location.pathname + location.search + location.hash;
    return <Navigate to="/login" replace state={signedOut ? null : { from }} />;
  }
  if (user.role !== role) return <Navigate to={ROLE_HOME[user.role]} replace />;
  return <>{children}</>;
}

/** /dashboard sends each user to their own dashboard. */
export function DashboardRedirect() {
  const { user } = useAuth();
  return <Navigate to={user ? ROLE_HOME[user.role] : "/login"} replace />;
}
