import ClientListPage from "../../components/ClientListPage";

export default function AnternRecruiterDomain() {
  return (
    <ClientListPage
      table="company_domains"
      title="Domains"
      intro="The industries and work areas you hire for."
      singular="Domain"
      pluralWord="domains"
      example="Healthcare"
      briefing={{
        title: "Summary of industry domains",
        subtitle: "A short summary of the industries you cover",
        scope: "antern_recruiter_domains",
        countKey: "domainCount",
        listKey: "domains",
      }}
      taxonomy={{ mode: "domains", title: "Domain Suggestions", context: () => "Technology hiring industries" }}
    />
  );
}
