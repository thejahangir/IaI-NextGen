import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useAuth } from "../lib/auth";

const field = "flex h-11 w-full rounded-xl border border-input bg-background pl-4 pr-12 text-base shadow-sm transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

/** 0 to 4, from length and the kinds of characters used. */
export function strengthOf(pw: string) {
  if (!pw) return 0;
  let s = 0;
  if (pw.length >= 8) s++;
  if (pw.length >= 12) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) s++;
  if (pw.length < 8) s = 1;
  return s;
}
export const STRENGTH = [
  { label: "", bar: "bg-slate-200", text: "" },
  { label: "Weak", bar: "bg-rose-500", text: "text-rose-700" },
  { label: "Fair", bar: "bg-amber-500", text: "text-amber-700" },
  { label: "Good", bar: "bg-blue-500", text: "text-brand-strong" },
  { label: "Strong", bar: "bg-emerald-500", text: "text-emerald-700" },
];

/** Asks for a new password twice, and for the current one when askCurrent is set. */
export default function PasswordForm({ askCurrent = false, action, onSaved }: { askCurrent?: boolean; action: string; onSaved?: () => void }) {
  const { setPassword, changePassword } = useAuth();
  const [values, setValues] = useState({ current: "", next: "", again: "" });
  const [shown, setShown] = useState({ current: false, next: false, again: false });
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaved(false);
    const problem =
      askCurrent && !values.current ? "Enter your current password."
      : values.next.length < 8 ? "The new password needs at least 8 characters."
      : values.next !== values.again ? "The two new passwords are not the same."
      : askCurrent && values.next === values.current ? "The new password must be different from the current one."
      : "";
    setError(problem);
    if (problem || saving) return;
    setSaving(true);
    try {
      if (askCurrent) await changePassword(values.current, values.next);
      else await setPassword(values.next);
      setValues({ current: "", next: "", again: "" });
      setSaved(true);
      onSaved?.();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const inputs = [
    ...(askCurrent ? [{ name: "current", label: "Current Password", hint: "current-password" }] : []),
    { name: "next", label: "New Password", hint: "new-password" },
    { name: "again", label: "Confirm New Password", hint: "new-password" },
  ] as { name: "current" | "next" | "again"; label: string; hint: string }[];

  const strength = strengthOf(values.next);
  const mismatch = values.again.length > 0 && values.next !== values.again;
  const matches = values.again.length > 0 && values.next === values.again;

  return (
    <form
      noValidate
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      {inputs.map(({ name, label, hint }) => (
        <div key={name} className="space-y-2">
          <label htmlFor={`password-${name}`} className="text-sm font-semibold text-foreground">{label}</label>
          <div className="relative">
            <input
              id={`password-${name}`}
              type={shown[name] ? "text" : "password"}
              autoComplete={hint}
              value={values[name]}
              onChange={(e) => {
                setValues((v) => ({ ...v, [name]: e.target.value }));
                setError("");
                setSaved(false);
              }}
              aria-describedby={name === "next" ? "password-strength" : name === "again" ? "password-match" : undefined}
              aria-invalid={name === "again" && mismatch ? true : undefined}
              className={`${field} ${name === "again" && mismatch ? "border-rose-300" : ""}`}
            />
            <button
              type="button"
              onClick={() => setShown((s) => ({ ...s, [name]: !s[name] }))}
              aria-label={shown[name] ? `Hide ${label}` : `Show ${label}`}
              aria-pressed={shown[name]}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 inline-flex items-center justify-center rounded-lg text-slate-900 hover:bg-slate-100"
            >
              {shown[name] ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
            </button>
          </div>
          {name === "next" && (
            <div id="password-strength" aria-live="polite">
              <div className="flex gap-1" aria-hidden="true">
                {[1, 2, 3, 4].map((n) => (
                  <span key={n} className={`h-1.5 flex-1 rounded-full ${n <= strength ? STRENGTH[strength].bar : "bg-slate-200"}`} />
                ))}
              </div>
              <p className="mt-1 text-xs text-slate-900">
                {values.next ? (
                  <>
                    Strength: <span className={`font-bold ${STRENGTH[strength].text}`}>{STRENGTH[strength].label}</span>
                    {strength < 3 && ". Use 12 or more characters with capitals, numbers and a symbol."}
                  </>
                ) : (
                  "At least 8 characters. Longer is safer."
                )}
              </p>
            </div>
          )}
          {name === "again" && (
            <p id="password-match" aria-live="polite" className={`text-xs font-semibold ${mismatch ? "text-rose-600" : "text-emerald-700"}`}>
              {mismatch ? "The two new passwords are not the same." : matches ? "The passwords match." : ""}
            </p>
          )}
        </div>
      ))}
      {error && <p role="alert" className="text-sm font-medium text-red-600">{error}</p>}
      <p role="status" className={saved ? "text-sm font-medium text-emerald-700" : "sr-only"}>{saved && "Your password was changed."}</p>
      <button type="submit" disabled={saving} className="min-h-9 py-1.5 px-4 text-sm w-full bg-primary text-white font-bold rounded-xl shadow-sm hover:bg-primary/90 transition-colors disabled:opacity-60">
        {saving ? "Saving..." : action}
      </button>
    </form>
  );
}
