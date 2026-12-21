import { useState } from "react";
import { useAuth } from "../lib/auth";

const field = "flex h-12 w-full rounded-xl border border-input bg-background px-4 text-base shadow-sm transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

/** Asks for a new password twice, and for the current one when askCurrent is set. */
export default function PasswordForm({ askCurrent = false, action, onSaved }: { askCurrent?: boolean; action: string; onSaved?: () => void }) {
  const { setPassword, changePassword } = useAuth();
  const [values, setValues] = useState({ current: "", next: "", again: "" });
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaved(false);
    const problem =
      askCurrent && !values.current ? "Enter your current password."
      : values.next.length < 8 ? "The new password needs at least 8 characters."
      : values.next !== values.again ? "The two new passwords are not the same."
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
  ] as { name: 'current' | 'next' | 'again'; label: string; hint: string }[];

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
          <input
            id={`password-${name}`}
            type="password"
            autoComplete={hint}
            value={values[name]}
            onChange={(e) => setValues((v) => ({ ...v, [name]: e.target.value }))}
            className={field}
          />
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
