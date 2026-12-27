import { useEffect, useMemo, useState, type ChangeEvent, type ReactNode } from "react";
import { User, Mail, Phone, MapPin, Building, Camera, AlertCircle, CheckCircle2, Loader2, type LucideIcon } from "lucide-react";
import { useAuth } from "../../lib/auth";
import { supabase } from "../../../lib/supabase";
import { resolveClientCompany } from "../../lib/portalData";
import { AdminBriefingCard } from "../../components/SuperAdminAIComponents";

import { HelperGroup } from "../../components/AccountManagerAITools";
type Profile = { fullName: string; email: string; mobile: string; city: string; organization: string; logoUrl: string };

const FIELDS: { key: keyof Profile; label: string }[] = [
  { key: "fullName", label: "your name" },
  { key: "mobile", label: "mobile" },
  { key: "organization", label: "company" },
  { key: "city", label: "city" },
  { key: "logoUrl", label: "logo" },
];

const inputCls =
  "w-full bg-white border border-slate-200 rounded-xl px-3 h-9 text-sm font-medium focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20";

function Field({ id, label, icon: Icon, children }: { id: string; label: string; icon: LucideIcon; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-1.5">
        <Icon className="w-4 h-4" aria-hidden="true" /> {label}
      </label>
      {children}
    </div>
  );
}

