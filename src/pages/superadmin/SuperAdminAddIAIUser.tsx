import { useEffect, useState, useMemo } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ConfirmDeleteButton, useUndoDelete } from "../../components/UndoDelete";
import { Search, RotateCcw, Pencil, Trash2, Building2, Plus, RefreshCw, X, Shield, Users, ChevronLeft, ChevronRight, AlertTriangle, Loader2 } from "lucide-react";
import { SearchableSelect } from "../../components/SearchableSelect";
import { supabase, type IaiUserRole, type IaiUserRow } from "../../../lib/supabase";
import { AdminBriefingCard } from "../../components/SuperAdminAIComponents";

import { HelperGroup } from "../../components/AccountManagerAITools";
type IaiUserView = {
  id: string;
  name: string;
  email: string;
  mobile: string;
  role: IaiUserRole;
  isActive: boolean;
  mappedCompanies: string[];
};

const ROLE_OPTIONS: { label: string; value: IaiUserRole }[] = [
  { label: "Super Admin", value: "super_admin" },
  { label: "Coordinator", value: "coordinator" },
  { label: "Account Manager", value: "account_manager" },
];

const ROLE_LABEL: Record<IaiUserRole, string> = {
  super_admin: "Super Admin",
  coordinator: "Coordinator",
  account_manager: "Account Manager",
};

