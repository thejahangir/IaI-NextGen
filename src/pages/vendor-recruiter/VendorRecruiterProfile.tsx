import { useEffect, useState } from "react";
import {
  Building2,
  Mail,
  Phone,
  Globe,
  MapPin,
  User,
  Camera,
  Check,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Briefcase,
} from "lucide-react";
import { motion } from "motion/react";
import { useAuth } from "../../lib/auth";
import { supabase } from "../../../lib/supabase";
import { resolveVendorRecruiterContext } from "../../lib/portalData";
import { AdminBriefingCard } from "../../components/SuperAdminAIComponents";

export default function VendorRecruiterProfile() {
  const { user } = useAuth();
  const [vendorUserId, setVendorUserId] = useState<string | null>(null);
  const [vendorId, setVendorId] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [profileData, setProfileData] = useState({
    fullName: user?.name || "",
    email: user?.email || "",
    phone: "",
    agencyName: "",
    city: "",
    website: "",
    assignedJobCode: "",
    assignedJobTitle: "",
    logoUrl: "",
  });
  const [tempData, setTempData] = useState({ ...profileData });

  useEffect(() => {
    resolveVendorRecruiterContext(user?.id, user?.email).then((ctx) => {
      setVendorUserId(ctx.vendorUserId);
      setVendorId(ctx.vendorId);
      const loaded = {
        fullName: ctx.recruiterName || user?.name || "Vendor Recruiter",
        email: ctx.email || user?.email || "",
        phone: ctx.phone || "",
        agencyName: ctx.vendorName || "Staffing Partner Agency",
        city: ctx.city || "",
        website: ctx.website || "",
        assignedJobCode: ctx.assignedJobCode || "",
        assignedJobTitle: ctx.assignedJobTitle || "",
        logoUrl: ctx.logoUrl || localStorage.getItem("iai_vendor_recruiter_brand_logo") || "",
      };
      setProfileData(loaded);
      setTempData(loaded);
    });
  }, [user?.id, user?.name, user?.email]);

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

  const handleSave = async () => {
    if (!supabase) return;
    setIsSaving(true);
    setBanner(null);
    try {
      if (user?.id && tempData.fullName.trim()) {
        await supabase
          .from("accounts")
          .update({ full_name: tempData.fullName.trim() })
          .eq("id", user.id);
      }

      if (vendorUserId) {
        const { error } = await supabase
          .from("vendor_users")
          .update({
            account_id: user?.id ?? null,
            full_name: tempData.fullName.trim(),
            phone: tempData.phone.trim(),
          })
          .eq("id", vendorUserId);
        if (error) throw error;
      } else {
        const { data: inserted, error } = await supabase
          .from("vendor_users")
          .insert({
            vendor_id: vendorId,
            account_id: user?.id ?? null,
            full_name: tempData.fullName.trim() || "Vendor Recruiter",
            email: tempData.email.trim(),
            phone: tempData.phone.trim(),
          })
          .select("id")
          .single();
        if (error) throw error;
        if (inserted?.id) setVendorUserId(inserted.id);
      }

      if (vendorId && tempData.logoUrl && tempData.logoUrl !== profileData.logoUrl) {
        await supabase
          .from("vendors")
          .update({ logo_url: tempData.logoUrl })
          .eq("id", vendorId);
      }

      if (tempData.logoUrl) {
        try {
          localStorage.setItem("iai_vendor_recruiter_brand_logo", tempData.logoUrl);
        } catch {
          // ignore
        }
      }

      setProfileData(tempData);
      setIsEditing(false);
      setBanner({ type: "success", text: "Vendor Recruiter profile saved to Supabase." });
    } catch (err: any) {
      setBanner({ type: "error", text: err?.message || "Failed to save recruiter profile." });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold font-heading text-slate-800 tracking-tight">
            My Recruiter Profile
          </h2>
          <p className="text-slate-500 mt-1 text-sm">
            Manage your recruiter contact details, assigned requisition, and agency identity
          </p>
        </div>

        {!isEditing ? (
          <button
            type="button"
            onClick={() => setIsEditing(true)}
            className="px-5 py-2.5 bg-primary text-white text-sm font-bold rounded-xl shadow-sm hover:bg-primary/90 transition-colors"
          >
            Edit Profile
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setTempData(profileData);
                setIsEditing(false);
              }}
              className="px-4 py-2.5 bg-white border border-slate-200 text-slate-600 text-sm font-bold rounded-xl hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={handleSave}
              className="px-5 py-2.5 bg-emerald-600 text-white text-sm font-bold rounded-xl hover:bg-emerald-700 flex items-center gap-1.5 disabled:opacity-60"
            >
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              Save Changes
            </button>
          </div>
        )}
      </div>

      {banner && (
        <div
          className={`flex items-center gap-2 px-4 py-3 rounded-2xl border text-sm font-medium ${
            banner.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-700"
              : "bg-rose-50 border-rose-200 text-rose-700"
          }`}
        >
          {banner.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      <AdminBriefingCard
        title="AI Vendor Recruiter Readiness & Focus Brief"
        subtitle="Gemini summary of your assigned requisition focus, agency alignment, and profile completeness"
        scope="vendor_recruiter_profile"
        summaryData={{
          recruiterName: profileData.fullName,
          agency: profileData.agencyName,
          assignedRequisition: profileData.assignedJobCode
            ? `${profileData.assignedJobCode} - ${profileData.assignedJobTitle}`
            : "Unassigned (Shared Pool)",
          city: profileData.city || "Unspecified",
          hasPhone: Boolean(profileData.phone),
        }}
      />

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden"
      >
        <div className="p-6 sm:p-8 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center gap-6 bg-slate-50/50">
          <div className="relative shrink-0">
            <div className="w-20 h-20 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center overflow-hidden">
              {(isEditing ? tempData.logoUrl : profileData.logoUrl) ? (
                <img
                  src={isEditing ? tempData.logoUrl : profileData.logoUrl}
                  alt="Agency Logo"
                  className="w-full h-full object-contain p-1.5"
                />
              ) : (
                <Building2 className="w-9 h-9 text-primary" />
              )}
            </div>
            {isEditing && (
              <label className="absolute -bottom-2 -right-2 w-8 h-8 rounded-full bg-primary text-white flex items-center justify-center cursor-pointer shadow-md hover:bg-primary/90">
                <Camera className="w-4 h-4" />
                <input type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
              </label>
            )}
          </div>

          <div className="flex-1 min-w-0">
            <h3 className="text-xl font-bold text-slate-800 truncate">{profileData.fullName}</h3>
            <p className="text-sm font-semibold text-primary mt-0.5">{profileData.agencyName}</p>
            <div className="flex flex-wrap items-center gap-3 mt-2 text-xs font-medium text-slate-500">
              <span className="inline-flex items-center gap-1">
                <Mail className="w-3.5 h-3.5" />
                {profileData.email}
              </span>
              {profileData.assignedJobCode && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold">
                  <Briefcase className="w-3 h-3" />
                  Assigned: {profileData.assignedJobCode} · {profileData.assignedJobTitle}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="p-6 sm:p-8 grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div>
            <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">
              Full Name
            </label>
            {isEditing ? (
              <input
                type="text"
                value={tempData.fullName}
                onChange={(e) => setTempData({ ...tempData, fullName: e.target.value })}
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium"
              />
            ) : (
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                <User className="w-4 h-4 text-slate-400" />
                {profileData.fullName || "—"}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">
              Email Address
            </label>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
              <Mail className="w-4 h-4 text-slate-400" />
              {profileData.email || "—"}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">
              Mobile Phone
            </label>
            {isEditing ? (
              <input
                type="tel"
                value={tempData.phone}
                onChange={(e) => setTempData({ ...tempData, phone: e.target.value })}
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium"
              />
            ) : (
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                <Phone className="w-4 h-4 text-slate-400" />
                {profileData.phone || "—"}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">
              Parent Vendor Agency
            </label>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
              <Building2 className="w-4 h-4 text-slate-400" />
              {profileData.agencyName || "—"}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">
              Agency City
            </label>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
              <MapPin className="w-4 h-4 text-slate-400" />
              {profileData.city || "—"}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">
              Agency Website
            </label>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
              <Globe className="w-4 h-4 text-slate-400" />
              {profileData.website || "—"}
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
