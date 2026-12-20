import { motion } from "motion/react";
import { ShieldCheck } from "lucide-react";
import PasswordForm from "../../components/PasswordForm";

export default function SuperAdminPassword() {
  return (
    <div className="max-w-2xl mx-auto space-y-8">
      <div>
        <h2 className="text-3xl font-bold font-heading text-foreground tracking-tight">Change Password</h2>
        <p className="text-muted-foreground mt-1">Ensure your account is using a long, random password to stay secure.</p>
      </div>

      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-2xl border border-border/50 shadow-sm overflow-hidden"
      >
        <div className="p-8">
          <div className="flex items-center gap-4 mb-8 p-4 bg-primary/5 rounded-xl border border-primary/10">
            <div className="p-3 bg-primary/10 rounded-full text-primary">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h4 className="font-bold text-foreground">Password Requirements</h4>
              <p className="text-sm text-muted-foreground mt-0.5">Minimum 8 characters. A longer password is safer.</p>
            </div>
          </div>

          <PasswordForm askCurrent action="Update Password" />
        </div>
      </motion.div>
    </div>
  );
}

