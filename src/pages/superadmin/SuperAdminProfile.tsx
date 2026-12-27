import { useEffect, useMemo, useState } from "react";
import { User, Mail, Phone, MapPin, Building, Shield, Check, CheckCircle2, Loader2, AlertCircle } from "lucide-react";
import { motion } from "motion/react";
import { useAuth } from "../../lib/auth";
import { supabase } from "../../../lib/supabase";
import { AdminBriefingCard } from "../../components/SuperAdminAIComponents";

import { HelperGroup } from "../../components/AccountManagerAITools";
export default function SuperAdminProfile() {
  const { user } = useAuth();
  const [iaiUserId, setIaiUserId] = useState<string | null>(null);
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [department, setDepartment] = useState("");
  const [joinDate, setJoinDate] = useState("—");
  const [cityOptions, setCityOptions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [saveError, setSaveError] = useState("");
  // What was last saved, to know when something changed.
  const [saved, setSaved] = useState({ phone: "", city: "", department: "" });
  const hasChanges = useMemo(
    () => !loading && (phone !== saved.phone || city !== saved.city || department !== saved.department),
    [loading, phone, city, department, saved]
  );
  const CHECKS: [string, string][] = [
    [phone, "Phone number"],
    [city, "Location"],
    [department, "Department"],
  ];
  const missing = CHECKS.filter(([v]) => !v.trim()).map(([, label]) => label);
  const percent = Math.round(((CHECKS.length + 1 - missing.length) / (CHECKS.length + 1)) * 100);

  // Warn before leaving the page with changes not saved.
  useEffect(() => {
    if (!hasChanges) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasChanges]);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    let active = true;
    Promise.all([
      user?.email
        ? supabase
            .from("iai_users")
            .select("id, phone, city, department, created_at")
            .eq("email", user.email)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      supabase.from("cities").select("name").order("name"),
    ]).then(([userRes, cityRes]) => {
      if (!active) return;
      if (cityRes.data) setCityOptions(cityRes.data.map((c: any) => c.name));
      const row = userRes.data as any;
      if (row) {
        setIaiUserId(row.id);
        setPhone(row.phone || "");
        setCity(row.city || "");
        setDepartment(row.department || "");
        setSaved({ phone: row.phone || "", city: row.city || "", department: row.department || "" });
        if (row.created_at) {
          setJoinDate(new Date(row.created_at).toLocaleDateString("en-GB", { month: "long", year: "numeric" }));
        }
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [user?.email]);

  const handleSave = async () => {
    if (!supabase || !user?.email) return;
    setSaving(true);
    setSavedNotice(false);
    setSaveError("");
    if (iaiUserId) {
      const { error } = await supabase
        .from("iai_users")
        .update({ phone: phone.trim(), city: city.trim(), department: department.trim() })
        .eq("id", iaiUserId);
      if (error) {
        setSaving(false);
        setSaveError("Could not save your profile. Please try again.");
        return;
      }
    } else {
      const { data, error } = await supabase
        .from("iai_users")
        .upsert(
          {
            full_name: user.name || user.email,
            email: user.email,
            phone: phone.trim(),
            city: city.trim() || "Bengaluru",
            department: department.trim() || "Platform Administration",
            role: "super_admin",
            is_active: true,
          },
          { onConflict: "email" }
        )
        .select("id")
        .maybeSingle();
      if (error) {
        setSaving(false);
        setSaveError("Could not save your profile. Please try again.");
        return;
      }
      if (data?.id) setIaiUserId(data.id);
    }
    setSaving(false);
    setSaved({ phone, city, department });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  const fullName = user?.name || user?.email || "SuperAdmin";
  const initials = fullName
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="w-full space-y-6 pb-8">
      <div>
        <h1 className="text-2xl font-bold font-heading text-foreground">My Profile</h1>
        <p className="text-slate-900 mt-1 text-sm">Your contact details and department.</p>
      </div>

      {saveError && (
        <div role="alert" className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          {saveError}
        </div>
      )}
      {savedNotice && (
        <div role="status" className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          Profile saved.
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
        <p className="text-sm font-bold text-slate-900">Profile {percent}% complete</p>
        <div className="mt-2 h-2 rounded-full bg-slate-100 overflow-hidden" role="progressbar" aria-label="Profile complete" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
          <div className={`h-full rounded-full ${percent === 100 ? "bg-emerald-500" : "bg-primary"}`} style={{ width: `${percent}%` }} />
        </div>
        <p className="text-xs text-slate-900 mt-2">{missing.length ? `Still to add: ${missing.join(", ")}.` : "Everything is filled in."}</p>
      </div>

      <HelperGroup>
        <AdminBriefingCard
          title="Account check"
          subtitle="Get a quick checklist for your SuperAdmin account."
          scope="SuperAdmin Profile & Governance"
          // No name or email: only what is filled in.
          summaryData={{
            role: user?.role,
            hasPhone: Boolean(phone.trim()),
            city: city || "Unassigned",
            department: department || "Unassigned",
          }}
          buttonLabel="Get Checklist"
        />
      </HelperGroup>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
      >
        <div className="h-32 bg-gradient-to-r from-primary/20 to-accent/20 relative" />

        <div className="px-8 pb-8 relative">
          <div className="absolute -top-12 left-8 w-24 h-24 rounded-full bg-white p-1.5 shadow-md">
            <div className="w-full h-full rounded-full bg-primary/10 flex items-center justify-center border border-primary/20 text-3xl font-bold text-primary">
              {initials}
            </div>
          </div>

          <div className="pt-16 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900">{fullName}</h2>
              <p className="text-muted-foreground font-medium flex items-center gap-2 mt-1">
                <Shield className="w-4 h-4 text-primary" />
                {user?.role ?? "SuperAdmin"}
              </p>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-6 mt-8">
            <div className="space-y-5">
              <div>
                <p className="text-sm font-bold text-slate-900">Email</p>
                <div className="flex items-center gap-3 mt-2 text-foreground font-medium px-3.5 py-2.5 rounded-xl bg-slate-50 border border-border/50">
                  <Mail className="w-4 h-4 text-muted-foreground/70" />
                  {user?.email ?? "—"}
                </div>
              </div>
              <div>
                <label htmlFor="sa-phone" className="text-sm font-bold text-slate-900">Phone Number</label>
                <div className="flex items-center gap-2.5 mt-2 px-3.5 py-2 rounded-xl border border-border bg-white focus-within:ring-2 focus-within:ring-primary/20">
                  <Phone className="w-4 h-4 text-muted-foreground/70 shrink-0" />
                  <input
                    type="tel"
                    id="sa-phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Enter phone number..."
                    className="w-full text-sm font-medium text-foreground focus:outline-none bg-transparent"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="sa-city" className="text-sm font-bold text-slate-900">Location</label>
                <div className="flex items-center gap-2.5 mt-2 px-3.5 py-2 rounded-xl border border-border bg-white focus-within:ring-2 focus-within:ring-primary/20">
                  <MapPin className="w-4 h-4 text-muted-foreground/70 shrink-0" />
                  <input
                    type="text"
                    list="superadmin-city-list"
                    id="sa-city"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Select or enter city..."
                    className="w-full text-sm font-medium text-foreground focus:outline-none bg-transparent"
                  />
                  <datalist id="superadmin-city-list">
                    {cityOptions.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
              </div>
            </div>

            <div className="space-y-5">
              <div>
                <label htmlFor="sa-dept" className="text-sm font-bold text-slate-900">Department</label>
                <div className="flex items-center gap-2.5 mt-2 px-3.5 py-2 rounded-xl border border-border bg-white focus-within:ring-2 focus-within:ring-primary/20">
                  <Building className="w-4 h-4 text-muted-foreground/70 shrink-0" />
                  <input
                    type="text"
                    id="sa-dept"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="Enter department..."
                    className="w-full text-sm font-medium text-foreground focus:outline-none bg-transparent"
                  />
                </div>
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900">Member Since</p>
                <div className="flex items-center gap-3 mt-2 text-foreground font-medium px-3.5 py-2.5 rounded-xl bg-slate-50 border border-border/50">
                  <User className="w-4 h-4 text-muted-foreground/70" />
                  {joinDate}
                </div>
              </div>
            </div>
          </div>
        </div>
      </motion.div>

      {hasChanges && (
        <div className="sticky bottom-4 z-20 bg-white border border-slate-200 shadow-lg rounded-2xl px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-900">You have changes that are not saved.</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setPhone(saved.phone);
                setCity(saved.city);
                setDepartment(saved.department);
              }}
              className="min-h-9 py-1.5 px-4 text-sm bg-white border border-slate-200 text-slate-900 font-bold rounded-xl hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 bg-primary text-white font-bold rounded-xl hover:bg-primary/90 disabled:opacity-60"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Check className="w-4 h-4" aria-hidden="true" />}
              Save Changes
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
