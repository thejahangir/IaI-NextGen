import { Mail, Building2, MapPin, UserCheck, Users } from "lucide-react";
import { supabase } from "../../../lib/supabase";
import { fetchLookupOptions } from "../../lib/portalData";
import { AdminBriefingCard } from "../../components/SuperAdminAIComponents";
import ClientPeoplePage from "../../components/ClientPeoplePage";

import { HelperGroup } from "../../components/AccountManagerAITools";
const ROLES = ["Standard User", "Power User", "Coordinator", "Reviewer", "Read-Only"];

export default function AnternClientSubUsers() {
  return (
    <ClientPeoplePage
      title="Sub Users"
      intro="People in your team who can use this account, and what they can do."
      singular="Sub User"
      pluralWord="sub users"
      icon={Users}
      table="company_sub_users"
      columns="id, full_name, email, role, department, location, reporting_to, created_at"
      fromRow={(u) => ({
        id: u.id,
        name: u.full_name || "",
        email: u.email || "",
        role: u.role || "",
        department: u.department || "",
        location: u.location || "",
        reportingTo: u.reporting_to || "",
      })}
      toRow={(d, companyId) => ({
        company_id: companyId,
        full_name: d.name.trim(),
        email: d.email.trim(),
        role: d.role,
        department: d.department,
        location: d.location,
        reporting_to: d.reportingTo.trim() || "Founder / Client Admin",
      })}
      fields={[
        { key: "name", label: "Full Name", required: true, placeholder: "For example: Rahul Mehta" },
        { key: "email", label: "Email", type: "email", required: true, placeholder: "name@company.com" },
        { key: "role", label: "User Type", type: "select", options: ROLES, required: true },
        { key: "department", label: "Department", type: "select", required: true },
        { key: "location", label: "Location", type: "select", required: true },
        { key: "reportingTo", label: "Reports To", placeholder: "For example: Head of Engineering" },
      ]}
      nameKey="name"
      subKey="department"
      searchKeys={["name", "email"]}
      searchHint="Search by name or email"
      filters={[
        { key: "role", label: "User Types" },
        { key: "department", label: "Departments" },
      ]}
      lines={(d) => [
        { icon: Mail, text: d.email },
        { icon: Building2, text: d.department },
        { icon: MapPin, text: d.location },
        { icon: UserCheck, text: d.reportingTo ? `Reports to ${d.reportingTo}` : "" },
      ]}
      tableCols={[
        { label: "Email", value: (d) => d.email },
        { label: "Department", value: (d) => d.department },
        { label: "Location", value: (d) => d.location },
        { label: "Reports To", value: (d) => d.reportingTo },
      ]}
      chip={(d) => (d.role ? { text: d.role, tone: d.role === "Read-Only" ? "slate" : d.role === "Power User" ? "amber" : "blue" } : null)}
      loadOptions={async () => {
        const [l, dept] = await Promise.all([fetchLookupOptions(), supabase.from("company_departments").select("name").order("name")]);
        return {
          department: (dept.data ?? []).map((d: any) => d.name).filter(Boolean),
          location: l.cities.map((c) => c.name),
        };
      }}
      helpers={(items, companyName, loading) => (
        <HelperGroup>
          <AdminBriefingCard
            title="Summary of team access"
            subtitle="A short summary of who has access, by department and location"
            scope="antern_client_sub_users"
            summaryData={{
              companyName,
              totalSubUsers: items.length,
              loading,
              roleCounts: ROLES.map((r) => ({ role: r, count: items.filter((u) => u.role === r).length })),
              departmentsCovered: Array.from(new Set(items.map((u) => u.department))),
            }}
          />
        </HelperGroup>
      )}
    />
  );
}
