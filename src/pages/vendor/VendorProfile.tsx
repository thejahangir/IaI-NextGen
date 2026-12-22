import { useEffect, useState } from "react";
import { Building2, Mail, Phone, Globe, MapPin, User, Camera, Check, AlertCircle, CheckCircle2, Loader2, CalendarDays } from "lucide-react";
import { motion } from "motion/react";
import { useAuth } from "../../lib/auth";
import { supabase } from "../../../lib/supabase";
import { resolveVendorContext } from "../../lib/portalData";
import { AdminBriefingCard } from "../../components/SuperAdminAIComponents";
import { RenewalNoteCard } from "../../components/AgencyAITools";

export default function VendorProfile() {
  const { user } = useAuth();
  const [vendorId, setVendorId] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [profileData, setProfileData] = useState({
    agencyName: "",
    contactPersonName: user?.name || "",
    email: user?.email || "",
    phone: "",
    website: "",
    city: "",
    address: "",
    contractStart: "",
    contractEnd: "",
    logoUrl: "",
  });
  const [tempData, setTempData] = useState({ ...profileData });

  useEffect(() => {
    resolveVendorContext(user?.id, user?.email).then((ctx) => {
      setVendorId(ctx.vendorId);
      const loaded = {
        agencyName: ctx.vendorName || "Staffing Partner Agency",
        contactPersonName: ctx.contactPersonName || user?.name || "",
        email: ctx.email || user?.email || "",
        phone: ctx.phone,
        website: ctx.website,
        city: ctx.city,
        address: ctx.address,
        contractStart: ctx.contractStart,
        contractEnd: ctx.contractEnd,
        logoUrl: ctx.logoUrl || localStorage.getItem("iai_vendor_brand_logo") || "",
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
    setIsSaving(true);
    setBanner(null);
    try {
      if (user?.id && tempData.contactPersonName.trim()) {
        const { error } = await supabase
          .from("accounts")
          .update({ full_name: tempData.contactPersonName.trim() })
          .eq("id", user.id);
        if (error) return;
      }

      if (vendorId) {
        const { error } = await supabase
          .from("vendors")
          .update({
            account_id: user?.id ?? null,
            name: tempData.agencyName.trim(),
            contact_person_name: tempData.contactPersonName.trim(),
            phone: tempData.phone.trim(),
            website: tempData.website.trim(),
            city: tempData.city.trim(),
            address: tempData.address.trim(),
            logo_url: tempData.logoUrl,
          })
          .eq("id", vendorId);
        if (error) return;
      } else {
        const { data: inserted, error } = await supabase
          .from("vendors")
          .insert({
            account_id: user?.id ?? null,
            name: tempData.agencyName.trim() || "Staffing Partner",
            email: tempData.email.trim(),
            contact_person_name: tempData.contactPersonName.trim(),
            phone: tempData.phone.trim(),
            website: tempData.website.trim(),
            city: tempData.city.trim(),
            address: tempData.address.trim(),
            logo_url: tempData.logoUrl,
          })
          .select("id")
          .single();
        if (error) return;
        if (inserted?.id) setVendorId(inserted.id);
      }

      if (tempData.logoUrl) {
        try {
          localStorage.setItem("iai_vendor_brand_logo", tempData.logoUrl);
        } catch {
          // ignore
        }
      }
      setProfileData(tempData);
      setIsEditing(false);
      setBanner({ type: "success", text: "Agency profile saved." });
    } catch (err: any) {
      setBanner({ type: "error", text: err?.message || "Failed to update vendor profile." });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="w-full space-y-8">
      <div>
        <h1 className="text-2xl font-bold font-heading text-foreground">Agency Profile</h1>
        <p className="text-slate-900 mt-1">Manage your vendor organization details, branding, and point of contact</p>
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
        title="Agency profile check"
        subtitle="Check of how complete your agency profile is, contract dates and recruiters set up"
        scope="vendor_profile"
        summaryData={{
          agencyName: profileData.agencyName,
          hasLogo: Boolean(profileData.logoUrl),
          hasWebsite: Boolean(profileData.website),
          hasContactPerson: Boolean(profileData.contactPersonName && profileData.phone),
          contractStart: profileData.contractStart || "Not set",
          contractEnd: profileData.contractEnd || "Not set",
        }}
      />

      <RenewalNoteCard />

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
      >
        <div className="h-28 bg-gradient-to-r from-primary/20 to-emerald-500/20" />
        <div className="px-8 pb-8 relative">
          <div className="absolute -top-12 left-8 w-24 h-24 rounded-full bg-white p-1.5 shadow-md group">
            <div className="relative w-full h-full rounded-full bg-slate-50 border border-slate-200 flex items-center justify-center overflow-hidden">
              {(isEditing ? tempData.logoUrl : profileData.logoUrl) ? (
                <img
                  src={isEditing ? tempData.logoUrl : profileData.logoUrl}
                  alt="Vendor Logo"
                  className="w-full h-full object-cover"
                />
              ) : (
                <Building2 className="w-9 h-9 text-slate-300" />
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
                  value={tempData.agencyName}
                  onChange={(e) => setTempData({ ...tempData, agencyName: e.target.value })}
                  placeholder="Agency Name"
                  className="text-2xl font-bold text-slate-800 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 focus:outline-none focus:border-primary"
                />
              ) : (
                <h3 className="text-2xl font-bold text-slate-800">{profileData.agencyName || "Staffing Partner"}</h3>
              )}
              {(profileData.contractStart || profileData.contractEnd) && (
                <p className="text-xs font-semibold text-slate-900 mt-1 flex items-center gap-1.5">
                  <CalendarDays className="w-3.5 h-3.5 text-primary" />
                  Contract: {profileData.contractStart || "—"} to {profileData.contractEnd || "—"}
                </p>
              )}
            </div>

            <div className="flex gap-3">
              {isEditing ? (
                <>
                  <button
                    onClick={() => {
                      setTempData(profileData);
                      setIsEditing(false);
                    }}
                    className="min-h-9 py-1.5 px-4 text-sm bg-white border border-slate-200 text-slate-900 font-bold rounded-xl hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    disabled={isSaving}
                    onClick={handleSave}
                    className="min-h-9 py-1.5 px-4 text-sm flex items-center gap-2 bg-primary text-white font-bold rounded-xl hover:bg-primary/90 disabled:opacity-60"
                  >
                    {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                    Save Changes
                  </button>
                </>
              ) : (
                <button
                  onClick={() => setIsEditing(true)}
                  className="min-h-9 py-1.5 px-4 text-sm bg-primary text-white font-bold rounded-xl hover:bg-primary/90"
                >
                  Edit Profile
                </button>
              )}
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-6 mt-10 pt-8 border-t border-slate-100">
            <div>
              <label className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5 mb-2">
                <User className="w-3.5 h-3.5" /> Primary Contact
              </label>
              {isEditing ? (
                <input
                  type="text"
                  value={tempData.contactPersonName}
                  onChange={(e) => setTempData({ ...tempData, contactPersonName: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium focus:outline-none focus:border-primary"
                />
              ) : (
                <div className="text-slate-700 font-medium">{profileData.contactPersonName || "Not specified"}</div>
              )}
            </div>

            <div>
              <label className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5 mb-2">
                <Mail className="w-3.5 h-3.5" /> Email
              </label>
              <div className="text-slate-700 font-medium">{profileData.email || "Not set"}</div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5 mb-2">
                <Phone className="w-3.5 h-3.5" /> Phone Number
              </label>
              {isEditing ? (
                <input
                  type="tel"
                  value={tempData.phone}
                  onChange={(e) => setTempData({ ...tempData, phone: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium focus:outline-none focus:border-primary"
                />
              ) : (
                <div className="text-slate-700 font-medium">{profileData.phone || "Not specified"}</div>
              )}
            </div>

            <div>
              <label className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5 mb-2">
                <Globe className="w-3.5 h-3.5" /> Website
              </label>
              {isEditing ? (
                <input
                  type="url"
                  value={tempData.website}
                  onChange={(e) => setTempData({ ...tempData, website: e.target.value })}
                  placeholder="https://..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium focus:outline-none focus:border-primary"
                />
              ) : (
                <div className="text-slate-700 font-medium">
                  {profileData.website ? (
                    <a href={profileData.website} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                      {profileData.website}
                    </a>
                  ) : (
                    "Not specified"
                  )}
                </div>
              )}
            </div>

            <div>
              <label className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5 mb-2">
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

            <div>
              <label className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5 mb-2">
                <MapPin className="w-3.5 h-3.5" /> Office Address
              </label>
              {isEditing ? (
                <input
                  type="text"
                  value={tempData.address}
                  onChange={(e) => setTempData({ ...tempData, address: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-sm font-medium focus:outline-none focus:border-primary"
                />
              ) : (
                <div className="text-slate-700 font-medium">{profileData.address || "Not specified"}</div>
              )}
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
