import { supabase } from "../../../lib/supabase";
import ClientListPage, { type ListItem } from "../../components/ClientListPage";

/** How many jobs are linked to each department. */
async function countJobs(items: ListItem[]) {
  const { data, error } = await supabase.from("jobs").select("department_id");
  if (error) throw error;
  const out: Record<string, number> = {};
  for (const j of data ?? []) if (j.department_id) out[j.department_id] = (out[j.department_id] ?? 0) + 1;
  for (const d of items) out[d.id] = out[d.id] ?? 0;
  return out;
}

export default function AnternClientDepartments() {
  return (
    <ClientListPage
      table="company_departments"
      title="Departments"
      intro="The teams and business units in your company."
      singular="Department"
      pluralWord="departments"
      example="Engineering"
      briefing={{
        title: "Summary of your departments",
        subtitle: "A short summary of your departments",
        scope: "antern_client_departments",
        countKey: "departmentCount",
        listKey: "departments",
      }}
      taxonomy={{ mode: "departments", title: "Department Suggestions", context: (c) => `${c} Engineering & Business Units` }}
      countUsage={countJobs}
    />
  );
}
