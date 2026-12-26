import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  Search,
  Plus,
  Pencil,
  X,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Inbox,
  Loader2,
  LayoutGrid,
  List,
  ChevronLeft,
  ChevronRight,
  type LucideIcon,
} from "lucide-react";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../lib/auth";
import { resolveClientCompany } from "../lib/portalData";
import { SearchableSelect } from "./SearchableSelect";
import SidePanel from "./SidePanel";
import { HelperGroup } from "./AccountManagerAITools";
import { useUndoDelete, ConfirmDeleteButton } from "./UndoDelete";

export type PersonItem = { id: string } & Record<string, string>;
export type PersonField = {
  key: string;
  label: string;
  type?: "text" | "email" | "tel" | "date" | "select";
  /** Fixed choices; leave out to use the ones loadOptions gives. */
  options?: string[];
  required?: boolean;
  placeholder?: string;
};
export type Chip = { text: string; tone: "green" | "amber" | "rose" | "slate" | "blue" };

const CHIP_TONES: Record<Chip["tone"], string> = {
  green: "bg-emerald-50 text-emerald-700 border-emerald-200",
  amber: "bg-amber-50 text-amber-800 border-amber-200",
  rose: "bg-rose-50 text-rose-700 border-rose-200",
  slate: "bg-slate-100 text-slate-900 border-slate-200",
  blue: "bg-blue-50 text-brand-strong border-blue-200",
};

export interface ClientPeoplePageProps {
  title: string;
  intro: string;
  singular: string;
  pluralWord: string;
  icon: LucideIcon;
  table: string;
  columns: string;
  fromRow: (row: any) => PersonItem;
  toRow: (d: PersonItem, companyId: string | null) => Record<string, unknown>;
  fields: PersonField[];
  nameKey: string;
  subKey?: string;
  searchKeys: string[];
  searchHint: string;
  filters?: { key: string; label: string }[];
  lines: (d: PersonItem) => { icon: LucideIcon; text: string }[];
  tableCols: { label: string; value: (d: PersonItem) => string }[];
  chip?: (d: PersonItem) => Chip | null;
  loadOptions?: () => Promise<Record<string, string[]>>;
  /** A short line per item, such as "4 interviews". */
  loadStats?: (items: PersonItem[]) => Promise<Record<string, string>>;
  validate?: (d: PersonItem) => Record<string, string>;
  helpers?: (items: PersonItem[], companyName: string, loading: boolean) => ReactNode;
  headerActions?: (openAdd: (prefill?: Partial<PersonItem>) => void) => ReactNode;
}

const EMAIL = /^\S+@\S+\.\S+$/;

