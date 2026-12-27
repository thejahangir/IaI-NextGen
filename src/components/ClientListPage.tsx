import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Search, Plus, Pencil, X, RefreshCw, Sparkles, AlertCircle, CheckCircle2, Inbox, Loader2 } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../lib/auth";
import { resolveClientCompany } from "../lib/portalData";
import { AdminBriefingCard, AdminTaxonomyPanel } from "./SuperAdminAIComponents";
import { useUndoDelete, ConfirmDeleteButton } from "./UndoDelete";

import { HelperGroup } from "./AccountManagerAITools";
export type ListItem = { id: string; name: string; description: string };

/** How many jobs are linked to each department. */
export async function countJobsByDepartment(items: ListItem[]) {
  const { data, error } = await supabase.from("jobs").select("department_id");
  if (error) throw error;
  const out: Record<string, number> = {};
  for (const j of data ?? []) if (j.department_id) out[j.department_id] = (out[j.department_id] ?? 0) + 1;
  for (const d of items) out[d.id] = out[d.id] ?? 0;
  return out;
}

/** How many jobs use each job title, matched by name. */
export async function countJobsByDesignation(items: ListItem[]) {
  const { data, error } = await supabase.from("jobs").select("title, internal");
  if (error) throw error;
  const byName: Record<string, number> = {};
  for (const j of data ?? []) {
    const name = String((j as any).internal?.designation || "").trim().toLowerCase();
    if (name) byName[name] = (byName[name] ?? 0) + 1;
  }
  const out: Record<string, number> = {};
  for (const d of items) out[d.id] = byName[d.name.trim().toLowerCase()] ?? 0;
  return out;
}

export interface ClientListPageProps {
  table: "company_departments" | "company_designations" | "company_domains";
  title: string;
  intro: string;
  /** "Department", used in buttons and messages. */
  singular: string;
  /** "departments", used in sentences. */
  pluralWord: string;
  example: string;
  briefing: { title: string; subtitle: string; scope: string; countKey: string; listKey: string };
  taxonomy: { mode: "departments" | "designations" | "domains"; title: string; context: (companyName: string) => string };
  /** How many jobs use each item, by item id. Leave out when jobs are not linked. */
  countUsage?: (items: ListItem[]) => Promise<Record<string, number>>;
}

type Draft = { name: string; description: string };
const EMPTY: Draft = { name: "", description: "" };

