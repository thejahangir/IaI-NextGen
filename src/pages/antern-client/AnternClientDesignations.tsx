import ClientListPage, { countJobsByDesignation } from "../../components/ClientListPage";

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
      countUsage={countJobsByDesignation}
    />
  );
}
