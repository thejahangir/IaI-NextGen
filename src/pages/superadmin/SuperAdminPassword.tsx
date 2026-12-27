import PasswordForm from "../../components/PasswordForm";

export default function SuperAdminPassword() {
  return (
    <div className="w-full space-y-6">
      <div>
        <h1 className="text-2xl font-bold font-heading text-foreground">Change Password</h1>
        <p className="text-slate-900 mt-1 text-sm">Use a long password that you do not use anywhere else.</p>
      </div>
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
        <PasswordForm askCurrent action="Update Password" />
      </div>
    </div>
  );
}