/** One page for a client's simple lists: departments, job titles and industries. */
export default function ClientListPage({ table, title, intro, singular, pluralWord, example, briefing, taxonomy, countUsage }: ClientListPageProps) {
  const { user } = useAuth();
  const [items, setItems] = useState<ListItem[]>([]);
  const [usage, setUsage] = useState<Record<string, number> | null>(null);
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [companyName, setCompanyName] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [adding, setAdding] = useState(false);
  const [addDraft, setAddDraft] = useState<Draft>(EMPTY);
  const [editId, setEditId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<Draft>(EMPTY);
  const [error, setError] = useState("");

  const showError = useCallback((text: string) => setBanner({ type: "error", text }), []);
  const del = useUndoDelete(showError);

  const load = async () => {
    setIsLoading(true);
    try {
      const [ctx, res] = await Promise.all([
        resolveClientCompany(user?.id),
        supabase.from(table).select("id, name, description").order("name", { ascending: true }),
      ]);
      if (res.error) throw res.error;
      setCompanyId(ctx.companyId);
      setCompanyName(ctx.companyName || "");
      const rows: ListItem[] = (res.data ?? []).map((r: any) => ({ id: r.id, name: r.name, description: r.description || "" }));
      setItems(rows);
      if (countUsage) setUsage(await countUsage(rows).catch(() => null));
    } catch (err: any) {
      showError(err?.message || `Could not load your ${pluralWord}. Please try again.`);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const visible = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return items.filter((d) => !del.isHidden(d.id) && (!q || d.name.toLowerCase().includes(q) || d.description.toLowerCase().includes(q)));
  }, [items, searchTerm, del]);

  const nameTaken = (name: string, exceptId?: string) =>
    items.some((d) => d.id !== exceptId && !del.isHidden(d.id) && d.name.trim().toLowerCase() === name.trim().toLowerCase());

  const saveNew = async (again: boolean) => {
    const name = addDraft.name.trim();
    if (!name) return setError(`Write the ${singular.toLowerCase()} name.`);
    if (nameTaken(name)) return setError(`You already have "${name}".`);
    setIsSaving(true);
    const { data, error: err } = await supabase
      .from(table)
      .insert({ company_id: companyId, name, description: addDraft.description.trim() })
      .select("id, name, description")
      .single();
    setIsSaving(false);
    if (err || !data) return setError(`Could not save. Please try again.`);
    setItems((list) => [...list, { id: data.id, name: data.name, description: data.description || "" }].sort((a, b) => a.name.localeCompare(b.name)));
    setBanner({ type: "success", text: `Added ${name}.` });
    setAddDraft(EMPTY);
    setError("");
    if (!again) setAdding(false);
  };

  const saveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editId) return;
    const name = editDraft.name.trim();
    if (!name) return setError(`Write the ${singular.toLowerCase()} name.`);
    if (nameTaken(name, editId)) return setError(`You already have "${name}".`);
    setIsSaving(true);
    const { error: err } = await supabase.from(table).update({ name, description: editDraft.description.trim() }).eq("id", editId);
    setIsSaving(false);
    if (err) return setError("Could not save. Please try again.");
    setItems((list) => list.map((d) => (d.id === editId ? { ...d, name, description: editDraft.description.trim() } : d)));
    setBanner({ type: "success", text: `Saved ${name}.` });
    setEditId(null);
    setError("");
  };

  const startEdit = (d: ListItem) => {
    setAdding(false);
    setEditId(d.id);
    setEditDraft({ name: d.name, description: d.description });
    setError("");
  };

  const removeItem = (d: ListItem) =>
    del.remove(d.id, d.name, async () => {
      const { error: err } = await supabase.from(table).delete().eq("id", d.id);
      if (err) return false;
      setItems((list) => list.filter((x) => x.id !== d.id));
      return true;
    });

  const inputCls =
    "w-full bg-white border border-slate-200 rounded-xl px-3 h-9 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary";

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-heading text-foreground">{title}</h1>
          <p className="text-slate-900 mt-1 text-sm">
            {intro}
            {!isLoading && ` You have ${items.filter((d) => !del.isHidden(d.id)).length}.`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            onClick={() => setAiOpen(true)}
            className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 rounded-xl bg-purple-50 text-purple-700 hover:bg-purple-100 border border-purple-200 font-bold transition-colors"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            Suggest {singular}s
          </button>
          <button
            onClick={() => {
              setAdding(true);
              setEditId(null);
              setError("");
            }}
            className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 bg-primary text-white font-bold rounded-xl hover:bg-primary/90 transition-colors"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Add {singular}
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

      <HelperGroup>
        <AdminBriefingCard
          title={briefing.title}
          subtitle={briefing.subtitle}
          scope={briefing.scope}
          summaryData={{
            companyName,
            [briefing.countKey]: items.length,
            loading: isLoading,
            [briefing.listKey]: items.map((d) => d.name),
          }}
        />
      </HelperGroup>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 flex flex-wrap gap-3 items-center border-b border-slate-100">
          <div className="relative w-full sm:w-80">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-900" aria-hidden="true" />
            <input
              type="search"
              aria-label={`Search ${title}`}
              placeholder={`Search ${pluralWord}`}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-4 h-9 w-full bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
            />
          </div>
          <button
            onClick={() => {
              setSearchTerm("");
              void load();
            }}
            className="w-9 h-9 ml-auto flex items-center justify-center bg-slate-100 text-slate-900 hover:bg-slate-200 rounded-xl transition-colors"
            title="Reload"
            aria-label="Reload"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
          </button>
        </div>

        {adding && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void saveNew(false);
            }}
            className="p-4 bg-blue-50/40 border-b border-slate-100 grid gap-3 md:grid-cols-[1fr_2fr_auto] items-start"
            aria-label={`Add ${singular}`}
          >
            <div>
              <label htmlFor="new-name" className="block text-xs font-bold text-slate-900 mb-1">
                Name
              </label>
              <input
                id="new-name"
                autoFocus
                value={addDraft.name}
                onChange={(e) => {
                  setAddDraft({ ...addDraft, name: e.target.value });
                  setError("");
                }}
                placeholder={`For example: ${example}`}
                aria-invalid={Boolean(error)}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="new-desc" className="block text-xs font-bold text-slate-900 mb-1">
                Description (Optional)
              </label>
              <input
                id="new-desc"
                value={addDraft.description}
                onChange={(e) => setAddDraft({ ...addDraft, description: e.target.value })}
                placeholder="One line about it"
                className={inputCls}
              />
            </div>
            <div className="flex flex-wrap gap-2 md:pt-5">
              <button type="submit" disabled={isSaving} className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 rounded-xl font-bold bg-primary text-white hover:bg-primary/90 disabled:opacity-60">
                {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                Save
              </button>
              <button type="button" disabled={isSaving} onClick={() => void saveNew(true)} className="min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold bg-white border border-slate-200 text-slate-900 hover:bg-slate-50 disabled:opacity-60">
                Save and Add Another
              </button>
              <button
                type="button"
                onClick={() => {
                  setAdding(false);
                  setAddDraft(EMPTY);
                  setError("");
                }}
                className="min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold text-slate-900 hover:bg-slate-100"
              >
                Cancel
              </button>
            </div>
            {error && (
              <p className="md:col-span-3 text-xs font-semibold text-rose-600" role="alert">
                {error}
              </p>
            )}
          </form>
        )}

        {visible.length === 0 ? (
          <div className="py-10 px-6 text-center">
            {isLoading ? (
              <p className="text-sm text-slate-900 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-primary" /> Loading...
              </p>
            ) : (
              <>
                <Inbox className="w-9 h-9 mx-auto text-slate-400" aria-hidden="true" />
                <p className="mt-3 font-bold text-slate-900">{items.length === 0 ? `No ${pluralWord} yet` : `No ${pluralWord} match "${searchTerm}"`}</p>
                <p className="text-sm text-slate-900 mt-1">
                  {items.length === 0 ? `Add your first one, or let us suggest some for you.` : "Try another word."}
                </p>
                {items.length === 0 ? (
                  <button onClick={() => setAdding(true)} className="mt-4 min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 rounded-xl font-bold bg-primary text-white hover:bg-primary/90">
                    <Plus className="w-4 h-4" aria-hidden="true" /> Add {singular}
                  </button>
                ) : (
                  <button onClick={() => setSearchTerm("")} className="mt-4 min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold bg-white border border-slate-200 text-slate-900 hover:bg-slate-50">
                    Clear Search
                  </button>
                )}
              </>
            )}
          </div>
        ) : (
          <ul aria-label={title} className="divide-y divide-slate-100">
            {visible.map((d) =>
              editId === d.id ? (
                <li key={d.id} className="p-4 bg-blue-50/40">
                  <form onSubmit={saveEdit} className="grid gap-3 md:grid-cols-[1fr_2fr_auto] items-start" aria-label={`Edit ${d.name}`}>
                    <input
                      autoFocus
                      aria-label="Name"
                      value={editDraft.name}
                      onChange={(e) => {
                        setEditDraft({ ...editDraft, name: e.target.value });
                        setError("");
                      }}
                      className={inputCls}
                    />
                    <input aria-label="Description" value={editDraft.description} onChange={(e) => setEditDraft({ ...editDraft, description: e.target.value })} placeholder="One line about it" className={inputCls} />
                    <div className="flex gap-2">
                      <button type="submit" disabled={isSaving} className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 rounded-xl font-bold bg-primary text-white hover:bg-primary/90 disabled:opacity-60">
                        {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                        Save
                      </button>
                      <button type="button" onClick={() => setEditId(null)} className="min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold text-slate-900 hover:bg-slate-100">
                        Cancel
                      </button>
                    </div>
                    {error && (
                      <p className="md:col-span-3 text-xs font-semibold text-rose-600" role="alert">
                        {error}
                      </p>
                    )}
                  </form>
                </li>
              ) : (
                <li key={d.id} className="px-4 py-3 flex items-center gap-4 hover:bg-slate-50/70">
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-slate-900 truncate">{d.name}</p>
                    {d.description ? <p className="text-sm text-slate-900 line-clamp-2">{d.description}</p> : <p className="text-sm text-slate-500">No description</p>}
                  </div>
                  {usage && (
                    <span className="shrink-0 text-xs font-bold px-2 py-1 rounded-lg bg-slate-100 text-slate-900">
                      {usage[d.id] ? `${usage[d.id]} ${usage[d.id] === 1 ? "Job" : "Jobs"}` : "No Jobs"}
                    </span>
                  )}
                  <div className="flex items-center gap-1 shrink-0">
                    <button type="button" onClick={() => startEdit(d)} aria-label={`Edit ${d.name}`} title="Edit" className="w-9 h-9 inline-flex items-center justify-center rounded-xl text-brand-strong hover:bg-blue-50 transition-colors">
                      <Pencil className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <ConfirmDeleteButton label={d.name} onConfirm={() => removeItem(d)} />
                  </div>
                </li>
              )
            )}
          </ul>
        )}
      </div>

      {del.toast}

      <AdminTaxonomyPanel
        open={aiOpen}
        onOpenChange={setAiOpen}
        title={taxonomy.title}
        mode={taxonomy.mode}
        contextLabel={taxonomy.context(companyName || "Client")}
        existingItems={items.map((d) => d.name)}
        acceptLabel={`Add ${singular}`}
        onAcceptItem={async (item) => {
          const { error: err } = await supabase.from(table).insert({ company_id: companyId, name: item.title, description: item.description });
          if (err) return false;
          await load();
          setBanner({ type: "success", text: `Added ${item.title}.` });
        }}
      />
    </div>
  );
}