export default function SuperAdminAddIAIUser() {
  const [undoError, setUndoError] = useState("");
  const { remove, isHidden, toast } = useUndoDelete(setUndoError);
  const [data, setData] = useState<IaiUserView[]>([]);
  const [companies, setCompanies] = useState<{ id: string; name: string; account_manager_id: string | null }[]>([]);
  const [mapError, setMapError] = useState("");
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ search: "", role: "" });
  const [appliedFilters, setAppliedFilters] = useState({ search: "", role: "" });
  const [saveError, setSaveError] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 6;
  
  // Modals state
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showMapModal, setShowMapModal] = useState(false);
  const [selectedUser, setSelectedUser] = useState<IaiUserView | null>(null);

  const [newUser, setNewUser] = useState({ name: "", email: "", mobile: "", role: "" });
  const [editingUser, setEditingUser] = useState({ id: "", name: "", email: "", mobile: "", role: "" });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [selectedCompany, setSelectedCompany] = useState("");

  const loadData = async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const [usersRes, companiesRes] = await Promise.all([
      supabase
        .from("iai_users")
        .select("id, full_name, email, phone, role, is_active, created_at")
        .order("created_at", { ascending: false }),
      supabase
        .from("companies")
        .select("id, name, account_manager_id")
        .order("name", { ascending: true }),
    ]);

    const compsList = (!companiesRes.error && companiesRes.data ? companiesRes.data : []) as { id: string; name: string; account_manager_id: string | null }[];
    setCompanies(compsList);

    if (!usersRes.error && usersRes.data) {
      setData(
        (usersRes.data as IaiUserRow[]).map((u) => ({
          id: u.id,
          name: u.full_name,
          email: u.email,
          mobile: u.phone ?? "—",
          role: u.role,
          isActive: u.is_active,
          mappedCompanies: compsList.filter((c) => c.account_manager_id === u.id).map((c) => c.name),
        }))
      );
    }
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredData = useMemo(() => {
    return data.filter(item => {
      const searchMatch = appliedFilters.search 
        ? item.name.toLowerCase().includes(appliedFilters.search.toLowerCase()) || 
          item.email.toLowerCase().includes(appliedFilters.search.toLowerCase())
        : true;
      const roleMatch = appliedFilters.role ? item.role === appliedFilters.role : true;
      return searchMatch && roleMatch;
    });
  }, [data, appliedFilters]);

  const handleSearch = () => {
    setAppliedFilters(filters);
    setCurrentPage(1);
  };
  // The list updates as soon as a filter changes.
  useEffect(() => {
    handleSearch();
  }, [filters]); // eslint-disable-line react-hooks/exhaustive-deps


  const handleReset = () => {
    setFilters({ search: "", role: "" });
    setAppliedFilters({ search: "", role: "" });
    setCurrentPage(1);
  };

  const handleReload = () => {
    loadData();
  };

  // Another team member who already uses this email, if any.
  const emailOwner = (email: string, exceptId = "") => {
    const e = email.trim().toLowerCase();
    return e ? data.find((u) => u.id !== exceptId && u.email.toLowerCase() === e) : undefined;
  };
  const addEmailOwner = emailOwner(newUser.email);
  const editEmailOwner = emailOwner(editingUser.email, editingUser.id);

  const roleChip = (role: IaiUserRole) => (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold border whitespace-nowrap ${
        role === "super_admin"
          ? "bg-amber-50 text-amber-800 border-amber-200"
          : role === "account_manager"
          ? "bg-indigo-50 text-indigo-700 border-indigo-200"
          : "bg-emerald-50 text-emerald-700 border-emerald-200"
      }`}
    >
      <Shield className="w-3 h-3" />
      {ROLE_LABEL[role]}
    </span>
  );

  const rowButtons = (item: IaiUserView) => (
    <div className="flex items-center justify-end gap-2">
      <button
        type="button"
        onClick={() => {
          setSelectedUser(item);
          setSelectedCompany("");
          setMapError("");
          setShowMapModal(true);
        }}
        className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-bold transition-colors whitespace-nowrap"
        title="Link a Company"
      >
        <Building2 className="w-3.5 h-3.5" />
        Link Company
      </button>
      <button
        type="button"
        onClick={() => {
          setEditingUser(item);
          setFormErrors({});
          setSaveError("");
          setShowEditModal(true);
        }}
        className="w-7 h-7 inline-flex items-center justify-center rounded-lg bg-primary/10 text-primary hover:bg-primary hover:text-white transition-colors"
        title="Edit Team Member"
        aria-label={`Edit ${item.name}`}
      >
        <Pencil className="w-3.5 h-3.5" />
      </button>
      <ConfirmDeleteButton small label={item.name || "this team member"} onConfirm={() => deleteRow(item)} />
    </div>
  );

  const handleAddUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Custom Validation
    const errors: Record<string, string> = {};
    if (!newUser.name.trim()) errors.name = "Name is required.";
    if (!newUser.email.trim()) {
      errors.email = "Email ID is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newUser.email)) {
      errors.email = "Please enter a valid email address.";
    } else if (addEmailOwner) {
      errors.email = `Already used by ${addEmailOwner.name}.`;
    }
    if (!newUser.mobile.trim()) errors.mobile = "Mobile No is required.";
    if (!newUser.role) errors.role = "Role is required.";
    
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    setFormErrors({});
    setSaveError("");
    if (supabase) {
      const { error } = await supabase.from("iai_users").insert({
        full_name: newUser.name.trim(),
        email: newUser.email.trim(),
        phone: newUser.mobile.trim(),
        role: newUser.role as IaiUserRole,
        is_active: true,
      });
      if (error) {
        setSaveError("The team member could not be saved. Please try again.");
        return;
      }
      await loadData();
    }
    setShowAddModal(false);
    setNewUser({ name: "", email: "", mobile: "", role: "" });
  };

  const handleEditUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    const errors: Record<string, string> = {};
    if (!editingUser.name.trim()) errors.name = "Name is required.";
    if (!editingUser.email.trim()) {
      errors.email = "Email ID is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editingUser.email)) {
      errors.email = "Please enter a valid email address.";
    } else if (editEmailOwner) {
      errors.email = `Already used by ${editEmailOwner.name}.`;
    }
    if (!editingUser.mobile.trim()) errors.mobile = "Mobile No is required.";
    if (!editingUser.role) errors.role = "Role is required.";
    
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    setFormErrors({});
    if (supabase) {
      const { error } = await supabase
        .from("iai_users")
        .update({
          full_name: editingUser.name.trim(),
          email: editingUser.email.trim(),
          phone: editingUser.mobile.trim(),
          role: editingUser.role as IaiUserRole,
        })
        .eq("id", editingUser.id);
      if (error) {
        setSaveError("The changes could not be saved. Please try again.");
        return;
      }
      await loadData();
    }
    setShowEditModal(false);
  };

  // Delete at once, with a few seconds to undo.
  const deleteRow = (row: any) =>
    remove(row.id, row.name || "this item", async () => {
      if (!supabase) return false;
      const { error } = await supabase.from("iai_users").delete().eq("id", row.id);
      if (error) return false;
      await loadData();
      return true;
    });

  const handleMapCompanySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany) {
      setMapError("Choose a company first.");
      return;
    }
    setMapError("");
    void confirmMapping();
  };

  const confirmMapping = async () => {
    if (supabase && selectedUser && selectedCompany) {
      const { error } = await supabase
        .from("companies")
        .update({ account_manager_id: selectedUser.id })
        .eq("id", selectedCompany);
      if (error) {
        setMapError("The company could not be linked. Please try again.");
        return;
      }
      await loadData();
    }
    setShowMapModal(false);
    setSelectedUser(null);
    setSelectedCompany("");
  };

  const totalPages = Math.ceil(filteredData.length / itemsPerPage);
  const paginatedData = filteredData.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  return (
    <div className="space-y-6 relative w-full">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">Team Members</h1>
          <p className="text-muted-foreground mt-1">IaI staff who can sign in, their roles, and the companies they look after.</p>
        </div>
      </div>

      {/* AI Territory & Workload Balancer */}
      <HelperGroup>
        <AdminBriefingCard
          title="Staff workload check"
          subtitle="Check how staff are spread and which company accounts have no one assigned."
          scope="IAI Internal Users & Company Ownership"
          summaryData={{
            totalUsers: data.length,
            unassignedCompanies: companies.filter((c) => !c.account_manager_id).map((c) => c.name),
            workloads: data.map((u, i) => ({ member: `Team member ${i + 1}`, role: ROLE_LABEL[u.role], mappedCompanies: u.mappedCompanies.length })),
          }}
          buttonLabel="Check Workload"
        />
      </HelperGroup>

      {/* Toolbar / Search Panel */}
      <motion.div 
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-3xl p-5 border border-border/50 shadow-sm flex flex-col xl:flex-row gap-5 items-center justify-between"
      >
        <div className="flex flex-col sm:flex-row items-center gap-4 w-full xl:w-auto flex-1">
          <div className="relative w-full sm:w-[320px]">
            <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input 
              type="text" 
              placeholder="Search by Name or Email..."
              aria-label="Search"
              value={filters.search}
              onChange={(e) => setFilters({...filters, search: e.target.value})}
              className="w-full h-[48px] pl-11 pr-4 rounded-2xl bg-secondary/30 border-transparent focus:bg-white focus:border-primary/30 focus:ring-2 focus:ring-primary/20 transition-all text-sm font-medium placeholder:font-normal"
            />
          </div>
          <div className="hidden sm:block w-px h-10 bg-border/50 mx-2" />
          <div className="relative w-full sm:w-[240px]">
            <SearchableSelect
              options={[
                { label: "All Roles", value: "" },
                ...ROLE_OPTIONS,
              ]}
              value={filters.role}
              onChange={(val) => setFilters({ ...filters, role: val })}
              placeholder="All Roles"
              icon={<Shield className="w-4 h-4 text-muted-foreground" />}
              className="w-full h-[48px] rounded-2xl bg-secondary/30 border-transparent focus:bg-white"
            />
          </div>
        </div>

        <div className="flex items-center gap-3 w-full xl:w-auto justify-end shrink-0 border-t xl:border-t-0 xl:border-l border-border/50 pt-4 xl:pt-0 xl:pl-5">
          {(filters.search || filters.role) && (
          <button
            type="button"
            onClick={handleReset}
            className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center justify-center gap-2 bg-white border border-slate-200 text-slate-900 font-bold rounded-xl hover:bg-slate-50 transition-colors shrink-0"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            Clear Filters
          </button>
          )}
          <button 
            onClick={handleReload}
            className="w-9 h-9 flex items-center justify-center bg-secondary text-muted-foreground hover:text-brand-strong rounded-xl transition-colors hover:bg-brand/10 shrink-0"
            title="Reload"
            aria-label="Reload"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <div className="w-px h-8 bg-border/50 mx-1 hidden sm:block" />
          <button 
            onClick={() => {
              setNewUser({ name: "", email: "", mobile: "", role: "" });
              setFormErrors({});
              setSaveError("");
              setShowAddModal(true);
            }}
            className="min-h-9 py-1.5 px-4 text-sm flex items-center justify-center gap-2 bg-brand text-white font-bold rounded-xl shadow-sm hover:bg-brand/90 transition-colors flex-1 sm:flex-none whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Team Member
          </button>
        </div>
      </motion.div>

      {/* Data Views */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        {loading ? (
          <div className="p-16 flex flex-col items-center justify-center text-center bg-white rounded-2xl border border-border/50 shadow-sm gap-3">
            <Loader2 className="w-7 h-7 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground font-medium">Loading IAI users...</p>
          </div>
        ) : filteredData.length === 0 ? (
          <div className="p-16 flex flex-col items-center justify-center text-center bg-white rounded-2xl border border-border/50 shadow-sm">
            <div className="w-16 h-16 bg-secondary rounded-full flex items-center justify-center mb-4">
              <Users className="w-8 h-8 text-muted-foreground" />
            </div>
            <h3 className="text-lg font-bold text-foreground mb-2">No Data Yet</h3>
            <p className="text-muted-foreground max-w-sm">No users found matching your criteria.</p>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-border/50 shadow-sm">
            <ul aria-label="Team members" className="lg:hidden divide-y divide-border/50">
              {paginatedData.filter((x) => !isHidden(x.id)).map((item) => (
                <li key={item.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-bold text-foreground truncate">{item.name}</p>
                      <p className="text-xs text-muted-foreground truncate">{item.email} • {item.mobile}</p>
                    </div>
                    {roleChip(item.role)}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {item.mappedCompanies.length === 0 ? "No companies linked" : `${item.mappedCompanies.length} ${item.mappedCompanies.length === 1 ? "company" : "companies"}: ${item.mappedCompanies.join(", ")}`}
                  </p>
                  <div className="pt-1">{rowButtons(item)}</div>
                </li>
              ))}
            </ul>
            <table className="hidden lg:table w-full text-sm text-left">
              <thead className="text-xs text-muted-foreground bg-secondary/50 border-b border-border/50">
                <tr>
                  <th className="px-5 py-4 font-bold">Name</th>
                  <th className="px-5 py-4 font-bold">Mobile No</th>
                  <th className="px-5 py-4 font-bold">Role</th>
                  <th className="px-5 py-4 font-bold">Companies</th>
                  <th className="px-5 py-4 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {paginatedData.filter((x) => !isHidden(x.id)).map((item) => (
                  <tr key={item.id} className="hover:bg-primary/5 transition-colors">
                    <td className="px-5 py-4">
                      <p className="font-bold text-foreground">{item.name}</p>
                      <p className="text-xs text-muted-foreground">{item.email}</p>
                    </td>
                    <td className="px-5 py-4 text-foreground whitespace-nowrap">{item.mobile}</td>
                    <td className="px-5 py-4">{roleChip(item.role)}</td>
                    <td className="px-5 py-4 text-foreground">
                      {item.mappedCompanies.length === 0 ? (
                        <span className="text-xs text-muted-foreground">None yet</span>
                      ) : (
                        <span title={item.mappedCompanies.join(", ")}>
                          {item.mappedCompanies.length} {item.mappedCompanies.length === 1 ? "company" : "companies"}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-4">{rowButtons(item)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </motion.div>

      {/* Pagination Controls */}
      {totalPages > 1 && filteredData.length > 0 && (
        <motion.div 
          layout
          className="flex items-center justify-between bg-white px-4 py-3 sm:px-6 rounded-2xl border border-border/50 shadow-sm mt-4"
        >
          <div className="hidden sm:flex sm:flex-1 sm:items-center sm:justify-between">
            <div>
              <p className="text-sm text-muted-foreground">
                Showing <span className="font-medium text-foreground">{(currentPage - 1) * itemsPerPage + 1}</span> to <span className="font-medium text-foreground">{Math.min(currentPage * itemsPerPage, filteredData.length)}</span> of{' '}
                <span className="font-medium text-foreground">{filteredData.length}</span> results
              </p>
            </div>
            <div>
              <nav className="isolate inline-flex -space-x-px rounded-xl shadow-sm" aria-label="Pagination">
                <button
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="relative inline-flex items-center rounded-l-xl px-2 py-2 text-muted-foreground ring-1 ring-inset ring-border/50 hover:bg-secondary focus:z-20 focus:outline-offset-0 disabled:opacity-50 disabled:hover:bg-transparent transition-colors"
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
                            : 'text-foreground hover:bg-secondary'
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
                  className="relative inline-flex items-center rounded-r-xl px-2 py-2 text-muted-foreground ring-1 ring-inset ring-border/50 hover:bg-secondary focus:z-20 focus:outline-offset-0 disabled:opacity-50 disabled:hover:bg-transparent transition-colors"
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
              className="relative inline-flex items-center rounded-xl border border-border/50 bg-white px-4 py-2 text-sm font-medium text-foreground hover:bg-secondary disabled:opacity-50"
            >
              Previous
            </button>
            <span className="text-sm font-medium text-muted-foreground">
              {currentPage} / {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="relative inline-flex items-center rounded-xl border border-border/50 bg-white px-4 py-2 text-sm font-medium text-foreground hover:bg-secondary disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </motion.div>
      )}

      {/* Add User Modal */}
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
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "tween", duration: 0.25 }}
              className="side-panel fixed right-0 top-0 bottom-0 w-full sm:w-[480px] bg-white shadow-2xl z-[101] border-l border-border/50 flex flex-col overflow-y-auto"
            >
              <div className="flex items-center justify-between p-6 border-b border-border/50">
                <h3 className="text-xl font-bold font-heading text-foreground">Add Team Member</h3>
                <button 
                  onClick={() => setShowAddModal(false)}
                  className="p-2 rounded-xl hover:bg-secondary text-muted-foreground transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <form onSubmit={handleAddUserSubmit} noValidate>
                <div className="p-6 space-y-4">
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <label className="text-xs font-bold text-muted-foreground">Name</label>
                      <AnimatePresence>
                        {formErrors.name && (
                          <motion.span 
                            initial={{ opacity: 0, x: 10 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 10 }}
                            className="text-[11px] text-destructive font-medium"
                          >
                            {formErrors.name}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </div>
                    <input 
                      type="text" 
                      value={newUser.name}
                      onChange={e => {
                        setNewUser({...newUser, name: e.target.value});
                        if (formErrors.name) setFormErrors({...formErrors, name: ""});
                      }}
                      className={`w-full px-4 py-2.5 bg-secondary/30 border rounded-xl text-sm focus:outline-none focus:ring-2 transition-all ${
                        formErrors.name 
                          ? "border-destructive/50 focus:ring-destructive/20 focus:border-destructive" 
                          : "border-border/50 focus:ring-primary/20 focus:border-primary"
                      }`}
                      placeholder="e.g. Jane Doe"
                    />
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <label className="text-xs font-bold text-muted-foreground">Email ID</label>
                      <AnimatePresence>
                        {formErrors.email && (
                          <motion.span 
                            initial={{ opacity: 0, x: 10 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 10 }}
                            className="text-[11px] text-destructive font-medium"
                          >
                            {formErrors.email}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </div>
                    <input 
                      type="email" 
                      value={newUser.email}
                      onChange={e => {
                        setNewUser({...newUser, email: e.target.value});
                        if (formErrors.email) setFormErrors({...formErrors, email: ""});
                      }}
                      aria-invalid={!!(formErrors.email || addEmailOwner)}
                      aria-describedby="add-email-note"
                      className={`w-full px-4 py-2.5 bg-secondary/30 border rounded-xl text-sm focus:outline-none focus:ring-2 transition-all ${
                        formErrors.email 
                          ? "border-destructive/50 focus:ring-destructive/20 focus:border-destructive" 
                          : "border-border/50 focus:ring-primary/20 focus:border-primary"
                      }`}
                      placeholder="e.g. priya@example.com"
                    />
                    {!formErrors.email && addEmailOwner && (
                      <p id="add-email-note" role="status" className="text-xs text-destructive font-medium">
                        This email is already used by {addEmailOwner.name}.
                      </p>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <div className="flex justify-between items-center">
                        <label className="text-xs font-bold text-muted-foreground">Mobile No</label>
                        <AnimatePresence>
                          {formErrors.mobile && (
                            <motion.span 
                              initial={{ opacity: 0, x: 10 }}
                              animate={{ opacity: 1, x: 0 }}
                              exit={{ opacity: 0, x: 10 }}
                              className="text-[11px] text-destructive font-medium truncate max-w-[50%]"
                              title={formErrors.mobile}
                            >
                              Required
                            </motion.span>
                          )}
                        </AnimatePresence>
                      </div>
                      <input 
                        type="tel" 
                        value={newUser.mobile}
                        onChange={e => {
                          setNewUser({...newUser, mobile: e.target.value});
                          if (formErrors.mobile) setFormErrors({...formErrors, mobile: ""});
                        }}
                        className={`w-full px-4 py-2.5 bg-secondary/30 border rounded-xl text-sm focus:outline-none focus:ring-2 transition-all ${
                          formErrors.mobile 
                            ? "border-destructive/50 focus:ring-destructive/20 focus:border-destructive" 
                            : "border-border/50 focus:ring-primary/20 focus:border-primary"
                        }`}
                        placeholder="e.g. +1 234 567 8900"
                      />
                    </div>
                    <div className="space-y-2">
                      <div className="flex justify-between items-center">
                        <label className="text-xs font-bold text-muted-foreground">Role</label>
                        <AnimatePresence>
                          {formErrors.role && (
                            <motion.span 
                              initial={{ opacity: 0, x: 10 }}
                              animate={{ opacity: 1, x: 0 }}
                              exit={{ opacity: 0, x: 10 }}
                              className="text-[11px] text-destructive font-medium"
                            >
                              Required
                            </motion.span>
                          )}
                        </AnimatePresence>
                      </div>
                      <div className={`rounded-xl border transition-all ${
                        formErrors.role 
                          ? "border-destructive/50 ring-2 ring-destructive/20" 
                          : "border-transparent"
                      }`}>
                        <SearchableSelect
                          options={ROLE_OPTIONS}
                          value={newUser.role}
                          onChange={val => {
                            setNewUser({...newUser, role: val});
                            if (formErrors.role) setFormErrors({...formErrors, role: ""});
                          }}
                          placeholder="Select Role"
                          className="w-full h-[42px]"
                        />
                      </div>
                    </div>
                  </div>
                </div>
                
                {saveError && (
                  <div role="alert" className="mx-6 mb-4 flex items-center gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    {saveError}
                  </div>
                )}
                <div className="bg-white px-6 py-4 flex justify-end gap-3 border-t border-border/50">
                  <button 
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="min-h-9 py-1.5 px-4 text-sm font-bold text-foreground bg-white border border-border hover:bg-secondary rounded-xl transition-colors"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit"
                    className="min-h-9 py-1.5 px-4 text-sm font-bold text-white bg-primary hover:bg-primary/90 rounded-xl shadow-sm transition-colors"
                  >
                    Save Team Member
                  </button>
                </div>
              </form>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Edit User Modal */}
      <AnimatePresence>
        {showEditModal && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]"
              onClick={() => setShowEditModal(false)}
            />
            <motion.div 
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "tween", duration: 0.25 }}
              className="side-panel fixed right-0 top-0 bottom-0 w-full sm:w-[480px] bg-white shadow-2xl z-[101] border-l border-border/50 flex flex-col overflow-y-auto"
            >
              <div className="flex items-center justify-between p-6 border-b border-border/50">
                <h3 className="text-xl font-bold font-heading text-foreground">Edit Team Member</h3>
                <button 
                  onClick={() => setShowEditModal(false)}
                  className="p-2 rounded-xl hover:bg-secondary text-muted-foreground transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <form onSubmit={handleEditUserSubmit} noValidate>
                <div className="p-6 space-y-4">
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <label className="text-xs font-bold text-muted-foreground">Name</label>
                      <AnimatePresence>
                        {formErrors.name && (
                          <motion.span 
                            initial={{ opacity: 0, x: 10 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 10 }}
                            className="text-[11px] text-destructive font-medium"
                          >
                            {formErrors.name}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </div>
                    <input 
                      type="text" 
                      value={editingUser.name}
                      onChange={e => {
                        setEditingUser({...editingUser, name: e.target.value});
                        if (formErrors.name) setFormErrors({...formErrors, name: ""});
                      }}
                      className={`w-full px-4 py-2.5 bg-secondary/30 border rounded-xl text-sm focus:outline-none focus:ring-2 transition-all ${
                        formErrors.name 
                          ? "border-destructive/50 focus:ring-destructive/20 focus:border-destructive" 
                          : "border-border/50 focus:ring-primary/20 focus:border-primary"
                      }`}
                      placeholder="e.g. Jane Doe"
                    />
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <label className="text-xs font-bold text-muted-foreground">Email ID</label>
                      <AnimatePresence>
                        {formErrors.email && (
                          <motion.span 
                            initial={{ opacity: 0, x: 10 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 10 }}
                            className="text-[11px] text-destructive font-medium"
                          >
                            {formErrors.email}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </div>
                    <input 
                      type="email" 
                      value={editingUser.email}
                      onChange={e => {
                        setEditingUser({...editingUser, email: e.target.value});
                        if (saveError) setSaveError("");
                        if (formErrors.email) setFormErrors({...formErrors, email: ""});
                      }}
                      aria-invalid={!!(formErrors.email || editEmailOwner)}
                      aria-describedby="edit-email-note"
                      className={`w-full px-4 py-2.5 bg-secondary/30 border rounded-xl text-sm focus:outline-none focus:ring-2 transition-all ${
                        formErrors.email
                          ? "border-destructive/50 focus:ring-destructive/20 focus:border-destructive"
                          : "border-border/50 focus:ring-primary/20 focus:border-primary"
                      }`}
                      placeholder="e.g. priya@example.com"
                    />
                    {!formErrors.email && editEmailOwner && (
                      <p id="edit-email-note" role="status" className="text-xs text-destructive font-medium">
                        This email is already used by {editEmailOwner.name}.
                      </p>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <div className="flex justify-between items-center">
                        <label className="text-xs font-bold text-muted-foreground">Mobile No</label>
                        <AnimatePresence>
                          {formErrors.mobile && (
                            <motion.span 
                              initial={{ opacity: 0, x: 10 }}
                              animate={{ opacity: 1, x: 0 }}
                              exit={{ opacity: 0, x: 10 }}
                              className="text-[11px] text-destructive font-medium truncate max-w-[50%]"
                              title={formErrors.mobile}
                            >
                              Required
                            </motion.span>
                          )}
                        </AnimatePresence>
                      </div>
                      <input 
                        type="tel" 
                        value={editingUser.mobile}
                        onChange={e => {
                          setEditingUser({...editingUser, mobile: e.target.value});
                          if (formErrors.mobile) setFormErrors({...formErrors, mobile: ""});
                        }}
                        className={`w-full px-4 py-2.5 bg-secondary/30 border rounded-xl text-sm focus:outline-none focus:ring-2 transition-all ${
                          formErrors.mobile 
                            ? "border-destructive/50 focus:ring-destructive/20 focus:border-destructive" 
                            : "border-border/50 focus:ring-primary/20 focus:border-primary"
                        }`}
                        placeholder="e.g. +1 234 567 8900"
                      />
                    </div>
                    <div className="space-y-2">
                      <div className="flex justify-between items-center">
                        <label className="text-xs font-bold text-muted-foreground">Role</label>
                        <AnimatePresence>
                          {formErrors.role && (
                            <motion.span 
                              initial={{ opacity: 0, x: 10 }}
                              animate={{ opacity: 1, x: 0 }}
                              exit={{ opacity: 0, x: 10 }}
                              className="text-[11px] text-destructive font-medium"
                            >
                              Required
                            </motion.span>
                          )}
                        </AnimatePresence>
                      </div>
                      <div className={`rounded-xl border transition-all ${
                        formErrors.role 
                          ? "border-destructive/50 ring-2 ring-destructive/20" 
                          : "border-transparent"
                      }`}>
                        <SearchableSelect
                          options={ROLE_OPTIONS}
                          value={editingUser.role}
                          onChange={val => {
                            setEditingUser({...editingUser, role: val});
                            if (formErrors.role) setFormErrors({...formErrors, role: ""});
                          }}
                          placeholder="Select Role"
                          className="w-full h-[42px]"
                        />
                      </div>
                    </div>
                  </div>
                </div>
                
                {saveError && (
                  <div role="alert" className="mx-6 mb-4 flex items-center gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    {saveError}
                  </div>
                )}
                <div className="bg-white px-6 py-4 flex justify-end gap-3 border-t border-border/50">
                  <button 
                    type="button"
                    onClick={() => setShowEditModal(false)}
                    className="min-h-9 py-1.5 px-4 text-sm font-bold text-foreground bg-white border border-border hover:bg-secondary rounded-xl transition-colors"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit"
                    className="min-h-9 py-1.5 px-4 text-sm font-bold text-white bg-primary hover:bg-primary/90 rounded-xl shadow-sm transition-colors"
                  >
                    Save Changes
                  </button>
                </div>
              </form>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Map Company Modal */}
      <AnimatePresence>
        {showMapModal && selectedUser && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]"
              onClick={() => setShowMapModal(false)}
            />
            <motion.div 
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "tween", duration: 0.25 }}
              className="side-panel fixed right-0 top-0 bottom-0 w-full sm:w-[480px] bg-white shadow-2xl z-[101] border-l border-border/50 flex flex-col overflow-y-auto"
            >
              <div className="flex items-center justify-between p-6 border-b border-border/50">
                <h3 className="text-xl font-bold font-heading text-foreground">Link Company</h3>
                <button 
                  onClick={() => setShowMapModal(false)}
                  className="p-2 rounded-xl hover:bg-secondary text-muted-foreground transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <form onSubmit={handleMapCompanySubmit}>
                <div className="p-6 space-y-6">
                  <div className="p-4 bg-secondary/50 rounded-xl border border-border/50">
                    <p className="text-sm text-muted-foreground">Link a company to:</p>
                    <p className="font-bold text-foreground mt-1">{selectedUser.name} <span className="text-muted-foreground font-normal">({ROLE_LABEL[selectedUser.role]})</span></p>
                  </div>
                  
                  <div className="space-y-2">
                    <span className="text-xs font-bold text-muted-foreground">Company</span>
                    <div className="relative">
                      <SearchableSelect
                        options={companies.map(c => ({ label: c.name, value: c.id }))}
                        value={selectedCompany}
                        onChange={val => setSelectedCompany(val)}
                        placeholder="Choose a company..."
                        icon={<Building2 className="w-4 h-4 text-muted-foreground" />}
                        className="w-full h-11"
                      />
                    </div>
                  </div>
                  {selectedCompany && (() => {
                    const comp = companies.find((c) => c.id === selectedCompany);
                    const current = comp?.account_manager_id ? data.find((u) => u.id === comp.account_manager_id) : undefined;
                    return (
                      <p className="text-sm text-foreground p-3 rounded-xl bg-blue-50 border border-blue-100" role="status">
                        {current?.id === selectedUser.id
                          ? `${selectedUser.name} already looks after ${comp?.name}.`
                          : current
                          ? `${comp?.name} will move from ${current.name} to ${selectedUser.name}.`
                          : `${selectedUser.name} will look after ${comp?.name}.`}
                      </p>
                    );
                  })()}
                  {mapError && (
                    <div role="alert" className="flex items-center gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      {mapError}
                    </div>
                  )}
                </div>
                
                <div className="bg-secondary/50 px-6 py-4 flex justify-end gap-3 border-t border-border/50 rounded-b-2xl">
                  <button 
                    type="button"
                    onClick={() => setShowMapModal(false)}
                    className="min-h-9 py-1.5 px-4 text-sm font-bold text-foreground bg-white border border-border hover:bg-secondary rounded-xl transition-colors"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit"
                    className="min-h-9 py-1.5 px-4 text-sm font-bold text-white bg-primary hover:bg-primary/90 rounded-xl shadow-sm transition-colors"
                  >
                    Link Company
                  </button>
                </div>
              </form>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {undoError && (
        <div role="alert" className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[130] bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium px-4 py-2 rounded-xl shadow">
          {undoError}
        </div>
      )}
      {toast}
    </div>
  );
}

