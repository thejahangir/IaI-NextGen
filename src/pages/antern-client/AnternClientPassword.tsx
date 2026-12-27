import { ShieldCheck } from "lucide-react";
import PasswordForm from "../../components/PasswordForm";
import { AdminBriefingCard } from "../../components/SuperAdminAIComponents";

import { HelperGroup } from "../../components/AccountManagerAITools";
export default function AnternClientPassword() {
  return (
    <div className="w-full space-y-6">
      <div>
        <h1 className="text-2xl font-bold font-heading text-foreground">Change Password</h1>
        <p className="text-slate-900 mt-1 text-sm">Use a long password that you do not use anywhere else.</p>
      </div>

      <HelperGroup>
        <AdminBriefingCard
          title="Security checklist"
          subtitle="Checklist to keep your job openings, candidate feedback and vendor access safe"
          scope="antern_client_security"
          summaryData={{
            role: "Antern Client",
            minimumLength: 8,
            authProvider: "Supabase Auth",
          }}
        />
      </HelperGroup>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
        <div className="flex items-center gap-4 mb-6 p-4 bg-primary/5 rounded-xl border border-primary/10">
          <div className="p-3 bg-primary/10 rounded-full text-primary">
            <ShieldCheck className="w-6 h-6" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-bold text-slate-900">What Makes a Good Password</h2>
            <p className="text-sm text-slate-900 mt-0.5">At least 8 characters. 12 or more with capitals, numbers and a symbol is best.</p>
          </div>
        </div>
        <PasswordForm askCurrent action="Update Password" />
      </div>
    </div>
  );
}