/** One page for a client's lists of people: interview panel, team members and vendors. */
export default function ClientPeoplePage(p: ClientPeoplePageProps) {
  const { user } = useAuth();
  const [items, setItems] = useState<PersonItem[]>([]);
  const [options, setOptions] = useState<Record<string, string[]>>({});
  const [stats, setStats] = useState<Record<string, string>>({});
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [companyName, setCompanyName] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterVals, setFilterVals] = useState<Record<string, string>>({});
  const [viewMode, setViewMode] = useState<"card" | "table">("card");
  const [page, setPage] = useState(1);
  const perPage = 12;
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<PersonItem>({ id: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const showError = useCallback((text: string) => setBanner({ type: "error", text }), []);
  const del = useUndoDelete(showError);

  const load = async () => {
    setIsLoading(true);
    try {
      const [ctx, res, opts] = await Promise.all([
        resolveClientCompany(user?.id),
        supabase.from(p.table).select(p.columns).order("created_at", { ascending: false }),
        p.loadOptions ? p.loadOptions().catch(() => ({})) : Promise.resolve({}),
      ]);
      if (res.error) throw res.error;
      setCompanyId(ctx.companyId);
      setCompanyName(ctx.companyName || "");
      const rows = (res.data ?? []).map(p.fromRow);
      setItems(rows);
      setOptions(opts);
      if (p.loadStats) setStats(await p.loadStats(rows).catch(() => ({})));
    } catch (err: any) {
      showError(err?.message || `Could not load your ${p.pluralWord}. Please try again.`);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  useEffect(() => setPage(1), [searchTerm, filterVals]);

  const live = useMemo(() => items.filter((d) => !del.isHidden(d.id)), [items, del]);
  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return live.filter(
      (d) =>
        (!q || p.searchKeys.some((k) => (d[k] || "").toLowerCase().includes(q))) &&
        Object.entries(filterVals).every(([k, v]) => !v || d[k] === v)
    );
  }, [live, searchTerm, filterVals, p.searchKeys]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  const shown = filtered.slice((page - 1) * perPage, page * perPage);
  const hasFilters = Boolean(searchTerm || Object.values(filterVals).some(Boolean));
  const clearFilters = () => {
    setSearchTerm("");
    setFilterVals({});
  };

  const blank = (): PersonItem => {
    const d: PersonItem = { id: "" };
    p.fields.forEach((f) => (d[f.key] = ""));
    return d;
  };
  const openAdd = (prefill?: Partial<PersonItem>) => {
    setDraft({ ...blank(), ...(prefill as Record<string, string>), id: "" });
    setErrors({});
    setFormOpen(true);
  };
  const openEdit = (d: PersonItem) => {
    setDraft({ ...d });
    setErrors({});
    setFormOpen(true);
  };

  const check = (d: PersonItem) => {
    const e: Record<string, string> = {};
    p.fields.forEach((f) => {
      const v = (d[f.key] || "").trim();
      if (f.required && !v) e[f.key] = `Fill in ${f.label.toLowerCase()}.`;
      else if (f.type === "email" && v && !EMAIL.test(v)) e[f.key] = "This email does not look right.";
      else if (f.type === "email" && v && items.some((x) => x.id !== d.id && !del.isHidden(x.id) && (x[f.key] || "").toLowerCase() === v.toLowerCase()))
        e[f.key] = "Someone on this list already uses this email.";
    });
    return { ...e, ...(p.validate ? p.validate(d) : {}) };
  };

  const save = async (again: boolean) => {
    const e = check(draft);
    setErrors(e);
    if (Object.keys(e).length) return;
    setIsSaving(true);
    const payload = p.toRow(draft, companyId);
    const name = draft[p.nameKey];
    const { error } = draft.id ? await supabase.from(p.table).update(payload).eq("id", draft.id) : await supabase.from(p.table).insert(payload);
    setIsSaving(false);
    if (error) {
      setErrors({ _form: "Could not save. Please check the details and try again." });
      return;
    }
    setBanner({ type: "success", text: draft.id ? `Saved ${name}.` : `Added ${name}.` });
    await load();
    if (again && !draft.id) {
      setDraft(blank());
      setErrors({});
    } else {
      setFormOpen(false);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void save(false);
  };

  const removeItem = (d: PersonItem) =>
    del.remove(d.id, d[p.nameKey], async () => {
      const { error } = await supabase.from(p.table).delete().eq("id", d.id);
      if (error) return false;
      setItems((list) => list.filter((x) => x.id !== d.id));
      return true;
    });

  const filterOptions = (key: string): string[] => Array.from(new Set<string>(live.map((d) => d[key]).filter(Boolean))).sort();
  const optionsFor = (f: PersonField) => (f.options ?? options[f.key] ?? []).map((o) => ({ value: o, label: o }));
  const inputCls =
    "w-full bg-white border rounded-xl px-3 h-9 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary";
  const Icon = p.icon;

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">{p.title}</h1>
          <p className="text-slate-900 mt-1 text-sm">{p.intro}</p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          {p.headerActions?.(openAdd)}
          <button
            onClick={() => openAdd()}
            className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 bg-primary text-white font-bold rounded-xl hover:bg-primary/90 transition-colors"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Add {p.singular}
          </button>
        </div>
      </div>

      {banner && (
        <div
          role={banner.type === "error" ? "alert" : "status"}
          className={`px-4 py-3 rounded-2xl border text-sm font-semibold flex items-center justify-between gap-3 ${
            banner.type === "success" ? "bg-emerald-50 border-emerald-200 text-emerald-700" : "bg-rose-50 border-rose-200 text-rose-700"
          }`}
        >
          <span className="flex items-center gap-2">
            {banner.type === "success" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            {banner.text}
          </span>
          <button onClick={() => setBanner(null)} className="p-1 hover:opacity-70" aria-label="Close Message">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {p.helpers && <HelperGroup>{p.helpers(live, companyName, isLoading)}</HelperGroup>}

      {/* Toolbar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap gap-3 items-center">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-900" aria-hidden="true" />
          <input
            type="search"
            aria-label={`Search ${p.title}`}
            placeholder={p.searchHint}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9 pr-4 h-9 w-full bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
          />
        </div>
        {(p.filters ?? []).map((f) => (
          <div key={f.key} className="w-full sm:w-48">
            <SearchableSelect
              value={filterVals[f.key] || ""}
              onChange={(v) => setFilterVals((cur) => ({ ...cur, [f.key]: v }))}
              placeholder={`All ${f.label}`}
              options={[{ value: "", label: `All ${f.label}` }, ...filterOptions(f.key).map((o) => ({ value: o, label: o }))]}
              className="h-9"
            />
          </div>
        ))}
        <p className="text-sm text-slate-900 font-bold" aria-live="polite">
          {isLoading ? "Loading..." : `${filtered.length} ${filtered.length === 1 ? p.singular : `${p.singular}s`}`}
        </p>
        <div className="flex items-center gap-2 ml-auto">
          {hasFilters && (
            <button onClick={clearFilters} className="min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold bg-white border border-slate-200 text-slate-900 hover:bg-slate-50">
              Clear Filters
            </button>
          )}
          <div className="flex bg-slate-100 p-1 rounded-xl" role="group" aria-label="View">
            <button
              onClick={() => setViewMode("card")}
              aria-pressed={viewMode === "card"}
              aria-label="Card View"
              title="Card View"
              className={`w-7 h-7 rounded-lg flex items-center justify-center ${viewMode === "card" ? "bg-white text-primary shadow-sm" : "text-slate-900"}`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode("table")}
              aria-pressed={viewMode === "table"}
              aria-label="List View"
              title="List View"
              className={`w-7 h-7 rounded-lg flex items-center justify-center ${viewMode === "table" ? "bg-white text-primary shadow-sm" : "text-slate-900"}`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
          <button
            onClick={() => void load()}
            className="w-9 h-9 flex items-center justify-center bg-slate-100 text-slate-900 hover:bg-slate-200 rounded-xl transition-colors"
            title="Reload"
            aria-label="Reload"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="py-10 px-6 text-center bg-white rounded-2xl border border-slate-200">
          {isLoading ? (
            <p className="text-sm text-slate-900 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-primary" /> Loading...
            </p>
          ) : (
            <>
              <Inbox className="w-9 h-9 mx-auto text-slate-400" aria-hidden="true" />
              <p className="mt-3 font-bold text-slate-900">{live.length === 0 ? `No ${p.pluralWord} yet` : `No ${p.pluralWord} match these filters`}</p>
              <p className="text-sm text-slate-900 mt-1">{live.length === 0 ? "Add your first one to get started." : "Try another word or clear the filters."}</p>
              {live.length === 0 ? (
                <button onClick={() => openAdd()} className="mt-4 min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 rounded-xl font-bold bg-primary text-white hover:bg-primary/90">
                  <Plus className="w-4 h-4" aria-hidden="true" /> Add {p.singular}
                </button>
              ) : (
                <button onClick={clearFilters} className="mt-4 min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold bg-white border border-slate-200 text-slate-900 hover:bg-slate-50">
                  Clear Filters
                </button>
              )}
            </>
          )}
        </div>
      ) : viewMode === "table" ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-slate-900 font-bold border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Name</th>
                {p.tableCols.map((c) => (
                  <th key={c.label} className="px-4 py-3">
                    {c.label}
                  </th>
                ))}
                {p.chip && <th className="px-4 py-3">Status</th>}
                {p.loadStats && <th className="px-4 py-3">Activity</th>}
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shown.map((d) => {
                const chip = p.chip?.(d);
                return (
                  <tr key={d.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-bold text-slate-900 max-w-[220px] truncate">{d[p.nameKey]}</td>
                    {p.tableCols.map((c) => (
                      <td key={c.label} className="px-4 py-3 text-slate-900 max-w-[220px] truncate">
                        {c.value(d) || "—"}
                      </td>
                    ))}
                    {p.chip && <td className="px-4 py-3">{chip && <span className={`px-2 py-0.5 rounded-lg text-xs font-bold border ${CHIP_TONES[chip.tone]}`}>{chip.text}</span>}</td>}
                    {p.loadStats && <td className="px-4 py-3 text-slate-900 whitespace-nowrap">{stats[d.id] || "—"}</td>}
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" onClick={() => openEdit(d)} aria-label={`Edit ${d[p.nameKey]}`} title="Edit" className="w-9 h-9 inline-flex items-center justify-center rounded-xl text-brand-strong hover:bg-blue-50">
                          <Pencil className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <ConfirmDeleteButton label={d[p.nameKey]} onConfirm={() => removeItem(d)} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <ul aria-label={p.title} className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {shown.map((d) => {
            const chip = p.chip?.(d);
            return (
              <li key={d.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow flex flex-col">
                <div className="p-5 flex-1 space-y-3">
                  <div className="flex items-start gap-3">
                    <span className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-bold text-slate-900 truncate" title={d[p.nameKey]}>
                        {d[p.nameKey]}
                      </h3>
                      {p.subKey && d[p.subKey] && <p className="text-sm text-slate-900 truncate">{d[p.subKey]}</p>}
                    </div>
                    {chip && <span className={`shrink-0 px-2 py-0.5 rounded-lg text-xs font-bold border ${CHIP_TONES[chip.tone]}`}>{chip.text}</span>}
                  </div>
                  <ul className="space-y-1.5 text-sm text-slate-900">
                    {p
                      .lines(d)
                      .filter((l) => l.text)
                      .map((l, n) => (
                        <li key={n} className="flex items-center gap-2 min-w-0">
                          <l.icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span className="truncate">{l.text}</span>
                        </li>
                      ))}
                  </ul>
                </div>
                <div className="px-5 py-3 border-t border-slate-100 flex items-center gap-2">
                  <p className="flex-1 text-xs font-bold text-slate-900 truncate">{p.loadStats ? stats[d.id] || "" : ""}</p>
                  <button
                    type="button"
                    onClick={() => openEdit(d)}
                    aria-label={`Edit ${d[p.nameKey]}`}
                    className="min-h-7 py-1 px-3 text-xs inline-flex items-center gap-1 rounded-xl font-bold bg-blue-50 text-brand-strong hover:bg-blue-100"
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" /> Edit
                  </button>
                  <ConfirmDeleteButton small label={d[p.nameKey]} onConfirm={() => removeItem(d)} />
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {totalPages > 1 && filtered.length > 0 && (
        <nav aria-label="Pages" className="flex items-center justify-center sm:justify-between gap-3 bg-white px-4 py-3 rounded-2xl border border-slate-200 shadow-sm">
          <p className="hidden sm:block text-sm text-slate-900">
            Showing <span className="font-bold">{(page - 1) * perPage + 1}</span> to <span className="font-bold">{Math.min(page * perPage, filtered.length)}</span> of{" "}
            <span className="font-bold">{filtered.length}</span>
          </p>
          <div className="flex items-center gap-2">
            <button onClick={() => setPage((x) => Math.max(1, x - 1))} disabled={page === 1} className="min-h-9 py-1.5 px-3 text-sm inline-flex items-center gap-1 rounded-xl font-bold border border-slate-200 text-slate-900 hover:bg-slate-50 disabled:opacity-50">
              <ChevronLeft className="w-4 h-4" aria-hidden="true" /> Previous
            </button>
            <span className="text-sm font-bold text-slate-900 whitespace-nowrap">
              {page} / {totalPages}
            </span>
            <button onClick={() => setPage((x) => Math.min(totalPages, x + 1))} disabled={page === totalPages} className="min-h-9 py-1.5 px-3 text-sm inline-flex items-center gap-1 rounded-xl font-bold border border-slate-200 text-slate-900 hover:bg-slate-50 disabled:opacity-50">
              Next <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </nav>
      )}

      {del.toast}

      <SidePanel open={formOpen} onOpenChange={setFormOpen} title={draft.id ? `Edit ${p.singular}` : `Add ${p.singular}`} icon={draft.id ? Pencil : Plus}>
        <form onSubmit={onSubmit} noValidate className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            {p.fields.map((f) => {
              const id = `pf-${f.key}`;
              const err = errors[f.key];
              return (
                <div key={f.key}>
                  <label htmlFor={id} className="block text-sm font-bold text-slate-900 mb-1.5">
                    {f.label}
                    {!f.required && <span className="font-normal"> (Optional)</span>}
                  </label>
                  {f.type === "select" ? (
                    <SearchableSelect
                      value={draft[f.key] || ""}
                      onChange={(v) => {
                        setDraft((cur) => ({ ...cur, [f.key]: v }));
                        setErrors((cur) => ({ ...cur, [f.key]: "" }));
                      }}
                      placeholder={f.placeholder || `Choose ${f.label.toLowerCase()}`}
                      options={optionsFor(f)}
                      className="h-9"
                    />
                  ) : (
                    <input
                      id={id}
                      type={f.type || "text"}
                      value={draft[f.key] || ""}
                      onChange={(e) => {
                        const v = e.target.value;
                        setDraft((cur) => ({ ...cur, [f.key]: v }));
                        setErrors((cur) => ({ ...cur, [f.key]: "" }));
                      }}
                      placeholder={f.placeholder}
                      aria-invalid={Boolean(err)}
                      aria-describedby={err ? `${id}-err` : undefined}
                      className={`${inputCls} ${err ? "border-rose-300" : "border-slate-200"}`}
                    />
                  )}
                  {err && (
                    <p id={`${id}-err`} className="text-xs font-semibold text-rose-600 mt-1">
                      {err}
                    </p>
                  )}
                </div>
              );
            })}
            {errors._form && (
              <p className="text-sm font-semibold text-rose-600" role="alert">
                {errors._form}
              </p>
            )}
          </div>
          <div className="p-4 border-t border-slate-100 flex flex-wrap gap-2 justify-end">
            <button type="button" onClick={() => setFormOpen(false)} className="min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold bg-white border border-slate-200 text-slate-900 hover:bg-slate-50">
              Cancel
            </button>
            {!draft.id && (
              <button type="button" disabled={isSaving} onClick={() => void save(true)} className="min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold bg-white border border-slate-200 text-slate-900 hover:bg-slate-50 disabled:opacity-60">
                Save and Add Another
              </button>
            )}
            <button type="submit" disabled={isSaving} className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 rounded-xl font-bold bg-primary text-white hover:bg-primary/90 disabled:opacity-60">
              {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
              {draft.id ? "Save Changes" : "Save"}
            </button>
          </div>
        </form>
      </SidePanel>
    </div>
  );
}
