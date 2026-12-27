import ClientListPage, { countJobsByDepartment } from "../../components/ClientListPage";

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
      countUsage={countJobsByDepartment}
    />
  );
}
