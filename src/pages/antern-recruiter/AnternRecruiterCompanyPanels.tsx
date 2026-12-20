import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Trash2, 
  RotateCw, 
  Plus, 
  X, 
  Search,
  Users,
  LayoutGrid,
  List,
  Mail,
  Phone,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  Edit,
  Sparkles,
  AlertCircle,
  CheckCircle2
} from "lucide-react";
import { SearchableSelect } from "../../components/SearchableSelect";
import { supabase } from "../../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { fetchLookupOptions, resolveClientCompany } from "../../lib/portalData";
import { AdminBriefingCard, AdminTaxonomyPanel } from "../../components/SuperAdminAIComponents";

const EXPERIENCE_BANDS = [
  { label: "0-2 Years", value: "0-2 Years" },
  { label: "3-5 Years", value: "3-5 Years" },
  { label: "5-8 Years", value: "5-8 Years" },
  { label: "8-12 Years", value: "8-12 Years" },
  { label: "12+ Years", value: "12+ Years" }
];

interface PanelRow {
  id: string;
  name: string;
  email: string;
  mobile: string;
  primarySkill: string;
  city: string;
  experience: string;
}

export default function AnternRecruiterCompanyPanels() {
  const { user } = useAuth();
  const [data, setData] = useState<PanelRow[]>([]);
  const [filteredData, setFilteredData] = useState<PanelRow[]>([]);
  const [skillOptions, setSkillOptions] = useState<{ label: string; value: string }[]>([]);
  const [cityOptions, setCityOptions] = useState<{ label: string; value: string }[]>([]);
  const [clientCompanyId, setClientCompanyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [viewMode, setViewMode] = useState<'cards' | 'grid'>('cards');
  
  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;
  
  // Copy state
  const [copiedPhoneId, setCopiedPhoneId] = useState<string | null>(null);

  // Edit state
  const [editingId, setEditingId] = useState<string | null>(null);

  // Filter state
  const [filterName, setFilterName] = useState("");
  const [filterSkill, setFilterSkill] = useState("");
  
  // Add form state
  const [addName, setAddName] = useState("");
  const [addEmail, setAddEmail] = useState("");
  const [addMobile, setAddMobile] = useState("");
  const [addSkill, setAddSkill] = useState("");
  const [addCity, setAddCity] = useState("");
  const [addExp, setAddExp] = useState("");

  const loadPanels = async () => {
    setLoading(true);
    try {
      const [ctx, { data: rows, error }, lookups] = await Promise.all([
        resolveClientCompany(user?.id),
        supabase
          .from("company_panels")
          .select("id, full_name, email, phone, primary_skills, city, experience")
          .order("created_at", { ascending: false }),
        fetchLookupOptions(),
      ]);
      if (error) throw error;
      setClientCompanyId(ctx.companyId);
      const mapped: PanelRow[] = (rows ?? []).map((r: any) => ({
        id: r.id,
        name: r.full_name,
        email: r.email,
        mobile: r.phone || "",
        primarySkill: r.primary_skills || "N/A",
        city: r.city || "",
        experience: r.experience || "",
      }));
      setData(mapped);
      setFilteredData(mapped);
      setSkillOptions(lookups.skills.map((s) => ({ label: s.name, value: s.name })));
      setCityOptions(lookups.cities.map((c) => ({ label: c.name, value: c.name })));
    } catch (err: any) {
      setBanner({ type: "error", text: err?.message || "Failed to load panels." });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPanels();
  }, []);

  const handleReload = () => {
    setFilterName("");
    setFilterSkill("");
    setCurrentPage(1);
    void loadPanels();
  };

  const handleSearch = () => {
    let filtered = [...data];
    if (filterName) {
      filtered = filtered.filter(item => item.name.toLowerCase().includes(filterName.toLowerCase()));
    }
    if (filterSkill) {
      filtered = filtered.filter(item => item.primarySkill.toLowerCase().includes(filterSkill.toLowerCase()));
    }
    setFilteredData(filtered);
    setCurrentPage(1);
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from("company_panels").delete().eq("id", id);
    if (error) {
      setBanner({ type: "error", text: error.message });
      return;
    }
    const newData = data.filter(item => item.id !== id);
    setData(newData);
    setFilteredData(newData.filter(item =>
      (!filterName || item.name.toLowerCase().includes(filterName.toLowerCase())) &&
      (!filterSkill || item.primarySkill.toLowerCase().includes(filterSkill.toLowerCase()))
    ));
    setBanner({ type: "success", text: "Panelist removed from Supabase." });
  };

  const handleCopyPhone = (id: string, phone: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(phone);
      setCopiedPhoneId(id);
      setTimeout(() => setCopiedPhoneId(null), 2000);
    }
  };

  const handleEditClick = (item: PanelRow) => {
    setEditingId(item.id);
    setAddName(item.name);
    setAddEmail(item.email);
    setAddMobile(item.mobile);
    setAddSkill(item.primarySkill === "N/A" ? "" : item.primarySkill);
    setAddCity(item.city);
    setAddExp(item.experience);
    setShowAddModal(true);
  };

  const handleSavePanel = async () => {
    if (!addName.trim() || !addEmail.trim() || !addMobile.trim()) {
      setBanner({ type: "error", text: "Please fill in the required fields (Name, Email, Mobile)." });
      return;
    }
    setSaving(true);
    setBanner(null);
    try {
      const payload = {
        company_id: clientCompanyId,
        full_name: addName.trim(),
        email: addEmail.trim(),
        phone: addMobile.trim(),
        primary_skills: addSkill || "N/A",
        city: addCity || "",
        experience: addExp || "",
      };
      if (editingId) {
        const { error } = await supabase.from("company_panels").update(payload).eq("id", editingId);
        if (error) { setBanner({ type: "error", text: error.message }); return; }
        setBanner({ type: "success", text: `Updated panelist ${addName.trim()}.` });
      } else {
        const { error } = await supabase.from("company_panels").insert(payload);
        if (error) { setBanner({ type: "error", text: error.message }); return; }
        setBanner({ type: "success", text: `Added panelist ${addName.trim()} to Supabase.` });
      }
      await loadPanels();
      setFilterName("");
      setFilterSkill("");
      setCurrentPage(1);
      setShowAddModal(false);
      setEditingId(null);
      setAddName("");
      setAddEmail("");
      setAddMobile("");
      setAddSkill("");
      setAddCity("");
      setAddExp("");
    } finally {
      setSaving(false);
    }
  };

  const totalPages = Math.ceil(filteredData.length / itemsPerPage);
  const paginatedData = filteredData.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  return (
    <div className="space-y-6 relative">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold font-heading text-foreground tracking-tight">Company Panels</h2>
          <p className="text-muted-foreground mt-1">Manage technical interview panelists and skill coverage.</p>
        </div>
        <button
          onClick={() => setAiOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-purple-50 text-purple-700 hover:bg-purple-100 border border-purple-200 text-sm font-bold transition-colors shrink-0"
        >
          <Sparkles className="w-4 h-4" />
          AI Panel Calibration Ideas
        </button>
      </div>

      {banner && (
        <div
          className={`px-4 py-3 rounded-2xl border text-sm font-semibold flex items-center justify-between gap-3 ${
            banner.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-700"
              : "bg-rose-50 border-rose-200 text-rose-700"
          }`}
        >
          <span className="flex items-center gap-2">
            {banner.type === "success" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            {banner.text}
          </span>
          <button onClick={() => setBanner(null)} className="p-1 hover:opacity-70"><X className="w-4 h-4" /></button>
        </div>
      )}

      <AdminBriefingCard
        title="AI Panel Coverage & Capacity Briefing"
        subtitle="Gemini overview of interviewer bench strength across technical skills and cities"
        scope="antern_recruiter_company_panels"
        summaryData={{
          totalPanelists: data.length,
          loading,
          skillsCovered: Array.from(new Set(data.map((p) => p.primarySkill).filter(Boolean))),
          citiesCovered: Array.from(new Set(data.map((p) => p.city).filter(Boolean))),
        }}
      />

      {/* Toolbar (Panel above the grid) */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col xl:flex-row items-center justify-between gap-4 bg-white p-4 rounded-2xl shadow-sm border border-border/50 relative z-10"
      >
        {/* Left Side: Filters */}
        <div className="flex flex-wrap md:flex-nowrap items-center gap-3 w-full xl:w-auto">
          <div className="relative w-full md:w-[220px]">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Search className="h-4 w-4 text-muted-foreground" />
            </div>
            <input 
              type="text" 
              placeholder="Search by Name" 
              value={filterName}
              onChange={(e) => setFilterName(e.target.value)}
              className="pl-9 pr-4 h-[42px] w-full border border-border/50 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all text-sm font-medium bg-secondary/20 placeholder:font-normal"
            />
          </div>
          
          <SearchableSelect 
            options={skillOptions} 
            value={filterSkill} 
            onChange={setFilterSkill} 
            placeholder="Primary Skill" 
            className="w-full md:w-[220px] h-[42px]" 
          />

          <button 
            onClick={handleSearch}
            className="flex items-center justify-center gap-2 h-[42px] px-6 bg-primary text-white text-sm font-bold rounded-xl shadow-sm hover:bg-primary/90 transition-all active:scale-95 w-full md:w-auto"
          >
            <Search className="w-4 h-4" />
            Search
          </button>
        </div>

        {/* Right Side: Actions */}
        <div className="flex items-center gap-3 shrink-0 w-full xl:w-auto justify-end border-t xl:border-t-0 xl:border-l border-border/50 pt-4 xl:pt-0 xl:pl-4">
          <div className="flex items-center bg-secondary/50 rounded-xl p-1 border border-border/50 shrink-0">
            <button 
              onClick={() => setViewMode('cards')}
              className={`p-2 rounded-lg transition-colors ${viewMode === 'cards' ? 'bg-white shadow-sm text-primary' : 'text-muted-foreground hover:text-foreground'}`}
              title="Cards View"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button 
              onClick={() => setViewMode('grid')}
              className={`p-2 rounded-lg transition-colors ${viewMode === 'grid' ? 'bg-white shadow-sm text-primary' : 'text-muted-foreground hover:text-foreground'}`}
              title="List View"
            >
              <List className="w-4 h-4" />
            </button>
          </div>
          <button 
            onClick={handleReload}
            title="Reload Data"
            className="flex items-center justify-center h-[42px] w-[42px] bg-secondary text-secondary-foreground rounded-xl hover:bg-black/5 transition-all shrink-0"
          >
            <RotateCw className="w-5 h-5" />
          </button>
          <button 
            onClick={() => {
              setEditingId(null);
              setAddName("");
              setAddEmail("");
              setAddMobile("");
              setAddSkill("");
              setAddCity("");
              setAddExp("");
              setShowAddModal(true);
            }}
            className="flex items-center justify-center gap-2 h-[42px] px-5 bg-primary text-white text-sm font-bold rounded-xl shadow-sm hover:bg-primary/90 transition-all active:scale-95 shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add Panel
          </button>
        </div>
      </motion.div>

      {/* Content Area */}
      {viewMode === 'cards' ? (
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6"
        >
          {paginatedData.map((item) => (
            <div key={item.id} className="bg-white rounded-2xl border border-border/50 shadow-sm hover:shadow-md hover:border-primary/20 transition-all group overflow-hidden flex flex-col">
              <div className="p-5 border-b border-border/50 flex items-start justify-between bg-secondary/10">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-lg shrink-0 border border-primary/20">
                    {item.name.charAt(0)}
                  </div>
                  <div>
                    <h3 className="font-bold text-foreground text-lg group-hover:text-primary transition-colors line-clamp-1">{item.name}</h3>
                    <span className="inline-block px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-600 border border-blue-200 text-xs font-bold mt-1">
                      {item.primarySkill}
                    </span>
                  </div>
                </div>
                <div className="flex items-center shrink-0">
                  <button 
                    onClick={() => handleEditClick(item)}
                    className="p-2 rounded-xl text-primary hover:bg-primary/10 transition-colors"
                    title="Edit Panel"
                  >
                    <Edit className="w-4 h-4" />
                  </button>
                  <button 
                    onClick={() => handleDelete(item.id)}
                    className="p-2 rounded-xl text-red-500 hover:bg-red-50 transition-colors"
                    title="Delete Panel"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="p-5 space-y-4 flex-1">
                <div className="flex items-center gap-3 text-sm">
                  <div className="p-2 rounded-lg bg-secondary/50 text-muted-foreground shrink-0">
                    <Mail className="w-4 h-4" />
                  </div>
                  <span className="text-foreground font-medium truncate">{item.email}</span>
                </div>
                <div 
                  className="flex items-center gap-3 text-sm group/phone cursor-pointer"
                  onClick={() => handleCopyPhone(item.id, item.mobile)}
                >
                  <div className="p-2 rounded-lg bg-secondary/50 text-muted-foreground shrink-0 group-hover/phone:bg-primary/10 group-hover/phone:text-primary transition-colors">
                    <Phone className="w-4 h-4" />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-foreground font-medium truncate group-hover/phone:text-primary transition-colors">{item.mobile}</span>
                    <button 
                      className="p-1.5 rounded-lg text-muted-foreground opacity-0 group-hover/phone:opacity-100 hover:bg-secondary hover:text-foreground transition-all focus:opacity-100"
                      title="Copy Mobile Number"
                      onClick={(e) => { e.stopPropagation(); handleCopyPhone(item.id, item.mobile); }}
                    >
                      {copiedPhoneId === item.id ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
          {paginatedData.length === 0 && (
            <div className="col-span-full py-16 flex flex-col items-center justify-center text-muted-foreground bg-white rounded-2xl border border-border/50">
              <div className="p-4 bg-secondary rounded-full mb-4">
                <Users className="w-8 h-8 text-muted-foreground" />
              </div>
              <p className="font-bold text-foreground text-lg">No company panels found</p>
              <p className="text-sm mt-1 max-w-[300px] text-center">Click the "Add Panel" button to create one, or adjust your search filters.</p>
            </div>
          )}
        </motion.div>
      ) : (
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-white rounded-2xl border border-border/50 shadow-sm overflow-hidden"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left whitespace-nowrap">
            <thead className="text-xs text-muted-foreground uppercase bg-secondary/50 border-b border-border/50">
              <tr>
                <th className="px-6 py-4 font-bold">Name</th>
                <th className="px-6 py-4 font-bold">Email</th>
                <th className="px-6 py-4 font-bold">Mobile No</th>
                <th className="px-6 py-4 font-bold">Primary Skills</th>
                <th className="px-6 py-4 font-bold text-center w-24">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {paginatedData.map((item) => (
                <tr key={item.id} className="hover:bg-primary/5 transition-colors">
                  <td className="px-6 py-4 font-bold text-foreground">{item.name}</td>
                  <td className="px-6 py-4 text-muted-foreground">{item.email}</td>
                  <td className="px-6 py-4 text-muted-foreground group/phone whitespace-nowrap cursor-pointer" onClick={() => handleCopyPhone(item.id, item.mobile)}>
                    <div className="flex items-center gap-2">
                      <span className="group-hover/phone:text-primary transition-colors">{item.mobile}</span>
                      <button 
                        onClick={(e) => { e.stopPropagation(); handleCopyPhone(item.id, item.mobile); }}
                        className="p-1.5 rounded-lg text-muted-foreground opacity-0 group-hover/phone:opacity-100 hover:bg-secondary hover:text-foreground transition-all focus:opacity-100"
                        title="Copy Mobile Number"
                      >
                        {copiedPhoneId === item.id ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-foreground">{item.primarySkill}</td>
                  <td className="px-6 py-4 text-center">
                    <div className="flex items-center justify-center gap-1">
                      <button 
                        onClick={() => handleEditClick(item)}
                        className="p-2 rounded-xl text-primary hover:bg-primary/10 transition-colors"
                        title="Edit Panel"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => handleDelete(item.id)}
                        className="p-2 rounded-xl text-red-500 hover:bg-red-50 transition-colors"
                        title="Delete Panel"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {paginatedData.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-muted-foreground">
                    <div className="flex flex-col items-center justify-center">
                      <div className="p-3 bg-secondary rounded-full mb-3">
                        <Users className="w-6 h-6 text-muted-foreground" />
                      </div>
                      <p className="font-bold text-foreground">No company panels found</p>
                      <p className="text-sm mt-1">Click the "Add Panel" button to create one.</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </motion.div>
      )}

      {/* Pagination Controls */}
      {totalPages > 1 && filteredData.length > 0 && (
        <motion.div 
          layout
          className="flex items-center justify-between bg-white px-4 py-3 sm:px-6 rounded-2xl border border-border/50 shadow-sm mt-4"
        >
          <div className="hidden sm:flex sm:flex-1 sm:items-center sm:justify-between">
            <div>
              <p className="text-sm text-muted-foreground">
                Showing <span className="font-bold text-foreground">{(currentPage - 1) * itemsPerPage + 1}</span> to <span className="font-bold text-foreground">{Math.min(currentPage * itemsPerPage, filteredData.length)}</span> of{' '}
                <span className="font-bold text-foreground">{filteredData.length}</span> results
              </p>
            </div>
            <div>
              <nav className="isolate inline-flex -space-x-px rounded-xl shadow-sm" aria-label="Pagination">
                <button
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="relative inline-flex items-center rounded-l-xl px-2 py-2 text-muted-foreground ring-1 ring-inset ring-border/50 hover:bg-secondary/50 focus:z-20 focus:outline-offset-0 disabled:opacity-50 disabled:hover:bg-transparent transition-colors"
                >
                  <span className="sr-only">Previous</span>
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                
                {[...Array(totalPages)].map((_, idx) => {
                  const pageNumber = idx + 1;
                  const isCurrent = pageNumber === currentPage;
                  
                  if (
                    pageNumber === 1 || 
                    pageNumber === totalPages || 
                    (pageNumber >= currentPage - 1 && pageNumber <= currentPage + 1)
                  ) {
                    return (
                      <button
                        key={pageNumber}
                        onClick={() => setCurrentPage(pageNumber)}
                        className={`relative inline-flex items-center px-4 py-2 text-sm font-semibold ring-1 ring-inset ring-border/50 focus:z-20 focus:outline-offset-0 transition-colors ${
                          isCurrent 
                            ? 'z-10 bg-primary text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary' 
                            : 'text-foreground hover:bg-secondary/50'
                        }`}
                      >
                        {pageNumber}
                      </button>
                    );
                  } else if (
                    pageNumber === currentPage - 2 || 
                    pageNumber === currentPage + 2
                  ) {
                    return (
                      <span key={pageNumber} className="relative inline-flex items-center px-4 py-2 text-sm font-semibold text-muted-foreground ring-1 ring-inset ring-border/50 focus:outline-offset-0">
                        ...
                      </span>
                    );
                  }
                  return null;
                })}

                <button
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="relative inline-flex items-center rounded-r-xl px-2 py-2 text-muted-foreground ring-1 ring-inset ring-border/50 hover:bg-secondary/50 focus:z-20 focus:outline-offset-0 disabled:opacity-50 disabled:hover:bg-transparent transition-colors"
                >
                  <span className="sr-only">Next</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </nav>
            </div>
          </div>
          
          {/* Mobile Pagination */}
          <div className="flex flex-1 justify-between sm:hidden items-center">
            <button
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="relative inline-flex items-center rounded-xl border border-border/50 bg-white px-4 py-2 text-sm font-medium text-foreground hover:bg-secondary/50 disabled:opacity-50"
            >
              Previous
            </button>
            <span className="text-sm font-medium text-muted-foreground">
              {currentPage} / {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="relative inline-flex items-center rounded-xl border border-border/50 bg-white px-4 py-2 text-sm font-medium text-foreground hover:bg-secondary/50 disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </motion.div>
      )}

      {/* Add Panel Modal */}
      <AnimatePresence>
        {showAddModal && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]"
              onClick={() => setShowAddModal(false)}
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-2xl bg-white rounded-2xl shadow-2xl z-[101] border border-border/50 flex flex-col max-h-[90vh]"
            >
              <div className="flex items-center justify-between p-6 border-b border-border/50 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-primary/10 rounded-lg">
                    <Users className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold font-heading text-foreground">{editingId ? "Edit Panel" : "Add New Panel"}</h3>
                    <p className="text-sm text-muted-foreground mt-0.5">{editingId ? "Update the details for this company panel" : "Fill in the details to add a new company panel"}</p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowAddModal(false)}
                  className="p-2 rounded-xl hover:bg-secondary text-muted-foreground transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <div className="p-6 overflow-y-auto flex-1 space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="relative mt-2">
                    <div className="absolute -top-2 left-3 bg-white px-1 text-[10px] font-bold text-muted-foreground z-10">Name *</div>
                    <input 
                      type="text" 
                      value={addName}
                      onChange={(e) => setAddName(e.target.value)}
                      placeholder="Enter full name" 
                      className="w-full px-4 h-11 border border-border/50 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all text-sm font-medium placeholder:font-normal bg-white" 
                    />
                  </div>

                  <div className="relative mt-2">
                    <div className="absolute -top-2 left-3 bg-white px-1 text-[10px] font-bold text-muted-foreground z-10">Email ID *</div>
                    <input 
                      type="email" 
                      value={addEmail}
                      onChange={(e) => setAddEmail(e.target.value)}
                      placeholder="Enter email address" 
                      className="w-full px-4 h-11 border border-border/50 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all text-sm font-medium placeholder:font-normal bg-white" 
                    />
                  </div>

                  <div className="relative mt-2">
                    <div className="absolute -top-2 left-3 bg-white px-1 text-[10px] font-bold text-muted-foreground z-10">Mobile No *</div>
                    <input 
                      type="text" 
                      value={addMobile}
                      onChange={(e) => setAddMobile(e.target.value)}
                      placeholder="Enter mobile number" 
                      className="w-full px-4 h-11 border border-border/50 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all text-sm font-medium placeholder:font-normal bg-white" 
                    />
                  </div>

                  <div className="relative mt-2">
                    <div className="absolute -top-2 left-3 bg-white px-1 text-[10px] font-bold text-muted-foreground z-10">Primary Skill *</div>
                    <SearchableSelect 
                      options={skillOptions} 
                      value={addSkill} 
                      onChange={setAddSkill} 
                      placeholder="Search primary skill..." 
                      className="w-full h-11" 
                    />
                  </div>

                  <div className="relative mt-2">
                    <div className="absolute -top-2 left-3 bg-white px-1 text-[10px] font-bold text-muted-foreground z-10">City</div>
                    <SearchableSelect 
                      options={cityOptions} 
                      value={addCity} 
                      onChange={setAddCity} 
                      placeholder="Search city..." 
                      className="w-full h-11" 
                    />
                  </div>

                  <div className="relative mt-2">
                    <div className="absolute -top-2 left-3 bg-white px-1 text-[10px] font-bold text-muted-foreground z-10">Experience</div>
                    <SearchableSelect 
                      options={EXPERIENCE_BANDS} 
                      value={addExp} 
                      onChange={setAddExp} 
                      placeholder="Search experience..." 
                      className="w-full h-11" 
                    />
                  </div>
                </div>
              </div>

              <div className="p-6 border-t border-border/50 flex justify-end gap-3 bg-white shrink-0 rounded-b-2xl shadow-[0_-4px_10px_rgba(0,0,0,0.02)]">
                <button 
                  onClick={() => setShowAddModal(false)}
                  className="px-6 py-2.5 rounded-xl text-sm font-bold text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
                >
                  Cancel
                </button>
                <button 
                  onClick={handleSavePanel}
                  disabled={saving}
                  className="px-8 py-2.5 rounded-xl text-sm font-bold bg-primary text-white hover:bg-primary/90 transition-colors shadow-sm shadow-primary/20 active:scale-95 disabled:opacity-50"
                >
                  {saving ? "Saving..." : editingId ? "Update Panel" : "Save Panel"}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <AdminTaxonomyPanel
        open={aiOpen}
        onOpenChange={setAiOpen}
        title="AI Panel Calibration & Rubric Ideas"
        mode="interview_rounds"
        contextLabel={data[0]?.primarySkill || "Technical Recruiting Panels"}
        existingItems={data.map((p) => p.primarySkill)}
        acceptLabel="Prefill Panelist"
        onAcceptItem={(item) => {
          setAiOpen(false);
          setEditingId(null);
          setAddSkill(skillOptions[0]?.value || "");
          setAddExp("5-8 Years");
          setShowAddModal(true);
          setBanner({ type: "success", text: `AI calibration focus ready: ${item.title}` });
        }}
      />
    </div>
  );
}

