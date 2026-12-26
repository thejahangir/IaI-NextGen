import { supabase } from "../../../lib/supabase";
import ClientListPage, { type ListItem } from "../../components/ClientListPage";

/** How many jobs use each job title, matched by name. */
async function countJobs(items: ListItem[]) {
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

export default function AnternClientDesignations() {
  return (
    <ClientListPage
      table="company_designations"
      title="Designations"
      intro="The job titles used in your company."
      singular="Designation"
      pluralWord="designations"
      example="Senior Developer"
      briefing={{
        title: "Summary of job titles",
        subtitle: "A short summary of how clear and consistent your job titles are",
        scope: "antern_client_designations",
        countKey: "designationCount",
        listKey: "designations",
      }}
      taxonomy={{ mode: "designations", title: "Designation Suggestions", context: (c) => `${c} Engineering & Product Roles` }}
      countUsage={countJobs}
    />
  );
}
