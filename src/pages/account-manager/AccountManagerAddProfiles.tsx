import { useEffect, useState, useMemo } from "react";
import { motion, AnimatePresence } from "motion/react";
import { SearchableSelect } from "../../components/SearchableSelect";
import { 
  Search, 
  Eye, 
  History, 
  Download, 
  RefreshCw, 
  FileSpreadsheet,
  LayoutList,
  UserPlus,
  Building,
  User,
  Calendar,
  X,
  AlertCircle,
  Phone,
  Mail,
  MessageSquare,
  Star,
  Video,
  Upload,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  Sparkles,
  Loader2,
  CheckCircle2,
  Inbox,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase, toLocalDateString } from "@/lib/supabase";
import {
  fetchCandidateProfilesPool,
  fetchLookupOptions,
  fetchAuditHistory,
  recordProfileView,
  appendAuditHistory,
} from "../../lib/portalData";
import { AdminBriefingCard, AdminTriagePanel } from "../../components/SuperAdminAIComponents";

import { ResumeFill } from "../../components/VendorAIComponents";

import { HelperGroup } from "../../components/AccountManagerAITools";
type LookupData = Awaited<ReturnType<typeof fetchLookupOptions>>;

export default function AccountManagerAddProfiles() {
  const [candidates, setCandidates] = useState<any[]>([]);
  const [rawInterviews, setRawInterviews] = useState<any[]>([]);
  const [lookups, setLookups] = useState<LookupData>({
    companies: [],
    skills: [],
    cities: [],
    iaiUsers: [],
    vendors: [],
    jobs: [],
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Filter states
  const [filterCompany, setFilterCompany] = useState("");
  const [filterRecruiter, setFilterRecruiter] = useState("");
  const [filterJobCode, setFilterJobCode] = useState("");

  // Modal states
  const [activeModal, setActiveModal] = useState<"view" | "history" | null>(null);
  const [selectedCandidate, setSelectedCandidate] = useState<any>(null);
  const [modalHistory, setModalHistory] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Quick check state
  const [triageOpen, setTriageOpen] = useState(false);
  const [triageCandidate, setTriageCandidate] = useState<any>(null);

  // New modal states
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isSummaryModalOpen, setIsSummaryModalOpen] = useState(false);
  const [viewMode, setViewMode] = useState<"grid" | "card">("grid");

  // Summary modal state
  const [summaryStartDate, setSummaryStartDate] = useState(() =>
    toLocalDateString(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000))
  );
  const [summaryEndDate, setSummaryEndDate] = useState(() => toLocalDateString(new Date()));
  const [summaryPage, setSummaryPage] = useState(1);

  // Add Candidate Form State
  const [addName, setAddName] = useState("");
  const [addEmail, setAddEmail] = useState("");
  const [addMobile, setAddMobile] = useState("");
  const [addCompanyId, setAddCompanyId] = useState("");
  const [addSkillId, setAddSkillId] = useState("");
  const [addCityId, setAddCityId] = useState("");
  const [addExp, setAddExp] = useState("3");
  const [addJobCode, setAddJobCode] = useState("");
  const [addFormVendor, setAddFormVendor] = useState("");
  const [addNotes, setAddNotes] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [pool, lookupData, intRes] = await Promise.all([
        fetchCandidateProfilesPool(),
        fetchLookupOptions(),
        supabase
          .from("interviews")
          .select("id, candidate_id, company_id, status, rating, scheduled_at"),
      ]);
      setLookups(lookupData);
      setRawInterviews(intRes.data || []);
      setCandidates(
        pool.map((c) => ({
          id: c.shortId,
          dbId: c.id,
          companyId: c.companyId,
          jobCode: c.jobCode,
          company: c.companyName,
          recruiter: c.recruiter,
          name: c.name,
          email: c.email,
          mobile: c.mobile,
          primarySkill: c.primarySkill,
          experience: c.experience,
          createdDate: c.createdDate,
          vendor: c.vendorSource || "Direct Source",
          meetingUrl: c.meetingUrl || "",
          interviewDate: c.interviewDate,
          rating: c.numericRating > 0 ? c.numericRating.toFixed(1) : "—",
          numericRating: c.numericRating,
          status:
            c.status === "In Progress"
              ? "Shortlisted"
              : c.status === "Selected"
              ? "Hired"
              : c.status === "Rejected"
              ? "Rejected"
              : "Pending",
          rawStatus: c.status,
          feedback: c.feedback || "",
        }))
      );
    } catch (err: any) {
      setBannerMessage({ type: "error", text: err?.message || "Failed to load candidate profiles." });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const companyOptions = useMemo(() => Array.from(new Set(candidates.map((c) => c.company))).sort().map((v) => ({ value: v, label: v })), [candidates]);
  const recruiterOptions = useMemo(() => Array.from(new Set(candidates.map((c) => c.recruiter))).sort().map((v) => ({ value: v, label: v })), [candidates]);
  const jobCodeOptions = useMemo(() => Array.from(new Set(candidates.map((c) => c.jobCode))).sort().map((v) => ({ value: v, label: v })), [candidates]);

  const filteredCandidates = useMemo(() => {
    return candidates.filter(cand => {
      const matchCompany = filterCompany ? cand.company === filterCompany : true;
      const matchRecruiter = filterRecruiter ? cand.recruiter === filterRecruiter : true;
      const matchJobCode = filterJobCode ? cand.jobCode === filterJobCode : true;
      return matchCompany && matchRecruiter && matchJobCode;
    });
  }, [candidates, filterCompany, filterRecruiter, filterJobCode]);

  const summaryRows = useMemo(() => {
    const map = new Map<
      string,
      {
        companyName: string;
        profilesReceived: number;
        interviewsCompleted: number;
        interviewsScheduled: number;
        rated3Plus: number;
        rated25To29: number;
        noResponse: number;
      }
    >();

    const inRange = (dateStr: string) => {
      if (!dateStr || dateStr === "—") return true;
      const d = dateStr.slice(0, 10);
      if (summaryStartDate && d < summaryStartDate) return false;
      if (summaryEndDate && d > summaryEndDate) return false;
      return true;
    };

    const ensure = (name: string) => {
      if (!map.has(name)) {
        map.set(name, {
          companyName: name,
          profilesReceived: 0,
          interviewsCompleted: 0,
          interviewsScheduled: 0,
          rated3Plus: 0,
          rated25To29: 0,
          noResponse: 0,
        });
      }
      return map.get(name)!;
    };

    candidates.forEach((c) => {
      if (!inRange(c.createdDate)) return;
      const row = ensure(c.company || "Unassigned");
      row.profilesReceived += 1;
    });

    const companyNameById = new Map<string, string>(lookups.companies.map((co) => [co.id, co.name]));
    rawInterviews.forEach((iv) => {
      if (!inRange(iv.scheduled_at)) return;
      const coName = (iv.company_id && companyNameById.get(String(iv.company_id))) || "Unassigned";
      const row = ensure(coName);
      if (iv.status === "completed") row.interviewsCompleted += 1;
      if (iv.status === "scheduled") row.interviewsScheduled += 1;
      if (iv.status === "no_show") row.noResponse += 1;
      const r = Number(iv.rating || 0);
      if (r >= 3) row.rated3Plus += 1;
      else if (r >= 2.5 && r < 3) row.rated25To29 += 1;
    });

    return Array.from(map.values()).sort((a, b) => b.profilesReceived - a.profilesReceived);
  }, [candidates, rawInterviews, lookups.companies, summaryStartDate, summaryEndDate]);

  const summaryItemsPerPage = 5;
  const summaryTotalPages = Math.max(1, Math.ceil(summaryRows.length / summaryItemsPerPage));
  const paginatedSummaryRows = summaryRows.slice(
    (summaryPage - 1) * summaryItemsPerPage,
    summaryPage * summaryItemsPerPage
  );

  const openModal = async (type: "view" | "history", candidate: any) => {
    setSelectedCandidate(candidate);
    setActiveModal(type);
    if (type === "view") recordProfileView({ candidate: candidate.dbId });
    if (type === "history") {
      setHistoryLoading(true);
      try {
        const rows = await fetchAuditHistory("candidate", candidate.dbId);
        if (rows.length > 0) {
          setModalHistory(
            rows.map((r) => ({
              id: r.id,
              date: toLocalDateString(new Date(r.created_at)),
              status: r.status_label,
              comments: r.notes || "Status updated.",
            }))
          );
        } else {
          setModalHistory([
            {
              id: "initial",
              date: candidate.createdDate,
              status: candidate.rawStatus || candidate.status,
              comments: candidate.feedback || "Candidate added.",
            },
          ]);
        }
      } finally {
        setHistoryLoading(false);
      }
    }
  };

  const closeModal = () => {
    setActiveModal(null);
    setSelectedCandidate(null);
  };

  const handleExportCsv = () => {
    const headers = [
      "Candidate ID",
      "Name",
      "Email",
      "Mobile",
      "Company",
      "Job Code",
      "Recruiter",
      "Vendor",
      "Interview Date",
      "Rating",
      "Status",
    ];
    const escapeCsv = (val: unknown) => `"${String(val ?? "").replace(/"/g, '""')}"`;
    const rows = filteredCandidates.map((c) =>
      [
        c.id,
        c.name,
        c.email,
        c.mobile,
        c.company,
        c.jobCode,
        c.recruiter,
        c.vendor,
        c.interviewDate,
        c.rating,
        c.status,
      ]
        .map(escapeCsv)
        .join(",")
    );
    const csv = [headers.map(escapeCsv).join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `account-manager-profiles-${toLocalDateString(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setBannerMessage({ type: "success", text: `Exported ${filteredCandidates.length} candidate profiles to CSV.` });
  };

  const handleDownloadResume = (e: React.MouseEvent, cand: any) => {
    e.stopPropagation();
    const summaryText = [
      `CANDIDATE DOSSIER — ${cand.name} (${cand.id})`,
      `==================================================`,
      `Email: ${cand.email}`,
      `Mobile: ${cand.mobile}`,
      `Primary Skill: ${cand.primarySkill || "—"}`,
      `Experience: ${cand.experience || "—"}`,
      `Company: ${cand.company} (${cand.jobCode})`,
      `Vendor Source: ${cand.vendor}`,
      `Recruiter: ${cand.recruiter}`,
      `Status: ${cand.status}`,
      `Rating: ${cand.rating}`,
      `Interview Date: ${cand.interviewDate}`,
      `Feedback: ${cand.feedback || "No feedback recorded yet."}`,
    ].join("\n");
    const blob = new Blob([summaryText], { type: "text/plain;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${cand.name.replace(/\s+/g, "_")}_Profile_${cand.id}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveCandidate = async () => {
    if (!addName.trim() || !addEmail.trim()) {
      setBannerMessage({ type: "error", text: "Candidate name and email are required." });
      return;
    }
    setIsSaving(true);
    setBannerMessage(null);
    try {
      const { data: inserted, error } = await supabase
        .from("candidates")
        .insert({
          full_name: addName.trim(),
          email: addEmail.trim().toLowerCase(),
          phone: addMobile.trim() || null,
          company_id: addCompanyId || null,
          primary_skill_id: addSkillId || null,
          city_id: addCityId || null,
          experience_years: Number(addExp) || 0,
          registration_source: "admin_added",
          status: "active",
          job_code: addJobCode || null,
          vendor_source: addFormVendor || "Direct Source",
        })
        .select("id")
        .single();

      if (error) return;

      if (inserted?.id) {
        const noteParts = [
          addFormVendor ? `Vendor: ${addFormVendor}` : null,
          addJobCode ? `Job Code: ${addJobCode}` : null,
          selectedFile ? `Resume attached: ${selectedFile.name}` : null,
          addNotes.trim() || "Profile submitted via Account Manager Add Profiles.",
        ].filter(Boolean);

        await appendAuditHistory({
          entityType: "candidate",
          entityId: inserted.id,
          statusLabel: "Profile Added",
          notes: noteParts.join(" • "),
          actorName: "Account Manager",
        });
      }

      const addedName = addName.trim();
      setAddName("");
      setAddEmail("");
      setAddMobile("");
      setAddCompanyId("");
      setAddSkillId("");
      setAddCityId("");
      setAddExp("3");
      setAddJobCode("");
      setAddFormVendor("");
      setAddNotes("");
      setSelectedFile(null);
      setIsAddModalOpen(false);
      setBannerMessage({ type: "success", text: `Added ${addedName} to candidates.` });
      await loadData();
    } catch (err: any) {
      setBannerMessage({ type: "error", text: err?.message || "Failed to save candidate." });
    } finally {
      setIsSaving(false);
    }
  };

  const STATUS_COLORS: Record<string, string> = {
    "Pending": "bg-slate-100 text-slate-700 border-slate-200",
    "Shortlisted": "bg-blue-50 text-blue-700 border-blue-200",
    "Hired": "bg-emerald-50 text-emerald-700 border-emerald-200",
    "Rejected": "bg-rose-50 text-rose-700 border-rose-200",
  };

  /** Empty list: say why and offer the next step. */
  const emptyState = isLoading ? (
    <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-900 bg-white rounded-2xl border border-slate-200">
      <Loader2 className="w-4 h-4 animate-spin text-primary" /> Loading candidates...
    </div>
  ) : (
    <div className="py-10 px-6 text-center bg-white rounded-2xl border border-slate-200">
      <Inbox className="w-9 h-9 mx-auto text-slate-400" aria-hidden="true" />
      <p className="mt-3 font-bold text-slate-900">{candidates.length ? "No candidates match these filters" : "No candidates yet"}</p>
      <p className="text-sm text-slate-900 mt-1">
        {candidates.length ? "Try another company, recruiter or job code." : "Add your first candidate for a client job. You can fill the form from a resume."}
      </p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {candidates.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setFilterCompany("");
              setFilterRecruiter("");
              setFilterJobCode("");
            }}
            className="min-h-9 py-1.5 px-4 text-sm font-bold rounded-xl border border-slate-200 bg-white text-slate-900 hover:bg-slate-50 transition-colors"
          >
            Clear Filters
          </button>
        )}
        <button type="button" onClick={() => setIsAddModalOpen(true)} className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 font-bold rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 transition-colors">
          <UserPlus className="w-4 h-4" aria-hidden="true" /> Add Candidate
        </button>
      </div>
    </div>
  );

  return (
    <div className="w-full space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">Add Profiles</h1>
          <p className="text-slate-900 mt-1">Manage and track candidate profiles for company requirements</p>
        </div>
      </div>

      {bannerMessage && (
        <div
          className={cn(
            "px-4 py-3 rounded-2xl border text-sm font-semibold flex items-center justify-between gap-3",
            bannerMessage.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-700"
              : "bg-rose-50 border-rose-200 text-rose-700"
          )}
        >
          <span className="flex items-center gap-2">
            {bannerMessage.type === "success" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            {bannerMessage.text}
          </span>
          <button onClick={() => setBannerMessage(null)} className="p-1 hover:opacity-70">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Summary of new candidates and vendors */}
      <HelperGroup>
        <AdminBriefingCard
          title="Summary of new candidates and vendors"
          subtitle="A short summary of new candidates, what companies need and how vendors are doing"
          scope="account_manager_add_profiles"
          summaryData={{
            totalProfiles: candidates.length,
            filteredProfiles: filteredCandidates.length,
            companiesCount: companyOptions.length,
            vendorsCount: lookups.vendors.length,
            sampleCandidates: filteredCandidates.slice(0, 20).map((c) => ({
              name: c.name,
              company: c.company,
              skill: c.primarySkill,
              status: c.status,
              rating: c.rating,
            })),
          }}
        />
      </HelperGroup>

      {/* Filter Panel */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <h3 className="text-sm font-bold text-slate-700 flex items-center gap-2">
          <Search className="w-4 h-4" /> Filter Profiles
        </h3>
        <div className="flex flex-col md:flex-row gap-4 items-end justify-between flex-wrap">
          <div className="flex flex-wrap gap-4 items-end">
            <div className="w-full md:w-56 shrink-0">
              <label className="block text-xs font-bold text-slate-900 mb-1.5 uppercase tracking-wider">Company</label>
              <SearchableSelect
                value={filterCompany}
                onChange={setFilterCompany}
                placeholder="Select Company"
                options={[
                  { value: "", label: "All Companies" },
                  ...companyOptions
                ]}
                className="h-[42px]"
              />
            </div>
            <div className="w-full md:w-56 shrink-0">
              <label className="block text-xs font-bold text-slate-900 mb-1.5 uppercase tracking-wider">Recruiter</label>
              <SearchableSelect
                value={filterRecruiter}
                onChange={setFilterRecruiter}
                placeholder="Select Recruiter"
                options={[
                  { value: "", label: "All Recruiters" },
                  ...recruiterOptions
                ]}
                className="h-[42px]"
              />
            </div>
            <div className="w-full md:w-48 shrink-0">
              <label className="block text-xs font-bold text-slate-900 mb-1.5 uppercase tracking-wider">Job Code</label>
              <SearchableSelect
                value={filterJobCode}
                onChange={setFilterJobCode}
                placeholder="Select Job Code"
                options={[
                  { value: "", label: "All Job Codes" },
                  ...jobCodeOptions
                ]}
                className="h-[42px]"
              />
            </div>
          </div>
          <div className="flex gap-2 w-full md:w-auto shrink-0 mt-2 md:mt-0">
            <button 
              onClick={() => {
                setFilterCompany("");
                setFilterRecruiter("");
                setFilterJobCode("");
              }}
              className="min-h-9 py-1.5 px-4 text-sm bg-slate-100 text-slate-900 hover:bg-slate-200 hover:text-brand-strong rounded-xl flex justify-center items-center font-bold transition-colors border border-slate-200" 
            >
              Reset
            </button>
          </div>
        </div>
      </div>

      {/* Action Bar */}
      <div className="flex flex-col sm:flex-row gap-3 justify-between items-center bg-white p-3 rounded-2xl border border-slate-200 shadow-sm">
        <div className="flex items-center gap-2">
          <button 
            className="min-h-9 py-1.5 px-4 text-sm flex items-center gap-2 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-xl font-bold transition-colors border border-emerald-100"
            onClick={handleExportCsv}
          >
            <FileSpreadsheet className="w-4 h-4" /> Export CSV
          </button>
          <button 
            className="min-h-9 py-1.5 px-4 text-sm flex items-center gap-2 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-xl font-bold transition-colors border border-blue-100"
            onClick={() => setIsSummaryModalOpen(true)}
          >
            <LayoutList className="w-4 h-4" /> Summary
          </button>
        </div>
        
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="hidden sm:flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
            <button
              onClick={() => setViewMode("card")}
              className={cn(
                "p-1.5 rounded-lg transition-colors flex items-center justify-center",
                viewMode === "card" ? "bg-white text-slate-800 shadow-sm" : "text-slate-900 hover:text-brand-strong"
              )}
              title="Card View"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode("grid")}
              className={cn(
                "p-1.5 rounded-lg transition-colors flex items-center justify-center",
                viewMode === "grid" ? "bg-white text-slate-800 shadow-sm" : "text-slate-900 hover:text-brand-strong"
              )}
              title="List View"
            >
              <List className="w-4 h-4" />
            </button>
          </div>
          <button 
            onClick={() => {
              setFilterCompany("");
              setFilterRecruiter("");
              setFilterJobCode("");
              loadData();
            }}
            className="w-9 h-9 shrink-0 bg-slate-100 text-slate-900 hover:bg-slate-200 hover:text-brand-strong rounded-xl flex justify-center items-center transition-colors border border-slate-200" 
            title="Reload Data"
          >
            <RefreshCw className={cn("w-4 h-4", isLoading && "animate-spin")} />
          </button>
          <button 
            className="min-h-9 py-1.5 px-4 text-sm flex-1 sm:flex-none flex items-center justify-center gap-2 bg-primary text-white hover:bg-primary/90 rounded-xl font-bold transition-colors shadow-sm shadow-primary/20"
            onClick={() => setIsAddModalOpen(true)}
          >
            <UserPlus className="w-4 h-4" /> Add Candidate
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      {viewMode === "grid" ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-slate-50 text-slate-900 font-bold border-b border-slate-200">
              <tr>
                <th className="px-6 py-4">Candidate Name</th>
                <th className="px-6 py-4">Vendor</th>
                <th className="px-6 py-4">Interview Date</th>
                <th className="px-6 py-4">Rating</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCandidates.length > 0 ? filteredCandidates.map((cand) => (
                <tr key={cand.id} className="hover:bg-slate-50/50 transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex flex-col">
                      <span className="font-bold text-slate-800">{cand.name}</span>
                      <span className="text-[11px] font-medium text-slate-900 mt-0.5">{cand.jobCode} • {cand.company}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 font-medium text-slate-900">
                    <div className="flex items-center gap-2">
                      <Building className="w-4 h-4 text-slate-900" />
                      {cand.vendor}
                    </div>
                  </td>
                  <td className="px-6 py-4 font-medium text-slate-900">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-slate-900" />
                      {cand.interviewDate}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-1">
                      <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
                      <span className="font-bold text-slate-700">{cand.rating}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className={cn(
                      "px-2.5 py-1 text-xs font-bold rounded-lg border",
                      STATUS_COLORS[cand.status]
                    )}>
                      {cand.status}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center justify-center gap-2">
                      <button 
                        onClick={() => { setTriageCandidate(cand); setTriageOpen(true); }}
                        className="p-1.5 text-purple-600 bg-purple-50 hover:bg-purple-100 rounded-lg transition-colors"
                        title="Candidate check"
                      >
                        <Sparkles className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => openModal("view", cand)}
                        className="p-1.5 text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
                        title="View Full Profile"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => openModal("history", cand)}
                        className="p-1.5 text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                        title="View History"
                      >
                        <History className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={(e) => handleDownloadResume(e, cand)}
                        className="p-1.5 text-emerald-600 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors"
                        title="Download Profile Dossier"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              )) : (
                <tr>
                  <td colSpan={6} className="p-4">{emptyState}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filteredCandidates.length > 0 ? filteredCandidates.map((cand) => (
            <motion.div 
              key={cand.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow overflow-hidden flex flex-col"
            >
              <div className="p-5 flex-1">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h3 className="font-bold text-slate-800 text-lg">{cand.name}</h3>
                    <div className="flex items-center gap-1.5 text-sm font-medium text-slate-900 mt-1">
                      {cand.jobCode} • {cand.company}
                    </div>
                  </div>
                  <span className={cn(
                    "px-2.5 py-1 text-[10px] font-bold rounded-lg border uppercase tracking-wider",
                    STATUS_COLORS[cand.status]
                  )}>
                    {cand.status}
                  </span>
                </div>
                
                <div className="space-y-3 mb-4">
                  <div className="flex items-center gap-2 text-sm text-slate-900">
                    <Building className="w-4 h-4 text-slate-900 shrink-0" />
                    <span className="font-medium">Vendor: <span className="text-slate-800">{cand.vendor}</span></span>
                  </div>
                  <div className="flex items-center gap-2 text-sm text-slate-900">
                    <Calendar className="w-4 h-4 text-slate-900 shrink-0" />
                    <span className="font-medium">Interview: <span className="text-slate-800">{cand.interviewDate}</span></span>
                  </div>
                  <div className="flex items-center gap-2 text-sm text-slate-900">
                    <Star className="w-4 h-4 text-amber-400 fill-amber-400 shrink-0" />
                    <span className="font-medium">Rating: <span className="text-slate-800">{cand.rating}</span></span>
                  </div>
                </div>
              </div>
              
              <div className="bg-slate-50/80 px-5 py-3 border-t border-slate-100 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">{cand.id}</span>
                <div className="flex items-center gap-2">
                  <button 
                    onClick={() => { setTriageCandidate(cand); setTriageOpen(true); }}
                    className="p-1.5 text-purple-600 bg-white border border-purple-100 hover:bg-purple-50 rounded-lg transition-colors"
                    title="Candidate check"
                  >
                    <Sparkles className="w-4 h-4" />
                  </button>
                  <button 
                    onClick={() => openModal("view", cand)}
                    className="p-1.5 text-blue-600 bg-white border border-blue-100 hover:bg-blue-50 rounded-lg transition-colors"
                    title="View Details"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                  <button 
                    onClick={() => openModal("history", cand)}
                    className="p-1.5 text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
                    title="View History"
                  >
                    <History className="w-4 h-4" />
                  </button>
                  <button 
                    onClick={(e) => handleDownloadResume(e, cand)}
                    className="p-1.5 text-emerald-600 bg-white border border-emerald-100 hover:bg-emerald-50 rounded-lg transition-colors"
                    title="Download Profile Dossier"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </motion.div>
          )) : (
            <div className="col-span-full">{emptyState}</div>
          )}
        </div>
      )}

      {/* Modals */}
      <AnimatePresence>
        {activeModal && selectedCandidate && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeModal}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            />
            
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className={cn(
                "relative w-full bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]",
                activeModal === "history" ? "max-w-lg" : "max-w-2xl"
              )}
            >
              {/* Header */}
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div>
                  <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                    {activeModal === "view" && <User className="w-5 h-5 text-blue-500" />}
                    {activeModal === "history" && <History className="w-5 h-5 text-slate-900" />}
                    {activeModal === "view" ? "Candidate Profile" : "Profile History"}
                  </h2>
                  <p className="text-sm font-medium text-slate-900 mt-0.5">{selectedCandidate.name} ({selectedCandidate.id})</p>
                </div>
                <button 
                  onClick={closeModal}
                  className="p-2 text-slate-900 hover:text-brand-strong hover:bg-slate-100 rounded-xl transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* View Modal Content */}
              {activeModal === "view" && (
                <div className="p-6 overflow-y-auto space-y-8">
                  {/* Personal Info */}
                  <div>
                    <h3 className="text-sm font-bold text-slate-800 mb-4 pb-2 border-b border-slate-100">Personal Information</h3>
                    <div className="grid grid-cols-2 gap-6">
                      <div className="space-y-1">
                        <p className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5"><Mail className="w-3.5 h-3.5"/> Email ID</p>
                        <p className="font-semibold text-slate-800">{selectedCandidate.email}</p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5"><Phone className="w-3.5 h-3.5"/> Mobile No</p>
                        <p className="font-semibold text-slate-800">{selectedCandidate.mobile}</p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5"/> Created Date</p>
                        <p className="font-semibold text-slate-800">{selectedCandidate.createdDate}</p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5"><Building className="w-3.5 h-3.5"/> Vendor Source</p>
                        <p className="font-semibold text-slate-800">{selectedCandidate.vendor}</p>
                      </div>
                    </div>
                  </div>
                  
                  {/* Interview Info */}
                  <div>
                    <h3 className="text-sm font-bold text-slate-800 mb-4 pb-2 border-b border-slate-100">Application & Interview Status</h3>
                    <div className="grid grid-cols-2 gap-6">
                      <div className="space-y-1">
                        <p className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">Job Code / Company</p>
                        <p className="font-semibold text-slate-800">{selectedCandidate.jobCode} • {selectedCandidate.company}</p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">Recruiter</p>
                        <p className="font-semibold text-slate-800">{selectedCandidate.recruiter}</p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5"/> Interview Date</p>
                        <p className="font-semibold text-slate-800">{selectedCandidate.interviewDate}</p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5"><Video className="w-3.5 h-3.5"/> Meeting URL</p>
                        {selectedCandidate.meetingUrl ? (
                          <a href={selectedCandidate.meetingUrl} target="_blank" rel="noreferrer" className="font-semibold text-blue-600 hover:underline line-clamp-1">{selectedCandidate.meetingUrl}</a>
                        ) : (
                          <p className="font-semibold text-slate-900">Not scheduled yet</p>
                        )}
                      </div>
                      <div className="space-y-1">
                        <p className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5"><Star className="w-3.5 h-3.5"/> Final Rating</p>
                        <p className="font-semibold text-slate-800">{selectedCandidate.rating} / 5.0</p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">Current Status</p>
                        <span className={cn(
                          "inline-block px-2.5 py-1 text-xs font-bold rounded-lg border mt-1",
                          STATUS_COLORS[selectedCandidate.status]
                        )}>
                          {selectedCandidate.status}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* History Modal Content */}
              {activeModal === "history" && (
                <div className="p-6 overflow-y-auto">
                  {historyLoading ? (
                    <div className="py-10 flex items-center justify-center gap-2 text-slate-900 text-sm font-medium">
                      <Loader2 className="w-4 h-4 animate-spin" /> Loading change history...
                    </div>
                  ) : (
                  <div className="space-y-6">
                    {modalHistory.map((item: any) => (
                      <div key={item.id} className="relative pl-6 pb-6 border-l-2 border-slate-100 last:border-transparent last:pb-0">
                        <div className="absolute left-[-9px] top-0 w-4 h-4 rounded-full bg-white border-4 border-blue-100" />
                        <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4">
                          <div className="flex items-center justify-between mb-3">
                            <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                              <Calendar className="w-3.5 h-3.5" /> {item.date}
                            </span>
                            <span className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest rounded-lg bg-blue-100 text-blue-700">
                              {item.status}
                            </span>
                          </div>
                          <div className="flex gap-2">
                            <MessageSquare className="w-4 h-4 text-slate-900 mt-0.5 shrink-0" />
                            <p className="text-sm text-slate-700 font-medium leading-relaxed">
                              {item.comments}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                  )}
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Add Candidate Modal */}
      <AnimatePresence>
        {isAddModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsAddModalOpen(false)}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            />
            
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col"
            >
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div>
                  <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                    <UserPlus className="w-5 h-5 text-primary" /> Add Candidate
                  </h2>
                  <p className="text-sm font-medium text-slate-900 mt-0.5">Enter new candidate details below.</p>
                </div>
                <button 
                  onClick={() => setIsAddModalOpen(false)}
                  className="p-2 text-slate-900 hover:text-brand-strong hover:bg-slate-100 rounded-xl transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-4 overflow-y-auto max-h-[65vh]">
                <div>
                  <label className="block text-xs font-bold text-slate-900 mb-1.5 uppercase tracking-wider">Candidate Name *</label>
                  <input
                    type="text"
                    value={addName}
                    onChange={(e) => setAddName(e.target.value)}
                    placeholder="Enter full name"
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                  />
                </div>
                
                <div>
                  <label className="block text-xs font-bold text-slate-900 mb-1.5 uppercase tracking-wider">Email ID *</label>
                  <input
                    type="email"
                    value={addEmail}
                    onChange={(e) => setAddEmail(e.target.value)}
                    placeholder="Enter email address"
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-900 mb-1.5 uppercase tracking-wider">Mobile No</label>
                    <input
                      type="tel"
                      value={addMobile}
                      onChange={(e) => setAddMobile(e.target.value)}
                      placeholder="Enter mobile number"
                      className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-900 mb-1.5 uppercase tracking-wider">Experience (Years)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={addExp}
                      onChange={(e) => setAddExp(e.target.value)}
                      className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-900 mb-1.5 uppercase tracking-wider">Company</label>
                    <SearchableSelect
                      value={addCompanyId}
                      onChange={setAddCompanyId}
                      placeholder="Select Company..."
                      options={[
                        { value: "", label: "Select Company" },
                        ...lookups.companies.map((co) => ({ value: co.id, label: co.name })),
                      ]}
                      className="h-[46px]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-900 mb-1.5 uppercase tracking-wider">Primary Skill</label>
                    <SearchableSelect
                      value={addSkillId}
                      onChange={setAddSkillId}
                      placeholder="Select Skill..."
                      options={[
                        { value: "", label: "Select Skill" },
                        ...lookups.skills.map((s) => ({ value: s.id, label: s.name })),
                      ]}
                      className="h-[46px]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-900 mb-1.5 uppercase tracking-wider">City</label>
                    <SearchableSelect
                      value={addCityId}
                      onChange={setAddCityId}
                      placeholder="Select City..."
                      options={[
                        { value: "", label: "Select City" },
                        ...lookups.cities.map((ct) => ({ value: ct.id, label: ct.name })),
                      ]}
                      className="h-[46px]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-900 mb-1.5 uppercase tracking-wider">Vendor</label>
                    <SearchableSelect
                      value={addFormVendor}
                      onChange={setAddFormVendor}
                      placeholder="Search Vendor..."
                      options={[
                        { value: "", label: "Direct Source" },
                        ...lookups.vendors.map((v) => ({ value: v.name, label: v.name })),
                      ]}
                      className="h-[46px]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-900 mb-1.5 uppercase tracking-wider">Job Requirement / Code</label>
                  <SearchableSelect
                    value={addJobCode}
                    onChange={setAddJobCode}
                    placeholder="Optional job code..."
                    options={[
                      { value: "", label: "Select Job Code" },
                      ...lookups.jobs.map((j) => ({ value: j.job_code, label: `${j.job_code} — ${j.title}` })),
                    ]}
                    className="h-[46px]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-900 mb-1.5 uppercase tracking-wider">Upload Resume</label>
                  <div className="relative w-full">
                    <input 
                      type="file" 
                      id="resume-upload" 
                      className="hidden" 
                      accept=".pdf,.doc,.docx"
                      onChange={(e) => {
                        if (e.target.files && e.target.files.length > 0) {
                          setSelectedFile(e.target.files[0]);
                        }
                      }}
                    />
                    <label 
                      htmlFor="resume-upload" 
                      className={cn(
                        "flex items-center gap-3 w-full px-4 py-3 bg-slate-50 border border-slate-200 border-dashed rounded-xl cursor-pointer hover:bg-slate-100 transition-colors",
                        selectedFile ? "border-primary bg-primary/5" : ""
                      )}
                    >
                      <div className="p-2 bg-white rounded-lg border border-slate-100 shadow-sm">
                        <Upload className="w-4 h-4 text-slate-900" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-slate-700 truncate">
                          {selectedFile ? selectedFile.name : "Click to upload file"}
                        </p>
                        <p className="text-xs font-medium text-slate-900 mt-0.5">
                          {selectedFile ? `${(selectedFile.size / 1024 / 1024).toFixed(2)} MB` : "PDF or Word file, up to 10 MB"}
                        </p>
                      </div>
                    </label>
                  </div>
                  <div className="mt-3">
                    <ResumeFill
                      file={selectedFile}
                      jobId={lookups.jobs.find((j: any) => j.job_code === addJobCode)?.id ?? ""}
                      form={{ fullName: addName, email: addEmail, phone: addMobile, experienceYears: addExp, skillId: addSkillId, cityId: addCityId }}
                      skills={lookups.skills}
                      cities={lookups.cities}
                      onFill={(c) => {
                        if (c.fullName !== undefined) setAddName(c.fullName);
                        if (c.email !== undefined) setAddEmail(c.email);
                        if (c.phone !== undefined) setAddMobile(c.phone);
                        if (c.experienceYears !== undefined) setAddExp(c.experienceYears);
                        if (c.skillId !== undefined) setAddSkillId(c.skillId);
                        if (c.cityId !== undefined) setAddCityId(c.cityId);
                      }}
                    />
                  </div>
                </div>
              </div>

              <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex gap-3">
                <button 
                  onClick={() => setIsAddModalOpen(false)}
                  className="min-h-9 py-1.5 px-4 text-sm flex-1 font-bold text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button 
                  disabled={isSaving}
                  onClick={handleSaveCandidate}
                  className="min-h-9 py-1.5 px-4 text-sm flex-1 font-bold text-white bg-primary hover:bg-primary/90 rounded-xl transition-colors shadow-sm shadow-primary/20 disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                  Save Profile
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Summary Modal */}
      <AnimatePresence>
        {isSummaryModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsSummaryModalOpen(false)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />
            
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-5xl bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="px-6 pt-5 pb-3 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div>
                  <h2 className="text-xl font-bold text-slate-800">Profiles Summary Report</h2>
                  <p className="text-sm font-medium text-slate-900 mt-0.5">Overview of candidates by company</p>
                </div>
                <button 
                  onClick={() => setIsSummaryModalOpen(false)}
                  className="p-2 text-slate-900 hover:text-brand-strong hover:bg-slate-100 rounded-xl transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="px-6 pt-4 pb-6 overflow-y-auto space-y-3">
                {/* Date Range Selector */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 bg-slate-50 px-4 py-2.5 rounded-xl border border-slate-100">
                  <div className="flex items-center gap-2 font-bold text-slate-700">
                    <Calendar className="w-4 h-4 text-primary" />
                    Date Range
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="date"
                      className="text-sm bg-white border border-slate-200 rounded-lg px-3 py-1.5 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20"
                      value={summaryStartDate}
                      onChange={(e) => { setSummaryStartDate(e.target.value); setSummaryPage(1); }}
                    />
                    <span className="text-sm font-medium text-slate-900">to</span>
                    <input
                      type="date"
                      className="text-sm bg-white border border-slate-200 rounded-lg px-3 py-1.5 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20"
                      value={summaryEndDate}
                      onChange={(e) => { setSummaryEndDate(e.target.value); setSummaryPage(1); }}
                    />
                    <button
                      onClick={() => setSummaryPage(1)}
                      className="min-h-7 py-1 px-3 text-xs ml-2 bg-primary text-white font-bold rounded-lg shadow-sm hover:bg-primary/90 transition-all"
                    >
                      Apply
                    </button>
                  </div>
                </div>

                {/* Grid Data */}
                <div className="overflow-x-auto border border-slate-100 rounded-xl">
                  <table className="w-full text-left text-sm whitespace-nowrap">
                    <thead className="bg-slate-50 text-slate-900 font-bold border-b border-slate-100">
                      <tr>
                        <th className="px-4 py-3 leading-tight">Company</th>
                        <th className="px-4 py-3 leading-tight">No of Profiles<br />Received</th>
                        <th className="px-4 py-3 leading-tight">No of Interviews<br />Completed</th>
                        <th className="px-4 py-3 leading-tight">No of Interviews<br />Scheduled</th>
                        <th className="px-4 py-3 leading-tight">Candidates<br />(3+ Rating)</th>
                        <th className="px-4 py-3 leading-tight">Candidates<br />(2.5-2.9 Rating)</th>
                        <th className="px-4 py-3 leading-tight">No of<br />No Shows</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {paginatedSummaryRows.length > 0 ? paginatedSummaryRows.map((row) => (
                        <tr key={row.companyName} className="hover:bg-slate-50/50 transition-colors font-semibold text-slate-700">
                          <td className="px-4 py-4 font-bold text-slate-800">{row.companyName}</td>
                          <td className="px-4 py-4">{row.profilesReceived}</td>
                          <td className="px-4 py-4">{row.interviewsCompleted}</td>
                          <td className="px-4 py-4">{row.interviewsScheduled}</td>
                          <td className="px-4 py-4 text-emerald-600">{row.rated3Plus}</td>
                          <td className="px-4 py-4 text-amber-600">{row.rated25To29}</td>
                          <td className="px-4 py-4 text-rose-600">{row.noResponse}</td>
                        </tr>
                      )) : (
                        <tr>
                          <td colSpan={7} className="px-4 py-8 text-center text-slate-900 font-medium">
                            No company numbers found for the selected dates.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                  {/* Pagination */}
                  <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 sm:px-6 bg-slate-50/50 rounded-b-xl">
                    <div className="hidden sm:flex sm:flex-1 sm:items-center sm:justify-between">
                      <div>
                        <p className="text-sm text-slate-900">
                          Showing <span className="font-medium text-slate-900">{summaryRows.length === 0 ? 0 : (summaryPage - 1) * summaryItemsPerPage + 1}</span> to{' '}
                          <span className="font-medium text-slate-900">{Math.min(summaryPage * summaryItemsPerPage, summaryRows.length)}</span> of{' '}
                          <span className="font-medium text-slate-900">{summaryRows.length}</span> companies
                        </p>
                      </div>
                      <div>
                        <nav className="isolate inline-flex -space-x-px rounded-lg shadow-sm" aria-label="Pagination">
                          <button
                            onClick={() => setSummaryPage((p) => Math.max(1, p - 1))}
                            disabled={summaryPage === 1}
                            className="relative inline-flex items-center rounded-l-lg px-2 py-2 text-slate-900 ring-1 ring-inset ring-slate-200 hover:bg-slate-50 disabled:opacity-50"
                          >
                            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <span className="relative inline-flex items-center px-4 py-2 text-sm font-semibold text-white bg-primary">
                            {summaryPage} / {summaryTotalPages}
                          </span>
                          <button
                            onClick={() => setSummaryPage((p) => Math.min(summaryTotalPages, p + 1))}
                            disabled={summaryPage >= summaryTotalPages}
                            className="relative inline-flex items-center rounded-r-lg px-2 py-2 text-slate-900 ring-1 ring-inset ring-slate-200 hover:bg-slate-50 disabled:opacity-50"
                          >
                            <ChevronRight className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </nav>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Candidate check Slide-over */}
      <AdminTriagePanel
        open={triageOpen}
        onOpenChange={setTriageOpen}
        title={triageCandidate ? `Quick check — ${triageCandidate.name}` : "Candidate check"}
        mode="candidate"
        subjectLabel={triageCandidate ? `${triageCandidate.company} • ${triageCandidate.primarySkill}` : "Candidate"}
        subject={
          triageCandidate
            ? {
                name: triageCandidate.name,
                company: triageCandidate.company,
                jobCode: triageCandidate.jobCode,
                primarySkill: triageCandidate.primarySkill,
                experience: triageCandidate.experience,
                status: triageCandidate.status,
                rating: triageCandidate.rating,
                feedback: triageCandidate.feedback,
              }
            : null
        }
      />
    </div>
  );
}
