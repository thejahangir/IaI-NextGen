import { useEffect, useState } from "react";
import { User, Mail, Phone, MapPin, Building, Shield, Save, CheckCircle2, Loader2, Undo2, ArrowRight } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { Link } from "react-router-dom";
import { useAuth } from "../../lib/auth";
import { supabase } from "../../../lib/supabase";
import { AdminBriefingCard } from "../../components/SuperAdminAIComponents";

import { HelperGroup } from "../../components/AccountManagerAITools";
export default function AccountManagerProfile() {
  const { user } = useAuth();
  const [iaiUserId, setIaiUserId] = useState<string | null>(null);
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [department, setDepartment] = useState("");
  const [joinDate, setJoinDate] = useState("—");
  const [cityOptions, setCityOptions] = useState<string[]>([]);
  const [managedCompanies, setManagedCompanies] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [saveError, setSaveError] = useState("");
  // What is saved now, to know when there are changes and to undo them.
  const [savedValues, setSavedValues] = useState({ phone: "", city: "", department: "" });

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
      supabase.from("companies").select("id, name, account_manager_id").order("name"),
    ]).then(([userRes, cityRes, compRes]) => {
      if (!active) return;
      if (cityRes.data) setCityOptions(cityRes.data.map((c: any) => c.name));
      const row = userRes.data as any;
      if (row) {
        setIaiUserId(row.id);
        setPhone(row.phone || "");
        setCity(row.city || "");
        setDepartment(row.department || "");
        setSavedValues({ phone: row.phone || "", city: row.city || "", department: row.department || "" });
        if (row.created_at) {
          setJoinDate(new Date(row.created_at).toLocaleDateString("en-GB", { month: "long", year: "numeric" }));
        }
        if (compRes.data) {
          setManagedCompanies(
            compRes.data.filter((c: any) => c.account_manager_id === row.id).map((c: any) => c.name)
          );
        }
      } else if (compRes.data) {
        setManagedCompanies(compRes.data.slice(0, 4).map((c: any) => c.name));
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
        setSaveError("Your changes were not saved. Please try again.");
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
            department: department.trim() || "Client Success",
            role: "account_manager",
            is_active: true,
          },
          { onConflict: "email" }
        )
        .select("id")
        .maybeSingle();
      if (error) {
        setSaving(false);
        setSaveError("Your changes were not saved. Please try again.");
        return;
      }
      if (data?.id) setIaiUserId(data.id);
    }
    setSavedValues({ phone: phone.trim(), city: city.trim(), department: department.trim() });
    setSaving(false);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  const dirty = phone.trim() !== savedValues.phone || city.trim() !== savedValues.city || department.trim() !== savedValues.department;
  const undo = () => {
    setPhone(savedValues.phone);
    setCity(savedValues.city);
    setDepartment(savedValues.department);
    setSaveError("");
  };
  // Ask before closing the tab with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const filled = [user?.email, phone.trim(), city.trim(), department.trim()].filter(Boolean).length;
  const percent = Math.round((filled / 4) * 100);
  const missing = [!phone.trim() && "phone number", !city.trim() && "location", !department.trim() && "department"].filter(Boolean) as string[];

  const fullName = user?.name || user?.email || "Account Manager";
  const initials = fullName
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="space-y-6 pb-24">
      <div>
        <h2 className="text-3xl font-bold font-heading text-foreground tracking-tight">My Profile</h2>
        <p className="text-muted-foreground mt-1">Your Account Manager details and the clients assigned to you.</p>
      </div>

      <HelperGroup>
        <AdminBriefingCard
          title="Summary of your clients"
          subtitle="See which clients you look after and what needs your attention."
          scope="Account Manager Portfolio Ownership"
          summaryData={{
            city: city || "Not set",
            managedCompanies,
          }}
          buttonLabel="Get Summary"
        />
      </HelperGroup>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-2xl border border-border/50 shadow-sm overflow-hidden"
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
              <h3 className="text-2xl font-bold text-foreground">{fullName}</h3>
              <p className="text-muted-foreground font-medium flex items-center gap-2 mt-1">
                <Shield className="w-4 h-4 text-primary" />
                {user?.role ?? "Account Manager"}
              </p>
            </div>
            <div className="w-full sm:w-72">
              <div className="flex items-center justify-between text-sm">
                <span className="font-bold text-slate-900">Profile {percent}% complete</span>
                {savedNotice && <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700"><CheckCircle2 className="w-3.5 h-3.5" /> Saved</span>}
              </div>
              <div className="mt-1.5 h-2 rounded-full bg-slate-100 overflow-hidden" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="Profile complete">
                <div className={`h-full rounded-full ${percent === 100 ? "bg-emerald-500" : "bg-primary"}`} style={{ width: `${percent}%` }} />
              </div>
              {missing.length > 0 && !loading && <p className="text-xs text-slate-900 mt-1">Add your {missing.join(", ")}.</p>}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-6 mt-8">
            <div className="space-y-5">
              <div>
                <label className="text-xs font-bold text-slate-900">Email Address</label>
                <div className="flex items-center gap-3 mt-2 text-foreground font-medium px-3.5 py-2.5 rounded-xl bg-slate-50 border border-border/50">
                  <Mail className="w-4 h-4 text-muted-foreground/70" />
                  {user?.email ?? "—"}
                </div>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-900">Phone Number</label>
                <div className="flex items-center gap-2.5 mt-2 px-3.5 py-2 rounded-xl border border-border bg-white focus-within:ring-2 focus-within:ring-primary/20">
                  <Phone className="w-4 h-4 text-muted-foreground/70 shrink-0" />
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Enter phone number..."
                    className="w-full text-sm font-medium text-foreground focus:outline-none bg-transparent"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-900">Location</label>
                <div className="flex items-center gap-2.5 mt-2 px-3.5 py-2 rounded-xl border border-border bg-white focus-within:ring-2 focus-within:ring-primary/20">
                  <MapPin className="w-4 h-4 text-muted-foreground/70 shrink-0" />
                  <input
                    type="text"
                    list="am-city-list"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Select or enter city..."
                    className="w-full text-sm font-medium text-foreground focus:outline-none bg-transparent"
                  />
                  <datalist id="am-city-list">
                    {cityOptions.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
              </div>
            </div>

            <div className="space-y-5">
              <div>
                <label className="text-xs font-bold text-slate-900">Department</label>
                <div className="flex items-center gap-2.5 mt-2 px-3.5 py-2 rounded-xl border border-border bg-white focus-within:ring-2 focus-within:ring-primary/20">
                  <Building className="w-4 h-4 text-muted-foreground/70 shrink-0" />
                  <input
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="For example: Client Delivery"
                    className="w-full text-sm font-medium text-foreground focus:outline-none bg-transparent"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-900">Member Since</label>
                <div className="flex items-center gap-3 mt-2 text-foreground font-medium px-3.5 py-2.5 rounded-xl bg-slate-50 border border-border/50">
                  <User className="w-4 h-4 text-muted-foreground/70" />
                  {joinDate}
                </div>
              </div>
              {managedCompanies.length > 0 && (
                <div>
                  <label className="text-xs font-bold text-slate-900">Assigned Accounts</label>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {managedCompanies.map((name) => (
                      <Link
                        key={name}
                        to={`/dashboard/account-manager/postings?company=${encodeURIComponent(name)}`}
                        title={`See the jobs of ${name}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-brand-strong text-xs font-bold border border-blue-100 hover:bg-blue-100 transition-colors"
                      >
                        {name}
                        <ArrowRight className="w-3 h-3" aria-hidden="true" />
                      </Link>
                    ))}
                  </div>
                  <p className="text-xs text-slate-900 mt-1.5">Tap a company to see its jobs.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </motion.div>

      {/* Floating save bar: shows only when something changed */}
      <AnimatePresence>
        {(dirty || saveError) && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-xl bg-white rounded-2xl border border-slate-200 shadow-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3"
            role="region"
            aria-label="Unsaved Changes"
          >
            <p className={`text-sm font-medium ${saveError ? "text-rose-600" : "text-slate-900"}`} role={saveError ? "alert" : undefined}>
              {saveError || "You have changes that are not saved."}
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={undo} disabled={saving} className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 rounded-xl font-bold border border-slate-200 text-slate-900 hover:bg-slate-50 transition-colors disabled:opacity-60">
                <Undo2 className="w-4 h-4" aria-hidden="true" /> Undo Changes
              </button>
              <button type="button" onClick={handleSave} disabled={saving || loading} className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 rounded-xl font-bold bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-60">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
