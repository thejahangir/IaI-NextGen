import { useEffect, useMemo, useState } from "react";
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

import { HelperGroup } from "../../components/AccountManagerAITools";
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

  const shown = isEditing ? tempData : profileData;
  const CHECKS: [keyof typeof profileData, string][] = [
    ["fullName", "Name"],
    ["phone", "Phone number"],
    ["logoUrl", "Agency logo"],
  ];
  const missing = CHECKS.filter(([k]) => !String(shown[k] || "").trim()).map(([, label]) => label);
  const percent = Math.round(((CHECKS.length - missing.length) / CHECKS.length) * 100);
  const hasChanges = useMemo(() => isEditing && JSON.stringify(tempData) !== JSON.stringify(profileData), [isEditing, tempData, profileData]);
  const cancelEdit = () => {
    setTempData(profileData);
    setIsEditing(false);
  };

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
        const { error } = await supabase
          .from("accounts")
          .update({ full_name: tempData.fullName.trim() })
          .eq("id", user.id);
        if (error) {
          setBanner({ type: "error", text: "Could not save your name. Please try again." });
          return;
        }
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
        if (error) {
          setBanner({ type: "error", text: "Could not save your details. Please try again." });
          return;
        }
      } else {
        throw new Error("Your login is not linked to an agency yet. Ask your agency to add your email address on its My Recruiters page.");
      }

      if (vendorId && tempData.logoUrl && tempData.logoUrl !== profileData.logoUrl) {
        const { error } = await supabase
          .from("vendors")
          .update({ logo_url: tempData.logoUrl })
          .eq("id", vendorId);
        if (error) {
          setBanner({ type: "error", text: "Could not save the agency logo. Please try again." });
          return;
        }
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
      setBanner({ type: "success", text: "Profile saved." });
    } catch (err: any) {
      setBanner({ type: "error", text: err?.message || "Could not save your profile. Please try again." });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="w-full space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">My Profile</h1>
          <p className="text-slate-900 mt-1 text-sm">
            Your contact details, the job given to you and your agency.
          </p>
        </div>

        {!isEditing ? (
          <button
            type="button"
            onClick={() => setIsEditing(true)}
            className="min-h-9 py-1.5 px-4 text-sm bg-primary text-white font-bold rounded-xl shadow-sm hover:bg-primary/90 transition-colors"
          >
            Edit Profile
          </button>
        ) : null}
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

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-bold text-slate-900">Profile {percent}% complete</span>
          <span className="px-2 py-0.5 rounded-md text-[11px] font-bold border bg-blue-50 text-brand-strong border-blue-200">
            {profileData.assignedJobCode ? `Your Job: ${profileData.assignedJobCode}` : "No job given to you yet"}
          </span>
        </div>
        <div
          className="mt-2 h-2 rounded-full bg-slate-100 overflow-hidden"
          role="progressbar"
          aria-label="Profile complete"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className={`h-full rounded-full ${percent === 100 ? "bg-emerald-500" : "bg-primary"}`} style={{ width: `${percent}%` }} />
        </div>
        <p className="text-xs text-slate-900 mt-2">{missing.length ? `Still to add: ${missing.join(", ")}.` : "Everything is filled in."}</p>
      </div>

      <HelperGroup>
        <AdminBriefingCard
          title="Profile check"
          subtitle="A short summary of the jobs given to you, your agency and how complete your profile is"
          scope="vendor_recruiter_profile"
          summaryData={{
            agency: profileData.agencyName,
            assignedRequisition: profileData.assignedJobCode
              ? `${profileData.assignedJobCode} - ${profileData.assignedJobTitle}`
              : "Unassigned (Shared Pool)",
            city: profileData.city || "Unspecified",
            hasPhone: Boolean(profileData.phone),
          }}
        />
      </HelperGroup>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
      >
        <div className="p-6 sm:p-8 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center gap-6 bg-slate-50/50">
          <div className="relative shrink-0">
            <div className="w-20 h-20 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center overflow-hidden">
              {(isEditing ? tempData.logoUrl : profileData.logoUrl) ? (
                <img
                  src={isEditing ? tempData.logoUrl : profileData.logoUrl}
                  alt="Agency logo"
                  className="w-full h-full object-contain p-1.5"
                />
              ) : (
                <Building2 className="w-9 h-9 text-primary" />
              )}
            </div>
            {isEditing && (
              <label className="absolute -bottom-2 -right-2 w-8 h-8 rounded-full bg-primary text-white flex items-center justify-center cursor-pointer shadow-md hover:bg-primary/90 focus-within:ring-2 focus-within:ring-primary/40">
                <Camera className="w-4 h-4" aria-hidden="true" />
                <input type="file" accept="image/*" className="sr-only" aria-label="Upload agency logo" onChange={handleLogoUpload} />
              </label>
            )}
          </div>

          <div className="flex-1 min-w-0">
            <h2 className="text-xl font-bold text-slate-900 truncate">{profileData.fullName}</h2>
            <p className="text-sm font-semibold text-primary mt-0.5">{profileData.agencyName}</p>
            <div className="flex flex-wrap items-center gap-3 mt-2 text-xs font-medium text-slate-900">
              <span className="inline-flex items-center gap-1">
                <Mail className="w-3.5 h-3.5" />
                {profileData.email}
              </span>
              {profileData.assignedJobCode && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-bold">
                  <Briefcase className="w-3 h-3" />
                  Your Job: {profileData.assignedJobCode} - {profileData.assignedJobTitle}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="p-6 sm:p-8 grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div>
            <label className="block text-sm font-bold text-slate-900 mb-1.5">
              Full Name
            </label>
            {isEditing ? (
              <input
                type="text"
                aria-label="Full name"
                value={tempData.fullName}
                onChange={(e) => setTempData({ ...tempData, fullName: e.target.value })}
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium"
              />
            ) : (
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <User className="w-4 h-4 text-slate-900" />
                {profileData.fullName || "—"}
              </div>
            )}
          </div>

          <div>
            <label className="block text-sm font-bold text-slate-900 mb-1.5">
              Email
            </label>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Mail className="w-4 h-4 text-slate-900" />
              {profileData.email || "—"}
            </div>
          </div>

          <div>
            <label className="block text-sm font-bold text-slate-900 mb-1.5">
              Phone Number
            </label>
            {isEditing ? (
              <input
                type="tel"
                aria-label="Phone number"
                value={tempData.phone}
                onChange={(e) => setTempData({ ...tempData, phone: e.target.value })}
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium"
              />
            ) : (
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Phone className="w-4 h-4 text-slate-900" />
                {profileData.phone || "—"}
              </div>
            )}
          </div>

          <div>
            <label className="block text-sm font-bold text-slate-900 mb-1.5">
              Agency
            </label>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Building2 className="w-4 h-4 text-slate-900" />
              {profileData.agencyName || "—"}
            </div>
          </div>

          <div>
            <label className="block text-sm font-bold text-slate-900 mb-1.5">
              Agency City
            </label>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <MapPin className="w-4 h-4 text-slate-900" />
              {profileData.city || "—"}
            </div>
          </div>

          <div>
            <label className="block text-sm font-bold text-slate-900 mb-1.5">
              Agency Website
            </label>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Globe className="w-4 h-4 text-slate-900" />
              {profileData.website || "—"}
            </div>
          </div>
        </div>
      </motion.div>

      {isEditing && (
        <div className="sticky bottom-4 z-20 bg-white border border-slate-200 shadow-lg rounded-2xl px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-900">{hasChanges ? "You have changes that are not saved." : "No changes yet."}</p>
          <div className="flex gap-2">
            <button type="button" onClick={cancelEdit} className="min-h-9 py-1.5 px-4 text-sm bg-white border border-slate-200 text-slate-900 font-bold rounded-xl hover:bg-slate-50">
              Cancel
            </button>
            <button
              type="button"
              disabled={isSaving || !hasChanges}
              onClick={handleSave}
              className="min-h-9 py-1.5 px-4 text-sm bg-primary text-white font-bold rounded-xl hover:bg-primary/90 flex items-center gap-1.5 disabled:opacity-60"
            >
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Check className="w-4 h-4" aria-hidden="true" />}
              Save Changes
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