export default function AnternRecruiterProfile() {
  const { user } = useAuth();
  const [isSaving, setIsSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const empty: Profile = { fullName: user?.name || "", email: user?.email || "", mobile: "", city: "", organization: "", logoUrl: "" };
  const [saved, setSaved] = useState<Profile>(empty);
  const [form, setForm] = useState<Profile>(empty);

  useEffect(() => {
    let active = true;
    Promise.all([
      resolveClientCompany(user?.id),
      user?.id ? supabase.from("accounts").select("full_name, email").eq("id", user.id).maybeSingle() : Promise.resolve({ data: null }),
    ]).then(([ctx, accRes]) => {
      if (!active) return;
      const next: Profile = {
        fullName: accRes.data?.full_name || ctx.contactPersonName || user?.name || "",
        email: accRes.data?.email || ctx.contactPersonEmail || user?.email || "",
        mobile: ctx.contactPersonMobile || ctx.mobile || "",
        city: ctx.address || "",
        organization: ctx.companyName || "",
        logoUrl: ctx.logoUrl || localStorage.getItem("iai_recruiter_brand_logo") || "",
      };
      setSaved(next);
      setForm(next);
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [user?.id, user?.name, user?.email]);

  const dirty = useMemo(() => (Object.keys(form) as (keyof Profile)[]).some((k) => form[k] !== saved[k]), [form, saved]);
  const missing = FIELDS.filter((f) => !String(saved[f.key] || "").trim());
  const pct = Math.round(((FIELDS.length - missing.length) / FIELDS.length) * 100);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const handleSave = async () => {
    if (!form.fullName.trim()) {
      setBanner({ type: "error", text: "Write your name." });
      return;
    }
    setIsSaving(true);
    setBanner(null);
    try {
      if (user?.id) {
        const { error: accErr } = await supabase.from("accounts").update({ full_name: form.fullName.trim() }).eq("id", user.id);
        if (accErr) {
          setBanner({ type: "error", text: "Could not save your name. Please try again." });
          return;
        }
        const { error: profErr } = await supabase.from("client_profiles").upsert({
          id: user.id,
          company_name: form.organization || "Recruiter Workspace",
          contact_person_name: form.fullName.trim(),
          contact_person_mobile: form.mobile,
          contact_person_email: form.email,
          address: form.city,
          logo_url: form.logoUrl,
          updated_at: new Date().toISOString(),
        });
        if (profErr) {
          setBanner({ type: "error", text: "Could not save your profile. Please try again." });
          return;
        }
      }
      if (form.logoUrl) {
        try {
          localStorage.setItem("iai_recruiter_brand_logo", form.logoUrl);
        } catch {
          // Too big to keep in the browser; it is still saved to the account.
        }
      }
      setSaved(form);
      setBanner({ type: "success", text: "Profile saved." });
    } catch (err: any) {
      setBanner({ type: "error", text: err?.message || "Could not save your profile. Please try again." });
    } finally {
      setIsSaving(false);
    }
  };

  const set = (e: ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleLogoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024) {
      setBanner({ type: "error", text: "Choose a logo smaller than 1 MB." });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      if (dataUrl) setForm((prev) => ({ ...prev, logoUrl: dataUrl }));
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="w-full space-y-6 pb-24">
      <div>
        <h1 className="text-2xl font-bold font-heading text-foreground">Recruiter Profile</h1>
        <p className="text-slate-900 mt-1 text-sm">Your contact details and the company you recruit for.</p>
      </div>

      {banner && (
        <div
          role={banner.type === "error" ? "alert" : "status"}
          className={`px-4 py-3 rounded-2xl border text-sm font-semibold flex items-center gap-2 ${
            banner.type === "success" ? "bg-emerald-50 border-emerald-200 text-emerald-700" : "bg-rose-50 border-rose-200 text-rose-700"
          }`}
        >
          {banner.type === "success" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          {banner.text}
        </div>
      )}

      {loaded && (
        <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5" aria-labelledby="profile-complete">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="profile-complete" className="font-bold text-slate-900">
              Profile {pct}% Complete
            </h2>
            {missing.length === 0 && (
              <span className="text-sm font-bold text-emerald-700 flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" /> All done
              </span>
            )}
          </div>
          <div className="mt-3 h-2.5 bg-slate-100 rounded-full overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Profile complete">
            <div className={`h-full rounded-full ${pct === 100 ? "bg-emerald-500" : "bg-primary"}`} style={{ width: `${pct}%` }} />
          </div>
          {missing.length > 0 && <p className="text-sm text-slate-900 mt-2">Still to add: {missing.map((m) => m.label).join(", ")}.</p>}
        </section>
      )}

      <HelperGroup>
        <AdminBriefingCard
          title="Profile check"
          subtitle="Check of your contact details and workspace setup"
          scope="antern_recruiter_profile"
          summaryData={{
            // No name or contact details: only what is filled in.
            organization: saved.organization,
            hasName: Boolean(saved.fullName),
            hasMobile: Boolean(saved.mobile),
            hasLocation: Boolean(saved.city),
            hasLogo: Boolean(saved.logoUrl),
          }}
        />
      </HelperGroup>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="w-24 h-24 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
            {form.logoUrl ? <img src={form.logoUrl} alt="Company logo" className="w-full h-full object-contain" /> : <Building className="w-10 h-10 text-slate-300" aria-hidden="true" />}
          </div>
          <div className="flex-1 min-w-0 space-y-3">
            <div>
              <label htmlFor="fullName" className="text-sm font-bold text-slate-900 block mb-1.5">
                Your Name
              </label>
              <input id="fullName" name="fullName" value={form.fullName} onChange={set} className={`${inputCls} max-w-md text-base`} />
            </div>
            <div className="flex flex-wrap gap-2">
              <label className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 rounded-xl font-bold bg-slate-100 text-slate-900 hover:bg-slate-200 cursor-pointer">
                <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                {form.logoUrl ? "Change Logo" : "Upload Logo"}
                <input type="file" accept="image/*" className="sr-only" onChange={handleLogoUpload} />
              </label>
              {form.logoUrl && (
                <button type="button" onClick={() => setForm((p) => ({ ...p, logoUrl: "" }))} className="min-h-7 py-1 px-3 text-xs rounded-xl font-bold text-rose-700 hover:bg-rose-50">
                  Remove Logo
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="grid lg:grid-cols-2 gap-x-10 gap-y-4 pt-6 border-t border-slate-100">
          <Field id="email" label="Email" icon={Mail}>
            <input id="email" type="email" value={form.email} readOnly aria-readonly="true" className={`${inputCls} bg-slate-50`} />
            <p className="text-xs text-slate-900 mt-1">This is your sign-in email. Ask the admin to change it.</p>
          </Field>
          <Field id="mobile" label="Mobile" icon={Phone}>
            <input id="mobile" type="tel" name="mobile" value={form.mobile} onChange={set} placeholder="+91 98765 43210" className={inputCls} />
          </Field>
          <Field id="organization" label="Company" icon={User}>
            <input id="organization" name="organization" value={form.organization} onChange={set} className={inputCls} />
          </Field>
          <Field id="city" label="City" icon={MapPin}>
            <input id="city" name="city" value={form.city} onChange={set} placeholder="For example: Bengaluru" className={inputCls} />
          </Field>
        </div>
      </div>

      {dirty && (
        <div role="region" aria-label="Unsaved Changes" className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[min(640px,92vw)] flex flex-wrap items-center justify-between gap-3 bg-white px-4 py-3 rounded-2xl border border-blue-100 shadow-lg">
          <p className="text-sm font-bold text-slate-900">You have unsaved changes.</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setForm(saved)} disabled={isSaving} className="min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold bg-white border border-slate-200 text-slate-900 hover:bg-slate-50 disabled:opacity-60">
              Undo Changes
            </button>
            <button type="button" onClick={handleSave} disabled={isSaving} className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 rounded-xl font-bold bg-primary text-white hover:bg-primary/90 disabled:opacity-60">
              {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Changes
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
