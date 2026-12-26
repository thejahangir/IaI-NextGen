import { Mail, Phone, CalendarRange, Building2 } from "lucide-react";
import { supabase } from "../../../lib/supabase";
import { AdminBriefingCard } from "../../components/SuperAdminAIComponents";
import { AgencyScoreCard } from "../../components/HiringTeamAITools";
import ClientPeoplePage, { type PersonItem, type Chip } from "../../components/ClientPeoplePage";

const DAY = 86400000;
const today = () => {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
};
const dayOf = (s: string) => (s ? new Date(`${s}T00:00:00`).getTime() : NaN);
const niceDate = (s: string) =>
  s ? new Date(`${s}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "";

/** Contract state, from the start and end dates. */
function contractChip(d: PersonItem): Chip | null {
  const start = dayOf(d.startDate);
  const end = dayOf(d.endDate);
  const t = today();
  if (Number.isNaN(end)) return null;
  if (end < t) return { text: "Contract Ended", tone: "rose" };
  if (!Number.isNaN(start) && start > t) return { text: "Starts Soon", tone: "slate" };
  if (end - t <= 30 * DAY) return { text: "Ends Soon", tone: "amber" };
  return { text: "Active", tone: "green" };
}

/** Candidates each vendor has sent, and how many were selected. */
async function countCandidates(items: PersonItem[]) {
  const { data, error } = await supabase.from("candidates").select("vendor_id, status").not("vendor_id", "is", null);
  if (error) throw error;
  const sent: Record<string, number> = {};
  const picked: Record<string, number> = {};
  for (const c of data ?? []) {
    if (!c.vendor_id) continue;
    sent[c.vendor_id] = (sent[c.vendor_id] ?? 0) + 1;
    if (c.status === "hired") picked[c.vendor_id] = (picked[c.vendor_id] ?? 0) + 1;
  }
  const out: Record<string, string> = {};
  for (const d of items) {
    const s = sent[d.id] ?? 0;
    out[d.id] = s === 0 ? "No candidates sent yet" : `${s} sent, ${picked[d.id] ?? 0} selected`;
  }
  return out;
}

export default function AnternClientVendors() {
  return (
    <ClientPeoplePage
      title="Vendors"
      intro="The hiring agencies that send you candidates."
      singular="Vendor"
      pluralWord="vendors"
      icon={Building2}
      table="vendors"
      columns="id, name, email, phone, contract_start, contract_end, created_at"
      fromRow={(v) => ({
        id: v.id,
        name: v.name || "",
        email: v.email || "",
        mobile: v.phone || "",
        startDate: v.contract_start || "",
        endDate: v.contract_end || "",
      })}
      toRow={(d, companyId) => ({
        company_id: companyId,
        name: d.name.trim(),
        email: d.email.trim(),
        phone: d.mobile.trim(),
        contract_start: d.startDate || null,
        contract_end: d.endDate || null,
      })}
      fields={[
        { key: "name", label: "Agency Name", required: true, placeholder: "For example: TalentBridge" },
        { key: "email", label: "Email", type: "email", required: true, placeholder: "contact@agency.com" },
        { key: "mobile", label: "Mobile", type: "tel", required: true, placeholder: "+91 98765 43210" },
        { key: "startDate", label: "Contract Start", type: "date", required: true },
        { key: "endDate", label: "Contract End", type: "date", required: true },
      ]}
      validate={(d) => (d.startDate && d.endDate && d.endDate < d.startDate ? { endDate: "The end date must be after the start date." } : {})}
      nameKey="name"
      searchKeys={["name", "email"]}
      searchHint="Search by agency name or email"
      lines={(d) => [
        { icon: Mail, text: d.email },
        { icon: Phone, text: d.mobile },
        { icon: CalendarRange, text: d.startDate || d.endDate ? `${niceDate(d.startDate) || "?"} to ${niceDate(d.endDate) || "?"}` : "" },
      ]}
      tableCols={[
        { label: "Email", value: (d) => d.email },
        { label: "Mobile", value: (d) => d.mobile },
        { label: "Contract End", value: (d) => niceDate(d.endDate) },
      ]}
      chip={contractChip}
      loadStats={countCandidates}
      helpers={(items, companyName, loading) => (
        <>
          <AdminBriefingCard
            title="Summary of your vendors"
            subtitle="A short summary of your vendors, contracts ending soon and the skills they cover"
            scope="antern_client_vendors"
            summaryData={{
              companyName,
              totalVendors: items.length,
              loading,
              expiringWithin30Days: items
                .filter((v) => {
                  const diff = (dayOf(v.endDate) - today()) / DAY;
                  return diff >= 0 && diff <= 30;
                })
                .map((v) => ({ name: v.name, endDate: v.endDate })),
              expiredContracts: items.filter((v) => dayOf(v.endDate) < today()).map((v) => v.name),
            }}
          />
          <AgencyScoreCard />
        </>
      )}
    />
  );
}
