import { useEffect, useState } from "react";
import { User, Mail, Phone, MapPin, Building, Shield, Save, CheckCircle2, Loader2 } from "lucide-react";
import { motion } from "motion/react";
import { useAuth } from "../../lib/auth";
import { supabase } from "../../../lib/supabase";
import { AdminBriefingCard } from "../../components/SuperAdminAIComponents";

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
    if (iaiUserId) {
      const { error } = await supabase
        .from("iai_users")
        .update({ phone: phone.trim(), city: city.trim(), department: department.trim() })
        .eq("id", iaiUserId);
      if (error) {
        setSaving(false);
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
        return;
      }
      if (data?.id) setIaiUserId(data.id);
    }
    setSaving(false);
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
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h2 className="text-3xl font-bold font-heading text-foreground tracking-tight">My Profile</h2>
        <p className="text-muted-foreground mt-1">Manage your live SuperAdmin profile synced with Supabase Auth &amp; `iai_users`.</p>
      </div>

      <AdminBriefingCard
        title="AI Admin Role Summary"
        subtitle="Generate an instant governance checklist tailored to your SuperAdmin profile."
        scope="SuperAdmin Profile & Governance"
        summaryData={{
          name: fullName,
          email: user?.email,
          role: user?.role,
          city: city || "Unassigned",
          department: department || "Unassigned",
        }}
        buttonLabel="Governance Check"
      />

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
                {user?.role ?? "SuperAdmin"}
              </p>
            </div>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || loading}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold bg-[#0085F7] hover:bg-[#0085F7]/90 text-white shadow-sm disabled:opacity-60 transition-all"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : savedNotice ? <CheckCircle2 className="w-4 h-4" /> : <Save className="w-4 h-4" />}
              {saving ? "Saving..." : savedNotice ? "Saved to DB" : "Save Profile"}
            </button>
          </div>

          <div className="grid sm:grid-cols-2 gap-6 mt-8">
            <div className="space-y-5">
              <div>
                <label className="text-xs font-bold text-muted-foreground uppercase tracking-widest">Email Address</label>
                <div className="flex items-center gap-3 mt-2 text-foreground font-medium px-3.5 py-2.5 rounded-xl bg-slate-50 border border-border/50">
                  <Mail className="w-4 h-4 text-muted-foreground/70" />
                  {user?.email ?? "—"}
                </div>
              </div>
              <div>
                <label className="text-xs font-bold text-muted-foreground uppercase tracking-widest">Phone Number</label>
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
                <label className="text-xs font-bold text-muted-foreground uppercase tracking-widest">Location</label>
                <div className="flex items-center gap-2.5 mt-2 px-3.5 py-2 rounded-xl border border-border bg-white focus-within:ring-2 focus-within:ring-primary/20">
                  <MapPin className="w-4 h-4 text-muted-foreground/70 shrink-0" />
                  <input
                    type="text"
                    list="superadmin-city-list"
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
                <label className="text-xs font-bold text-muted-foreground uppercase tracking-widest">Department</label>
                <div className="flex items-center gap-2.5 mt-2 px-3.5 py-2 rounded-xl border border-border bg-white focus-within:ring-2 focus-within:ring-primary/20">
                  <Building className="w-4 h-4 text-muted-foreground/70 shrink-0" />
                  <input
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="Enter department..."
                    className="w-full text-sm font-medium text-foreground focus:outline-none bg-transparent"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-bold text-muted-foreground uppercase tracking-widest">Member Since</label>
                <div className="flex items-center gap-3 mt-2 text-foreground font-medium px-3.5 py-2.5 rounded-xl bg-slate-50 border border-border/50">
                  <User className="w-4 h-4 text-muted-foreground/70" />
                  {joinDate}
                </div>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
