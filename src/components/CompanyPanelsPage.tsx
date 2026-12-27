import { useState } from "react";
import { Mail, Phone, MapPin, Briefcase, Sparkles, UserRound, Wrench } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { fetchLookupOptions } from "../lib/portalData";
import { AdminBriefingCard, AdminTaxonomyPanel } from "./SuperAdminAIComponents";
import { PanelCheckCard } from "./HiringTeamAITools";
import ClientPeoplePage, { type PersonItem } from "./ClientPeoplePage";

const EXPERIENCE = ["0-2 Years", "3-5 Years", "5-8 Years", "8-10 Years", "10+ Years"];

/** How many interviews each panel member has taken part in. */
async function countInterviews(items: PersonItem[]) {
  const { data, error } = await supabase.from("interviews").select("panel_id, status").not("panel_id", "is", null);
  if (error) throw error;
  const done: Record<string, number> = {};
  for (const r of data ?? []) if (r.panel_id && r.status !== "cancelled") done[r.panel_id] = (done[r.panel_id] ?? 0) + 1;
  const out: Record<string, string> = {};
  for (const d of items) {
    const n = done[d.id] ?? 0;
    out[d.id] = n === 0 ? "No interviews yet" : n === 1 ? "1 interview" : `${n} interviews`;
  }
  return out;
}

const ROLE = {
  client: {
    intro: "People from your company who can join interviews.",
    scope: "antern_client_panels",
    subtitle: "A short summary of your interviewers' skills, experience levels and cities",
    context: "Technical Interview Panels",
  },
  recruiter: {
    intro: "Interviewers from the client company who can join interviews.",
    scope: "antern_recruiter_company_panels",
    subtitle: "A short summary of your interviewers by skill and city",
    context: "Technical Recruiting Panels",
  },
} as const;

/** Company Panels for the client and the Antern recruiter. */
export default function CompanyPanelsPage({ role }: { role: keyof typeof ROLE }) {
  const R = ROLE[role];
  const [ideasOpen, setIdeasOpen] = useState(false);
  const [skills, setSkills] = useState<string[]>([]);

  return (
    <ClientPeoplePage
      title="Company Panels"
      intro={R.intro}
      singular="Panel Member"
      pluralWord="panel members"
      icon={UserRound}
      table="company_panels"
      columns="id, company_id, full_name, email, phone, primary_skills, city, experience, created_at"
      fromRow={(p) => ({
        id: p.id,
        name: p.full_name || "",
        email: p.email || "",
        mobile: p.phone || "",
        primarySkills: p.primary_skills || "",
        city: p.city || "",
        experience: p.experience || "",
      })}
      toRow={(d, companyId) => ({
        company_id: companyId,
        full_name: d.name.trim(),
        email: d.email.trim(),
        phone: d.mobile.trim(),
        primary_skills: d.primarySkills,
        city: d.city,
        experience: d.experience,
      })}
      fields={[
        { key: "name", label: "Full Name", required: true, placeholder: "For example: Priya Sharma" },
        { key: "email", label: "Email", type: "email", required: true, placeholder: "name@company.com" },
        { key: "mobile", label: "Mobile", type: "tel", required: true, placeholder: "+91 98765 43210" },
        { key: "primarySkills", label: "Main Skill", type: "select", required: true },
        { key: "city", label: "City", type: "select", required: true },
        { key: "experience", label: "Experience", type: "select", options: EXPERIENCE, required: true },
      ]}
      nameKey="name"
      subKey="primarySkills"
      searchKeys={["name", "email", "primarySkills"]}
      searchHint="Search by name, email or skill"
      filters={[
        { key: "primarySkills", label: "Skills" },
        { key: "city", label: "Cities" },
      ]}
      lines={(d) => [
        { icon: Mail, text: d.email },
        { icon: Phone, text: d.mobile },
        { icon: MapPin, text: d.city },
        { icon: Briefcase, text: d.experience },
      ]}
      tableCols={[
        { label: "Email", value: (d) => d.email },
        { label: "Main Skill", value: (d) => d.primarySkills },
        { label: "City", value: (d) => d.city },
        { label: "Experience", value: (d) => d.experience },
      ]}
      loadOptions={async () => {
        const l = await fetchLookupOptions();
        const s = l.skills.map((x) => x.name);
        setSkills(s);
        return { primarySkills: s, city: l.cities.map((x) => x.name) };
      }}
      loadStats={countInterviews}
      helpers={(items, companyName, loading) => (
        <>
          <AdminBriefingCard
            title="Summary of your interviewers"
            subtitle={R.subtitle}
            scope={R.scope}
            summaryData={{
              companyName,
              totalPanelists: items.length,
              loading,
              skillsCovered: Array.from(new Set(items.map((p) => p.primarySkills).filter(Boolean))),
              citiesCovered: Array.from(new Set(items.map((p) => p.city).filter(Boolean))),
              // No names or contact details: only skill, city and experience.
              panelists: items.slice(0, 20).map((p) => ({ skill: p.primarySkills, city: p.city, exp: p.experience })),
            }}
          />
          <PanelCheckCard />
        </>
      )}
      headerActions={(openAdd) => (
        <>
          <button
            onClick={() => setIdeasOpen(true)}
            className="min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 rounded-xl bg-purple-50 text-purple-700 hover:bg-purple-100 border border-purple-200 font-bold transition-colors"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            Ideas for Interviewers
          </button>
          <AdminTaxonomyPanel
            open={ideasOpen}
            onOpenChange={setIdeasOpen}
            title="Ideas for Interviewers and Scoring"
            mode="interview_rounds"
            contextLabel={skills[0] || R.context}
            existingItems={skills}
            acceptLabel="Fill in the Form"
            onAcceptItem={() => {
              setIdeasOpen(false);
              openAdd({ experience: "5-8 Years" });
            }}
          />
        </>
      )}
    />
  );
}
