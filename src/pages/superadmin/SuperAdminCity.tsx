import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ConfirmDeleteButton, useUndoDelete } from "../../components/UndoDelete";
import { Search, Plus, RotateCcw, RotateCw, Pencil, X, MapPin, Loader2, Sparkles, Check } from "lucide-react";
import { SearchableSelect } from "../../components/SearchableSelect";
import { supabase, type CityRow, type CountryRow } from "../../../lib/supabase";
import { AdminTaxonomyPanel } from "../../components/SuperAdminAIComponents";

type CityItem = {
  id: string;
  name: string;
  state: string;
  description: string;
  countryId: string;
};

export default function SuperAdminCity() {
  const [undoError, setUndoError] = useState("");
  const { remove, isHidden, toast } = useUndoDelete(setUndoError);
  const [countries, setCountries] = useState<CountryRow[]>([]);
  const [data, setData] = useState<CityItem[]>([]);
  const [filteredData, setFilteredData] = useState<CityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterCountry, setFilterCountry] = useState("");
  const [aiOpen, setAiOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [saveError, setSaveError] = useState("");
  const [usage, setUsage] = useState<Record<string, { jobs: number; candidates: number }>>({});
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState("");
  const [renameError, setRenameError] = useState("");

  const findCountryId = (countryName: string, countryList: CountryRow[] = countries): string => {
    const lower = countryName.trim().toLowerCase();
    const match = countryList.find(
      (c) => c.name.toLowerCase() === lower || c.id.toLowerCase() === lower || c.code.toLowerCase() === lower
    );
    return match?.id ?? countryName;
  };
  
  // Modals state
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedCity, setSelectedCity] = useState<CityItem | null>(null);

  // Form state
  const [form, setForm] = useState({ countryId: "", name: "", state: "", description: "" });
  const [formErrors, setFormErrors] = useState({ countryId: "", name: "", description: "" });

  const loadCities = async (activeCountryFilter = filterCountry) => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const [cityRes, countryRes, jobRes, candRes] = await Promise.all([
      supabase
        .from("cities")
        .select("id, name, state, country, description, created_at")
        .order("name", { ascending: true }),
      supabase
        .from("countries")
        .select("id, name, code, flag_url, created_at")
        .order("name", { ascending: true }),
      supabase.from("jobs").select("city_id"),
      supabase.from("candidates").select("city_id"),
    ]);
    const counts: Record<string, { jobs: number; candidates: number }> = {};
    const bump = (id: string | null | undefined, key: "jobs" | "candidates") => {
      if (!id) return;
      counts[id] = counts[id] ?? { jobs: 0, candidates: 0 };
      counts[id][key] += 1;
    };
    (jobRes.data ?? []).forEach((r: any) => bump(r.city_id, "jobs"));
    (candRes.data ?? []).forEach((r: any) => bump(r.city_id, "candidates"));
    setUsage(counts);

    const countryRows = (!countryRes.error && countryRes.data ? countryRes.data : []) as CountryRow[];
    setCountries(countryRows);

    if (!cityRes.error && cityRes.data) {
      const mapped: CityItem[] = (cityRes.data as CityRow[]).map((r) => ({
        id: r.id,
        name: r.name,
        state: r.state,
        description: r.description ?? `${r.state}, ${r.country}`,
        countryId: findCountryId(r.country, countryRows),
      }));
      setData(mapped);
      setFilteredData(
        activeCountryFilter
          ? mapped.filter((item) => item.countryId === activeCountryFilter)
          : mapped
      );
    }
    setLoading(false);
  };

  useEffect(() => {
    loadCities("");
  }, []);

  const handleSearch = () => {
    const q = search.trim().toLowerCase();
    setFilteredData(
      data.filter((item) => (!filterCountry || item.countryId === filterCountry) && (!q || item.name.toLowerCase().includes(q) || item.state.toLowerCase().includes(q)))
    );
  };
  // The list updates as soon as a filter changes.
  useEffect(() => {
    handleSearch();
  }, [filterCountry, search, data]); // eslint-disable-line react-hooks/exhaustive-deps
  const hasFilters = !!(search || filterCountry);
  const clearFilters = () => {
    setSearch("");
    setFilterCountry("");
  };

  // A city already in the list for the same country, other than the one being edited.
  const sameCity = (name: string, countryId: string, exceptId?: string) =>
    data.find((c) => c.id !== exceptId && c.countryId === countryId && c.name.trim().toLowerCase() === name.trim().toLowerCase());
  const formDuplicate = form.name.trim() && form.countryId ? sameCity(form.name, form.countryId, showEditModal ? selectedCity?.id : undefined) : undefined;

  const usageText = (id: string) => {
    const u = usage[id];
    if (!u || (u.jobs === 0 && u.candidates === 0)) return "Not used yet";
    return [u.jobs && `${u.jobs} ${u.jobs === 1 ? "job" : "jobs"}`, u.candidates && `${u.candidates} ${u.candidates === 1 ? "candidate" : "candidates"}`].filter(Boolean).join(" • ");
  };

  const startRename = (item: CityItem) => {
    setRenameId(item.id);
    setRenameText(item.name);
    setRenameError("");
  };
  const saveRename = async (item: CityItem) => {
    const name = renameText.trim();
    if (!name || name === item.name) {
      setRenameId(null);
      return;
    }
    if (sameCity(name, item.countryId, item.id)) {
      setRenameError("This city is already in the list.");
      return;
    }
    if (!supabase) return;
    const { error } = await supabase.from("cities").update({ name }).eq("id", item.id);
    if (error) {
      setRenameError("Could not save the new name. Please try again.");
      return;
    }
    setRenameId(null);
    await loadCities(filterCountry);
  };


  const handleReload = () => {
    loadCities(filterCountry);
  };

  const validateForm = () => {
    let isValid = true;
    const errors = { countryId: "", name: "", description: "" };

    if (!form.countryId) {
      errors.countryId = "Required";
      isValid = false;
    }
    if (!form.name.trim()) {
      errors.name = "Required";
      isValid = false;
    }
    if (!form.description.trim()) {
      errors.description = "Required";
      isValid = false;
    }

    setFormErrors(errors);
    return isValid;
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm() || formDuplicate) return;
    setSaveError("");

    const countryName = getCountryName(form.countryId);
    if (supabase) {
      const { data: inserted, error } = await supabase
        .from("cities")
        .insert({
          name: form.name.trim(),
          state: form.state.trim() || countryName,
          country: countryName,
          description: form.description.trim(),
        })
        .select("id, name, state, country, description, created_at")
        .single();

      if (error) {
        setSaveError("Could not save the city. Please try again.");
        return;
      }
      await loadCities(filterCountry);
    }
    setShowAddModal(false);
    setForm({ countryId: "", name: "", state: "", description: "" });
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm() || !selectedCity || formDuplicate) return;
    setSaveError("");

    const countryName = getCountryName(form.countryId);
    if (supabase) {
      const { error } = await supabase
        .from("cities")
        .update({
          name: form.name.trim(),
          state: form.state.trim() || selectedCity.state || countryName,
          country: countryName,
          description: form.description.trim(),
        })
        .eq("id", selectedCity.id);

      if (error) {
        setSaveError("Could not save the changes. Please try again.");
        return;
      }
      await loadCities(filterCountry);
    }

    setShowEditModal(false);
    setSelectedCity(null);
    setForm({ countryId: "", name: "", state: "", description: "" });
  };

  // Delete at once, with a few seconds to undo.
  const deleteRow = (row: any) =>
    remove(row.id, row.name || "this item", async () => {
      if (!supabase) return false;
      const { error } = await supabase.from("cities").delete().eq("id", row.id);
      if (error) return false;
      await loadCities(filterCountry);
      return true;
    });

  const getCountryName = (id: string) => {
    return countries.find(c => c.id === id)?.name || id;
  };

  const getCountryFlag = (id: string) => {
    return countries.find(c => c.id === id)?.flag_url || "";
  };

  const flag = (id: string) => {
    const url = getCountryFlag(id);
    return url ? <img src={url} alt="" className="w-5 h-auto rounded-[2px] shadow-sm shrink-0" /> : null;
  };
  const openEdit = (item: CityItem) => {
    setSelectedCity(item);
    setForm({ countryId: item.countryId, name: item.name, state: item.state, description: item.description });
    setFormErrors({ countryId: "", name: "", description: "" });
    setSaveError("");
    setShowEditModal(true);
  };
  const nameCell = (item: CityItem) =>
    renameId === item.id ? (
      <div className="space-y-1">
        <div className="flex items-center gap-1.5">
          <input
            autoFocus
            aria-label={`New name for ${item.name}`}
            value={renameText}
            onChange={(e) => { setRenameText(e.target.value); setRenameError(""); }}
            onKeyDown={(e) => {
              if (e.key === "Enter") void saveRename(item);
              if (e.key === "Escape") setRenameId(null);
            }}
            className="h-9 px-3 w-full max-w-[220px] bg-white border border-primary rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
          <button type="button" onClick={() => void saveRename(item)} aria-label="Save Name" title="Save Name" className="w-9 h-9 inline-flex items-center justify-center rounded-xl bg-primary text-white hover:bg-primary/90 shrink-0">
            <Check className="w-4 h-4" />
          </button>
          <button type="button" onClick={() => setRenameId(null)} aria-label="Cancel" title="Cancel" className="w-9 h-9 inline-flex items-center justify-center rounded-xl bg-secondary text-foreground hover:bg-black/5 shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>
        {renameError && <p role="alert" className="text-xs font-semibold text-rose-600">{renameError}</p>}
      </div>
    ) : (
      <button
        type="button"
        onClick={() => startRename(item)}
        title="Click to rename"
        aria-label={`Rename ${item.name}`}
        className="group/name inline-flex items-center gap-1.5 font-bold text-foreground hover:text-primary text-left"
      >
        {item.name}
        <Pencil className="w-3.5 h-3.5 opacity-0 group-hover/name:opacity-100 focus-visible:opacity-100 text-primary" aria-hidden="true" />
      </button>
    );
  const rowButtons = (item: CityItem) => (
    <div className="flex items-center justify-end gap-2">
      <button
        type="button"
        onClick={() => openEdit(item)}
        className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1.5 rounded-xl bg-primary/10 text-primary font-bold hover:bg-primary hover:text-white transition-colors"
      >
        <Pencil className="w-3.5 h-3.5" />
        Edit
      </button>
      <ConfirmDeleteButton small label={item.name || "this item"} onConfirm={() => deleteRow(item)} />
    </div>
  );
  const shown = filteredData.filter((x) => !isHidden(x.id));

  return (
    <div className="space-y-6 relative w-full">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">Cities</h1>
          <p className="text-muted-foreground mt-1">The cities people can pick for jobs and candidates.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAiOpen(true)}
            className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-brand-strong font-bold transition-colors shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            Suggest Tech Hubs
          </button>
          <button
            type="button"
            onClick={() => {
              setForm({ countryId: filterCountry, name: "", state: "", description: "" });
              setFormErrors({ countryId: "", name: "", description: "" });
              setSaveError("");
              setShowAddModal(true);
            }}
            className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center justify-center gap-2 bg-brand text-white font-bold rounded-xl shadow-sm hover:bg-brand/90 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4 shrink-0" />
            Add City
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-border/50 grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-end">
        <div className="space-y-1">
          <label htmlFor="city-search" className="text-[11px] font-bold text-muted-foreground ml-1">Search</label>
          <div className="relative">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="city-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="City or state"
              className="w-full h-[42px] pl-9 pr-3 bg-secondary/30 border border-border/60 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
            />
          </div>
        </div>
        <div className="space-y-1">
          <span className="text-[11px] font-bold text-muted-foreground ml-1">Country</span>
          <SearchableSelect
            options={[{ label: "All Countries", value: "" }, ...countries.map((c) => ({ label: c.name, value: c.id, iconUrl: c.flag_url }))]}
            value={filterCountry}
            onChange={(val) => setFilterCountry(val)}
            placeholder="All Countries"
            className="w-full h-[42px]"
          />
        </div>
        <div className="flex items-center gap-2 justify-end">
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center justify-center gap-2 bg-white border border-slate-200 text-slate-900 font-bold rounded-xl hover:bg-slate-50 transition-colors"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Clear Filters
            </button>
          )}
          <button
            type="button"
            onClick={handleReload}
            className="w-9 h-9 flex items-center justify-center bg-secondary text-secondary-foreground rounded-xl hover:bg-black/5 transition-colors"
            title="Reload"
            aria-label="Reload"
          >
            <RotateCw className={loading ? "w-4 h-4 animate-spin" : "w-4 h-4"} />
          </button>
        </div>
      </div>

      {/* List */}
      <div className="bg-white rounded-2xl border border-border/50 shadow-sm">
        {loading && data.length === 0 ? (
          <div className="p-16 flex flex-col items-center justify-center text-center gap-3">
            <Loader2 className="w-7 h-7 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground font-medium">Loading cities...</p>
          </div>
        ) : shown.length === 0 ? (
          <div className="p-12 flex flex-col items-center justify-center text-center">
            <MapPin className="w-8 h-8 text-muted-foreground mb-3" />
            <p className="font-semibold text-foreground">No cities here</p>
            <p className="text-sm text-muted-foreground mt-1">{hasFilters ? "Try clearing the filters." : "Use Add City to add the first one."}</p>
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-4 min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 rounded-xl bg-white border border-border text-foreground font-semibold hover:bg-secondary/60"
              >
                <RotateCcw className="w-4 h-4" />
                Clear Filters
              </button>
            )}
          </div>
        ) : (
          <>
            <ul aria-label="Cities" className="lg:hidden divide-y divide-border/50">
              {shown.map((item) => (
                <li key={item.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">{nameCell(item)}</div>
                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground shrink-0">{flag(item.countryId)}{getCountryName(item.countryId)}</span>
                  </div>
                  {item.description && <p className="text-sm text-muted-foreground line-clamp-2">{item.description}</p>}
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs text-muted-foreground">{usageText(item.id)}</span>
                    {rowButtons(item)}
                  </div>
                </li>
              ))}
            </ul>
            <table className="hidden lg:table w-full text-sm text-left">
              <thead className="text-xs text-muted-foreground bg-secondary/50 border-b border-border/50">
                <tr>
                  <th className="px-5 py-4 font-bold">City</th>
                  <th className="px-5 py-4 font-bold w-2/5">Description</th>
                  <th className="px-5 py-4 font-bold">Country</th>
                  <th className="px-5 py-4 font-bold">Used By</th>
                  <th className="px-5 py-4 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {shown.map((item) => (
                  <tr key={item.id} className="hover:bg-primary/5 transition-colors">
                    <td className="px-5 py-4">{nameCell(item)}</td>
                    <td className="px-5 py-4 text-muted-foreground"><span className="line-clamp-2" title={item.description}>{item.description}</span></td>
                    <td className="px-5 py-4 text-foreground whitespace-nowrap">
                      <span className="flex items-center gap-2">{flag(item.countryId)}{getCountryName(item.countryId)}</span>
                    </td>
                    <td className="px-5 py-4 text-muted-foreground whitespace-nowrap">{usageText(item.id)}</td>
                    <td className="px-5 py-4">{rowButtons(item)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>

      {/* Add Modal */}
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
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-brand/10 rounded-lg">
                    <MapPin className="w-5 h-5 text-brand-strong" />
                  </div>
                  <h3 className="text-xl font-bold font-heading text-foreground">Add City</h3>
                </div>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => setShowAddModal(false)}
                  className="w-9 h-9 inline-flex items-center justify-center rounded-xl hover:bg-secondary text-muted-foreground transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <form onSubmit={handleAddSubmit} noValidate>
                <div className="p-6 space-y-4">
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="text-sm font-semibold text-foreground">Country</span>
                      <AnimatePresence>
                        {formErrors.countryId && (
                          <motion.span 
                            initial={{ opacity: 0, x: 10 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 10 }}
                            className="text-[11px] text-destructive font-medium"
                          >
                            {formErrors.countryId}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </div>
                    <SearchableSelect
                      options={countries.map(c => ({ label: c.name, value: c.id, iconUrl: c.flag_url }))}
                      value={form.countryId}
                      onChange={val => {
                        setForm({...form, countryId: val});
                        if (formErrors.countryId) setFormErrors({...formErrors, countryId: ""});
                      }}
                      placeholder="Select Country"
                      className="w-full h-[42px]"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <label htmlFor="city-name" className="text-sm font-semibold text-foreground">City Name</label>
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
                      id="city-name"
                      type="text"
                      value={form.name}
                      onChange={e => {
                        setForm({...form, name: e.target.value});
                        if (formErrors.name) setFormErrors({...formErrors, name: ""});
                      }}
                      className={`w-full px-4 py-3 bg-secondary/30 border rounded-xl text-sm focus:outline-none focus:ring-2 transition-all h-[42px] ${
                        formErrors.name 
                          ? 'border-destructive/50 focus:ring-destructive/20 focus:border-destructive' 
                          : 'border-border/50 focus:ring-primary/20 focus:border-primary'
                      }`}
                      placeholder="e.g. New York"
                    />
                    {formDuplicate && <p className="text-xs font-semibold text-rose-600">This city is already in the list for this country.</p>}
                  </div>
                  
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <label htmlFor="city-desc" className="text-sm font-semibold text-foreground">Description</label>
                      <AnimatePresence>
                        {formErrors.description && (
                          <motion.span 
                            initial={{ opacity: 0, x: 10 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 10 }}
                            className="text-[11px] text-destructive font-medium"
                          >
                            {formErrors.description}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </div>
                    <textarea
                      id="city-desc"
                      rows={4}
                      value={form.description}
                      onChange={e => {
                        setForm({...form, description: e.target.value});
                        if (formErrors.description) setFormErrors({...formErrors, description: ""});
                      }}
                      className={`w-full px-4 py-3 bg-secondary/30 border rounded-xl text-sm focus:outline-none focus:ring-2 transition-all resize-none ${
                        formErrors.description 
                          ? 'border-destructive/50 focus:ring-destructive/20 focus:border-destructive' 
                          : 'border-border/50 focus:ring-primary/20 focus:border-primary'
                      }`}
                      placeholder="City description..."
                    />
                  </div>
                  {saveError && <p role="alert" className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">{saveError}</p>}
                </div>
                
                <div className="bg-secondary/50 px-6 py-4 flex justify-end gap-3 border-t border-border/50 rounded-b-2xl">
                  <button 
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="min-h-9 py-1.5 px-4 text-sm font-bold text-muted-foreground hover:text-foreground hover:bg-black/5 rounded-xl transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!!formDuplicate}
                    className="min-h-9 py-1.5 px-4 text-sm font-bold text-white bg-primary hover:bg-primary/90 rounded-xl shadow-sm transition-colors disabled:opacity-60"
                  >
                    Save City
                  </button>
                </div>
              </form>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Edit Modal */}
      <AnimatePresence>
        {showEditModal && selectedCity && (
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
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-primary/10 rounded-lg">
                    <Pencil className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold font-heading text-foreground">Edit City</h3>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => setShowEditModal(false)}
                  className="w-9 h-9 inline-flex items-center justify-center rounded-xl hover:bg-secondary text-muted-foreground transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <form onSubmit={handleEditSubmit} noValidate>
                <div className="p-6 space-y-4">
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="text-sm font-semibold text-foreground">Country</span>
                      <AnimatePresence>
                        {formErrors.countryId && (
                          <motion.span 
                            initial={{ opacity: 0, x: 10 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 10 }}
                            className="text-[11px] text-destructive font-medium"
                          >
                            {formErrors.countryId}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </div>
                    <SearchableSelect
                      options={countries.map(c => ({ label: c.name, value: c.id, iconUrl: c.flag_url }))}
                      value={form.countryId}
                      onChange={val => {
                        setForm({...form, countryId: val});
                        if (formErrors.countryId) setFormErrors({...formErrors, countryId: ""});
                      }}
                      placeholder="Select Country"
                      className="w-full h-[42px]"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <label htmlFor="city-name" className="text-sm font-semibold text-foreground">City Name</label>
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
                      id="city-name"
                      type="text"
                      value={form.name}
                      onChange={e => {
                        setForm({...form, name: e.target.value});
                        if (formErrors.name) setFormErrors({...formErrors, name: ""});
                      }}
                      className={`w-full px-4 py-3 bg-secondary/30 border rounded-xl text-sm focus:outline-none focus:ring-2 transition-all h-[42px] ${
                        formErrors.name 
                          ? 'border-destructive/50 focus:ring-destructive/20 focus:border-destructive' 
                          : 'border-border/50 focus:ring-primary/20 focus:border-primary'
                      }`}
                      placeholder="e.g. New York"
                    />
                    {formDuplicate && <p className="text-xs font-semibold text-rose-600">This city is already in the list for this country.</p>}
                  </div>
                  
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <label htmlFor="city-desc" className="text-sm font-semibold text-foreground">Description</label>
                      <AnimatePresence>
                        {formErrors.description && (
                          <motion.span 
                            initial={{ opacity: 0, x: 10 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 10 }}
                            className="text-[11px] text-destructive font-medium"
                          >
                            {formErrors.description}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </div>
                    <textarea
                      id="city-desc"
                      rows={4}
                      value={form.description}
                      onChange={e => {
                        setForm({...form, description: e.target.value});
                        if (formErrors.description) setFormErrors({...formErrors, description: ""});
                      }}
                      className={`w-full px-4 py-3 bg-secondary/30 border rounded-xl text-sm focus:outline-none focus:ring-2 transition-all resize-none ${
                        formErrors.description 
                          ? 'border-destructive/50 focus:ring-destructive/20 focus:border-destructive' 
                          : 'border-border/50 focus:ring-primary/20 focus:border-primary'
                      }`}
                      placeholder="City description..."
                    />
                  </div>
                  {saveError && <p role="alert" className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">{saveError}</p>}
                </div>
                
                <div className="bg-secondary/50 px-6 py-4 flex justify-end gap-3 border-t border-border/50 rounded-b-2xl">
                  <button 
                    type="button"
                    onClick={() => setShowEditModal(false)}
                    className="min-h-9 py-1.5 px-4 text-sm font-bold text-muted-foreground hover:text-foreground hover:bg-black/5 rounded-xl transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!!formDuplicate}
                    className="min-h-9 py-1.5 px-4 text-sm font-bold text-white bg-primary hover:bg-primary/90 rounded-xl shadow-sm transition-colors disabled:opacity-60"
                  >
                    Save Changes
                  </button>
                </div>
              </form>
            </motion.div>
          </>
        )}
      </AnimatePresence>


      <AdminTaxonomyPanel
        open={aiOpen}
        onOpenChange={setAiOpen}
        title="City suggestions"
        mode="city_hubs"
        contextLabel={filterCountry ? getCountryName(filterCountry) : "Cities for technology hiring"}
        existingItems={data.map((d) => d.name)}
        acceptLabel="Add City"
        onAcceptItem={async (item) => {
          if (!supabase) return;
          const countryName = filterCountry ? getCountryName(filterCountry) : (countries[0]?.name || "India");
          const { error } = await supabase.from("cities").insert({
            name: item.title.trim(),
            state: item.subtitle || countryName,
            country: countryName,
            description: item.description,
          });
          if (error) return false;
          await loadCities(filterCountry);
        }}
      />
      {undoError && (
        <div role="alert" className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[130] bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium px-4 py-2 rounded-xl shadow">
          {undoError}
        </div>
      )}
      {toast}
    </div>
  );
}

