import ClientListPage, { countJobsByDesignation } from "../../components/ClientListPage";

export default function AnternRecruiterDesignation() {
  return (
    <ClientListPage
      table="company_designations"
      title="Designations"
      intro="The job titles you hire for."
      singular="Designation"
      pluralWord="designations"
      example="Senior Developer"
      briefing={{
        title: "Summary of job titles",
        subtitle: "A short summary of how consistent your job titles and levels are",
        scope: "antern_recruiter_designations",
        countKey: "designationCount",
        listKey: "designations",
      }}
      taxonomy={{ mode: "designations", title: "Designation Suggestions", context: () => "Engineering, Product, QA & Architecture Roles" }}
      countUsage={countJobsByDesignation}
    />
  );
}
