import { useEffect, useState } from "react";
import { User, Mail, Phone, MapPin, Building, Camera, Check, AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { motion } from "motion/react";
import { useAuth } from "../../lib/auth";
import { supabase } from "../../../lib/supabase";
import { resolveClientCompany } from "../../lib/portalData";
import { AdminBriefingCard } from "../../components/SuperAdminAIComponents";

export default function AnternRecruiterProfile() {
  const { user } = useAuth();
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [profileData, setProfileData] = useState({
    fullName: user?.name || "",
    email: user?.email || "",
    mobile: "",
    department: "Talent Acquisition",
    city: "",
    organization: "",
    logoUrl: "",
  });
  const [tempData, setTempData] = useState({ ...profileData });

  useEffect(() => {
    let active = true;
    Promise.all([
      resolveClientCompany(user?.id),
      user?.id
        ? supabase.from("accounts").select("full_name, email").eq("id", user.id).maybeSingle()
        : Promise.resolve({ data: null }),
    ]).then(([ctx, accRes]) => {
      if (!active) return;
      const loaded = {
        fullName: accRes.data?.full_name || ctx.contactPersonName || user?.name || "",
        email: accRes.data?.email || ctx.contactPersonEmail || user?.email || "",
        mobile: ctx.contactPersonMobile || ctx.mobile || "",
        department: "Talent Acquisition",
        city: ctx.address || "",
        organization: ctx.companyName || "Recruiter Workspace",
        logoUrl: ctx.logoUrl || localStorage.getItem("iai_recruiter_brand_logo") || "",
      };
      setProfileData(loaded);
      setTempData(loaded);
    });
    return () => {
      active = false;
    };
  }, [user?.id, user?.name, user?.email]);

  const handleSave = async () => {
    setIsSaving(true);
    setBanner(null);
    try {
      if (user?.id) {
        if (tempData.fullName.trim()) {
          const { error: accErr } = await supabase
            .from("accounts")
            .update({ full_name: tempData.fullName.trim() })
            .eq("id", user.id);
          if (accErr) throw accErr;
        }
        const { error: profErr } = await supabase.from("client_profiles").upsert({
          id: user.id,
          company_name: tempData.organization || "Recruiter Workspace",
          contact_person_name: tempData.fullName,
          contact_person_mobile: tempData.mobile,
          contact_person_email: tempData.email,
          address: tempData.city,
          logo_url: tempData.logoUrl,
          updated_at: new Date().toISOString(),
        });
        if (profErr) throw profErr;
      }
      if (tempData.logoUrl) {
        try {
          localStorage.setItem("iai_recruiter_brand_logo", tempData.logoUrl);
        } catch {
          // ignore
        }
      }
      setProfileData(tempData);
      setIsEditing(false);
      setBanner({ type: "success", text: "Recruiter profile saved to Supabase." });
    } catch (err: any) {
      setBanner({ type: "error", text: err?.message || "Failed to update recruiter profile." });
    } finally {
      setIsSaving(false);
    }
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      if (dataUrl) setTempData((prev) => ({ ...prev, logoUrl: dataUrl }));
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="w-full space-y-8">
      <div>
        <h1 className="text-2xl font-bold font-heading text-foreground">Recruiter Profile</h1>
        <p className="text-slate-500 mt-1">Manage your recruiter details, contact information, and workspace branding</p>
      </div>

      {banner && (
        <div
          className={`px-4 py-3 rounded-2xl border text-sm font-semibold flex items-center gap-2 ${
            banner.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-700"
              : "bg-rose-50 border-rose-200 text-rose-700"
          }`}
        >
          {banner.type === "success" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          {banner.text}
        </div>
      )}

      <AdminBriefingCard
        title="AI Recruiter Profile & Operations Brief"
        subtitle="Gemini summary of recruiter contact readiness and sourcing workspace setup"
        scope="antern_recruiter_profile"
        summaryData={{
          recruiterName: profileData.fullName,
          organization: profileData.organization,
          hasMobile: Boolean(profileData.mobile),
          hasLocation: Boolean(profileData.city),
          hasLogo: Boolean(profileData.logoUrl),
        }}
      />

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
      >
        <div className="h-28 bg-gradient-to-r from-primary/20 to-blue-500/20" />
        <div className="px-8 pb-8 relative">
          <div className="absolute -top-12 left-8 w-24 h-24 rounded-full bg-white p-1.5 shadow-md group">
            <div className="relative w-full h-full rounded-full bg-slate-50 border border-slate-200 flex items-center justify-center overflow-hidden">
              {(isEditing ? tempData.logoUrl : profileData.logoUrl) ? (
                <img
                  src={isEditing ? tempData.logoUrl : profileData.logoUrl}
                  alt="Workspace Logo"
                  className="w-full h-full object-cover"
                />
              ) : (
                <Building className="w-9 h-9 text-slate-300" />
              )}
              {isEditing && (
                <label className="absolute inset-0 bg-black/40 flex flex-col items-center justify-center text-white cursor-pointer opacity-0 group-hover:opacity-100 transition-opacity">
                  <Camera className="w-5 h-5 mb-1" />
                  <span className="text-[10px] font-bold">Upload</span>
                  <input type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
                </label>
              )}
            </div>
          </div>

          <div className="pt-16 flex flex-col sm:flex-row justify-between items-start gap-4">
            <div>
              {isEditing ? (
                <input
                  type="text"
                  value={tempData.fullName}
                  onChange={(e) => setTempData({ ...tempData, fullName: e.target.value })}
                  placeholder="Full Name"
                  className="text-2xl font-bold text-slate-800 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 focus:outline-none focus:border-primary"
                />
              ) : (
                <h3 className="text-2xl font-bold text-slate-800">{profileData.fullName || "Antern Recruiter"}</h3>
              )}
              <p className="text-sm text-slate-500 mt-1">{profileData.organization}</p>
            </div>

            <div className="flex gap-3">
              {isEditing ? (
                <>
                  <button
                    onClick={() => {
                      setTempData(profileData);
                      setIsEditing(false);
                    }}
                    className="px-5 py-2.5 bg-white border border-slate-200 text-slate-600 text-sm font-bold rounded-xl hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    disabled={isSaving}
                    onClick={handleSave}
                    className="flex items-center gap-2 px-5 py-2.5 bg-primary text-white text-sm font-bold rounded-xl hover:bg-primary/90 disabled:opacity-60"
                  >
                    {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                    Save Changes
                  </button>
                </>
              ) : (
                <button
                  onClick={() => setIsEditing(true)}
                  className="px-5 py-2.5 bg-primary text-white text-sm font-bold rounded-xl hover:bg-primary/90"
                >
                  Edit Profile
                </button>
              )}
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-6 mt-10 pt-8 border-t border-slate-100">
            <div>
              <label className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 mb-2">
                <Mail className="w-3.5 h-3.5" /> Email
              </label>
              <div className="text-slate-700 font-medium">{profileData.email || "Not set"}</div>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 mb-2">
                <Phone className="w-3.5 h-3.5" /> Mobile Number
              </label>
              {isEditing ? (
                <input
                  type="tel"
                  value={tempData.mobile}
                  onChange={(e) => setTempData({ ...tempData, mobile: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium focus:outline-none focus:border-primary"
                />
              ) : (
                <div className="text-slate-700 font-medium">{profileData.mobile || "Not specified"}</div>
              )}
            </div>
            <div>
              <label className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 mb-2">
                <Building className="w-3.5 h-3.5" /> Workspace / Organization
              </label>
              {isEditing ? (
                <input
                  type="text"
                  value={tempData.organization}
                  onChange={(e) => setTempData({ ...tempData, organization: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium focus:outline-none focus:border-primary"
                />
              ) : (
                <div className="text-slate-700 font-medium">{profileData.organization || "Not specified"}</div>
              )}
            </div>
            <div>
              <label className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 mb-2">
                <MapPin className="w-3.5 h-3.5" /> City / Hub
              </label>
              {isEditing ? (
                <input
                  type="text"
                  value={tempData.city}
                  onChange={(e) => setTempData({ ...tempData, city: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium focus:outline-none focus:border-primary"
                />
              ) : (
                <div className="text-slate-700 font-medium">{profileData.city || "Not specified"}</div>
              )}
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
