import ClientListPage from "../../components/ClientListPage";

export default function AnternClientDomain() {
  return (
    <ClientListPage
      table="company_domains"
      title="Domain"
      intro="The industries and work areas your company hires for."
      singular="Domain"
      pluralWord="domains"
      example="Healthcare"
      briefing={{
        title: "Summary of industry domains",
        subtitle: "A short summary of your industries and what interviews should focus on",
        scope: "antern_client_domains",
        countKey: "domainCount",
        listKey: "domains",
      }}
      taxonomy={{ mode: "domains", title: "Domain Suggestions", context: (c) => `${c} industries` }}
    />
  );
}
