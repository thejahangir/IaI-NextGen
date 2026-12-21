import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Search, Plus, RotateCcw, Pencil, Trash2, X, AlertTriangle, MapPin, Loader2, Sparkles } from "lucide-react";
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
  const [countries, setCountries] = useState<CountryRow[]>([]);
  const [data, setData] = useState<CityItem[]>([]);
  const [filteredData, setFilteredData] = useState<CityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterCountry, setFilterCountry] = useState("");
  const [aiOpen, setAiOpen] = useState(false);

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
  const [showDeleteModal, setShowDeleteModal] = useState(false);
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
    const [cityRes, countryRes] = await Promise.all([
      supabase
        .from("cities")
        .select("id, name, state, country, description, created_at")
        .order("name", { ascending: true }),
      supabase
        .from("countries")
        .select("id, name, code, flag_url, created_at")
        .order("name", { ascending: true }),
    ]);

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
    if (!filterCountry) {
      setFilteredData(data);
    } else {
      setFilteredData(data.filter(item => item.countryId === filterCountry));
    }
  };

  const handleReload = () => {
    setFilterCountry("");
    loadCities("");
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
    if (!validateForm()) return;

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

      if (error) return;
      await loadCities(filterCountry);
    }
    setShowAddModal(false);
    setForm({ countryId: "", name: "", state: "", description: "" });
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm() || !selectedCity) return;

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

      if (error) return;
      await loadCities(filterCountry);
    }

    setShowEditModal(false);
    setSelectedCity(null);
    setForm({ countryId: "", name: "", state: "", description: "" });
  };

  const handleDelete = async () => {
    if (!selectedCity) return;
    if (supabase) {
      const { error } = await supabase.from("cities").delete().eq("id", selectedCity.id);
      if (error) return;
      await loadCities(filterCountry);
    }
    setShowDeleteModal(false);
    setSelectedCity(null);
  };

  const getCountryName = (id: string) => {
    return countries.find(c => c.id === id)?.name || id;
  };

  const getCountryFlag = (id: string) => {
    return countries.find(c => c.id === id)?.flag_url || "";
  };

  return (
    <div className="space-y-6 relative">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-3xl font-bold font-heading text-foreground tracking-tight">Cities</h2>
          <p className="text-muted-foreground mt-1">Manage global cities and their respective countries.</p>
        </div>
        <button
          type="button"
          onClick={() => setAiOpen(true)}
          className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#0085F7] font-bold transition-colors shrink-0"
        >
          <Sparkles className="w-4 h-4" />
          AI Suggest Tech Hubs
        </button>
      </div>

      {/* Toolbar / Filter Panel */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white p-4 rounded-2xl shadow-sm border border-border/50 flex flex-col md:flex-row justify-between items-center gap-4"
      >
        <div className="flex flex-col sm:flex-row items-end sm:items-center gap-4 w-full md:w-auto">
          <div className="w-full sm:w-64 space-y-1">
            <SearchableSelect
              options={countries.map(c => ({ label: c.name, value: c.id, iconUrl: c.flag_url }))}
              value={filterCountry}
              onChange={(val) => setFilterCountry(val)}
              placeholder="Select Country"
              className="w-full h-11"
            />
          </div>
          <button 
            onClick={handleSearch}
            className="min-h-9 py-1.5 px-4 text-sm flex items-center justify-center gap-2 bg-primary text-white font-bold rounded-xl shadow-sm shadow-primary/20 hover:bg-primary/90 transition-all active:scale-95 w-full sm:w-auto"
          >
            <Search className="w-4 h-4" />
            Search
          </button>
        </div>
        
        <div className="flex items-center gap-3 w-full md:w-auto">
          <button 
            onClick={handleReload}
            className="flex items-center justify-center gap-2 h-11 px-4 bg-secondary text-secondary-foreground text-sm font-bold rounded-xl hover:bg-black/5 transition-all w-full sm:w-auto"
            title="Reload Data"
          >
            <RotateCcw className="w-4 h-4" />
            <span className="hidden sm:inline">Reload Data</span>
          </button>
          <button 
            onClick={() => {
              setForm({ countryId: "", name: "", state: "", description: "" });
              setFormErrors({ countryId: "", name: "", description: "" });
              setShowAddModal(true);
            }}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 h-11 px-6 bg-[#00A94B] text-white text-sm font-bold rounded-xl shadow-sm shadow-[#00A94B]/20 hover:bg-[#00A94B]/90 transition-all active:scale-95"
          >
            <Plus className="w-4 h-4 shrink-0" />
            Add City
          </button>
        </div>
      </motion.div>

      {/* Data Grid */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="bg-white rounded-2xl border border-border/50 shadow-sm overflow-hidden"
      >
        {loading ? (
          <div className="p-16 flex flex-col items-center justify-center text-center gap-3">
            <Loader2 className="w-7 h-7 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground font-medium">Loading cities...</p>
          </div>
        ) : filteredData.length === 0 ? (
          <div className="p-16 flex flex-col items-center justify-center text-center">
            <div className="w-16 h-16 bg-secondary rounded-full flex items-center justify-center mb-4">
              <MapPin className="w-8 h-8 text-muted-foreground" />
            </div>
            <h3 className="text-lg font-bold text-foreground mb-2">No Data Yet</h3>
            <p className="text-muted-foreground max-w-sm">No cities found matching your criteria.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left whitespace-nowrap">
            <thead className="text-xs text-muted-foreground uppercase bg-secondary/50 border-b border-border/50">
              <tr>
                <th className="px-6 py-4 font-bold tracking-widest">City</th>
                <th className="px-6 py-4 font-bold tracking-widest w-1/2">Description</th>
                <th className="px-6 py-4 font-bold tracking-widest">Country</th>
                <th className="px-6 py-4 font-bold tracking-widest text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {filteredData.map((item) => (
                <tr key={item.id} className="hover:bg-primary/5 transition-colors group">
                  <td className="px-6 py-4 font-bold text-foreground">
                    {item.name}
                  </td>
                  <td className="px-6 py-4 text-muted-foreground truncate max-w-sm" title={item.description}>
                    {item.description}
                  </td>
                  <td className="px-6 py-4 text-muted-foreground font-medium">
                    <span className="flex items-center gap-2">
                      <img src={getCountryFlag(item.countryId)} alt="" className="w-5 h-auto rounded-[2px] shadow-sm shrink-0" />
                      {getCountryName(item.countryId)}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center justify-end gap-2">
                      <button 
                          onClick={() => {
                          setSelectedCity(item);
                          setForm({ countryId: item.countryId, name: item.name, state: item.state, description: item.description });
                          setFormErrors({ countryId: "", name: "", description: "" });
                          setShowEditModal(true);
                        }}
                        className="p-1.5 rounded-lg bg-primary/10 text-primary hover:bg-primary hover:text-white transition-colors"
                        title="Edit City"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => {
                          setSelectedCity(item);
                          setShowDeleteModal(true);
                        }}
                        className="p-1.5 rounded-lg bg-red-500/10 text-red-600 hover:bg-red-500 hover:text-white transition-colors"
                        title="Delete City"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
      </motion.div>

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
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-md bg-white rounded-2xl shadow-2xl z-[101] border border-border/50"
            >
              <div className="flex items-center justify-between p-6 border-b border-border/50">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-[#00A94B]/10 rounded-lg">
                    <MapPin className="w-5 h-5 text-[#00A94B]" />
                  </div>
                  <h3 className="text-xl font-bold font-heading text-foreground">Add City</h3>
                </div>
                <button 
                  onClick={() => setShowAddModal(false)}
                  className="p-2 rounded-xl hover:bg-secondary text-muted-foreground transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <form onSubmit={handleAddSubmit} noValidate>
                <div className="p-6 space-y-4">
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <label className="text-sm font-semibold text-foreground">Country</label>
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
                      <label className="text-sm font-semibold text-foreground">City Name</label>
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
                  </div>
                  
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <label className="text-sm font-semibold text-foreground">Description</label>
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
                </div>
                
                <div className="bg-secondary/50 px-6 py-4 flex justify-end gap-3 border-t border-border/50 rounded-b-2xl">
                  <button 
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="px-4 py-2 text-sm font-bold text-muted-foreground hover:text-foreground hover:bg-black/5 rounded-xl transition-colors"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit"
                    className="min-h-9 py-1.5 px-4 text-sm font-bold text-white bg-primary hover:bg-primary/90 rounded-xl shadow-sm transition-colors"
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
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-md bg-white rounded-2xl shadow-2xl z-[101] border border-border/50"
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
                  onClick={() => setShowEditModal(false)}
                  className="p-2 rounded-xl hover:bg-secondary text-muted-foreground transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <form onSubmit={handleEditSubmit} noValidate>
                <div className="p-6 space-y-4">
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <label className="text-sm font-semibold text-foreground">Country</label>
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
                      <label className="text-sm font-semibold text-foreground">City Name</label>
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
                  </div>
                  
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <label className="text-sm font-semibold text-foreground">Description</label>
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
                </div>
                
                <div className="bg-secondary/50 px-6 py-4 flex justify-end gap-3 border-t border-border/50 rounded-b-2xl">
                  <button 
                    type="button"
                    onClick={() => setShowEditModal(false)}
                    className="px-4 py-2 text-sm font-bold text-muted-foreground hover:text-foreground hover:bg-black/5 rounded-xl transition-colors"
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

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {showDeleteModal && selectedCity && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]"
              onClick={() => setShowDeleteModal(false)}
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-md bg-white rounded-2xl shadow-2xl z-[101] overflow-hidden border border-border/50"
            >
              <div className="p-6">
                <div className="flex items-center gap-4 mb-4">
                  <div className="w-12 h-12 rounded-full bg-destructive/10 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-6 h-6 text-destructive" />
                  </div>
                  <h3 className="text-xl font-bold font-heading text-foreground">Delete City</h3>
                </div>
                <p className="text-muted-foreground">
                  Are you sure you want to delete <span className="font-bold text-foreground">"{selectedCity.name}"</span>? This action cannot be undone.
                </p>
              </div>
              <div className="bg-secondary/50 px-6 py-4 flex justify-end gap-3 border-t border-border/50">
                <button 
                  onClick={() => setShowDeleteModal(false)}
                  className="px-4 py-2 text-sm font-bold text-muted-foreground hover:text-foreground hover:bg-black/5 rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button 
                  onClick={handleDelete}
                  className="px-4 py-2 text-sm font-bold text-white bg-destructive hover:bg-destructive/90 rounded-xl shadow-sm transition-colors"
                >
                  Yes, Delete
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <AdminTaxonomyPanel
        open={aiOpen}
        onOpenChange={setAiOpen}
        title="AI city suggestions"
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
    </div>
  );
}

