import { useState, useEffect, useMemo, type ChangeEvent, type ReactNode } from "react";
import { User, Mail, Phone, MapPin, Globe, Building, Camera, AlertCircle, CheckCircle2, Loader2, type LucideIcon } from "lucide-react";
import { useAuth } from "../../lib/auth";
import { supabase } from "../../../lib/supabase";
import { resolveClientCompany } from "../../lib/portalData";
import { AdminBriefingCard } from "../../components/SuperAdminAIComponents";

import { HelperGroup } from "../../components/AccountManagerAITools";
type Profile = {
  companyName: string;
  mobile: string;
  website: string;
  contactPersonName: string;
  contactPersonMobile: string;
  contactPersonEmail: string;
  address: string;
  logoUrl: string;
};

const FIELDS: { key: keyof Profile; label: string }[] = [
  { key: "companyName", label: "company name" },
  { key: "logoUrl", label: "logo" },
  { key: "mobile", label: "company phone" },
  { key: "website", label: "website" },
  { key: "address", label: "address" },
  { key: "contactPersonName", label: "contact name" },
  { key: "contactPersonMobile", label: "contact mobile" },
  { key: "contactPersonEmail", label: "contact email" },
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

export default function AnternClientProfile() {
  const { user } = useAuth();
  const [isSaving, setIsSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [saved, setSaved] = useState<Profile>({
    companyName: "",
    mobile: "",
    website: "",
    contactPersonName: "",
    contactPersonMobile: "",
    contactPersonEmail: "",
    address: "",
    logoUrl: "",
  });
  const [form, setForm] = useState<Profile>(saved);

  useEffect(() => {
    resolveClientCompany(user?.id).then((ctx) => {
      setCompanyId(ctx.companyId);
      const next: Profile = {
        companyName: ctx.companyName || "",
        mobile: ctx.mobile || "",
        website: ctx.website || "",
        contactPersonName: ctx.contactPersonName || user?.name || "",
        contactPersonMobile: ctx.contactPersonMobile || "",
        contactPersonEmail: ctx.contactPersonEmail || user?.email || "",
        address: ctx.address || "",
        logoUrl: ctx.logoUrl || localStorage.getItem("iai_client_brand_logo") || "",
      };
      setSaved(next);
      setForm(next);
      setLoaded(true);
    });
  }, [user?.id, user?.name, user?.email]);

  const dirty = useMemo(() => (Object.keys(form) as (keyof Profile)[]).some((k) => form[k] !== saved[k]), [form, saved]);
  const missing = FIELDS.filter((f) => !String(saved[f.key] || "").trim());
  const pct = Math.round(((FIELDS.length - missing.length) / FIELDS.length) * 100);

  // Warn before leaving the page with unsaved changes.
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
    if (!form.companyName.trim()) {
      setBanner({ type: "error", text: "Write your company name." });
      return;
    }
    setIsSaving(true);
    setBanner(null);
    try {
      if (user?.id) {
        const { error } = await supabase.from("client_profiles").upsert({
          id: user.id,
          company_id: companyId,
          company_name: form.companyName.trim(),
          mobile: form.mobile,
          website: form.website,
          contact_person_name: form.contactPersonName,
          contact_person_mobile: form.contactPersonMobile,
          contact_person_email: form.contactPersonEmail,
          address: form.address,
          logo_url: form.logoUrl,
          updated_at: new Date().toISOString(),
        });
        if (error) {
          setBanner({ type: "error", text: "Could not save your profile. Please try again." });
          return;
        }
      }
      if (form.logoUrl) {
        try {
          localStorage.setItem("iai_client_brand_logo", form.logoUrl);
        } catch {
          // The logo is too big to keep in the browser; it is still saved to the account.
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

  const set = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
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
        <h1 className="text-2xl font-bold font-heading text-foreground">Company Profile</h1>
        <p className="text-slate-900 mt-1 text-sm">Your company details and the person we contact.</p>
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
          title="Company profile check"
          subtitle="Check of how complete your company profile is and if you are ready to hire"
          scope="antern_client_profile"
          summaryData={{
            companyName: saved.companyName,
            hasLogo: Boolean(saved.logoUrl),
            hasWebsite: Boolean(saved.website),
            hasAddress: Boolean(saved.address),
            hasContactPerson: Boolean(saved.contactPersonName && saved.contactPersonEmail),
          }}
        />
      </HelperGroup>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="relative w-24 h-24 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
            {form.logoUrl ? <img src={form.logoUrl} alt="Company logo" className="w-full h-full object-contain" /> : <Building className="w-10 h-10 text-slate-300" aria-hidden="true" />}
          </div>
          <div className="flex-1 min-w-0 space-y-3">
            <div>
              <label htmlFor="companyName" className="text-sm font-bold text-slate-900 block mb-1.5">
                Company Name
              </label>
              <input id="companyName" name="companyName" value={form.companyName} onChange={set} className={`${inputCls} max-w-md text-base`} />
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

        <div className="grid lg:grid-cols-2 gap-x-10 gap-y-8 pt-6 border-t border-slate-100">
          <div className="space-y-4">
            <h2 className="font-bold text-slate-900">Company Details</h2>
            <Field id="mobile" label="Company Phone" icon={Phone}>
              <input id="mobile" type="tel" name="mobile" value={form.mobile} onChange={set} placeholder="+91 80 1234 5678" className={inputCls} />
            </Field>
            <Field id="website" label="Website" icon={Globe}>
              <input id="website" type="url" name="website" value={form.website} onChange={set} placeholder="https://yourcompany.com" className={inputCls} />
            </Field>
            <Field id="address" label="Address" icon={MapPin}>
              <textarea
                id="address"
                name="address"
                value={form.address}
                onChange={set}
                rows={3}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm font-medium focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 resize-none"
              />
            </Field>
          </div>
          <div className="space-y-4">
            <h2 className="font-bold text-slate-900">Contact Person</h2>
            <Field id="contactPersonName" label="Name" icon={User}>
              <input id="contactPersonName" name="contactPersonName" value={form.contactPersonName} onChange={set} className={inputCls} />
            </Field>
            <Field id="contactPersonMobile" label="Mobile" icon={Phone}>
              <input id="contactPersonMobile" type="tel" name="contactPersonMobile" value={form.contactPersonMobile} onChange={set} className={inputCls} />
            </Field>
            <Field id="contactPersonEmail" label="Email" icon={Mail}>
              <input id="contactPersonEmail" type="email" name="contactPersonEmail" value={form.contactPersonEmail} onChange={set} className={inputCls} />
            </Field>
          </div>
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
