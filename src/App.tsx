import { Routes, Route } from "react-router-dom";
import { DashboardRedirect, RequireRole } from "./lib/auth";
import { lazyPage } from "./lib/lazyPage";
import LandingPage from "./pages/LandingPage";
import PasswordForm from "./components/PasswordForm";
import SaveNotice from "./components/SaveNotice";

// The Home page comes with the app. Every other page is downloaded when it is opened.
const Login = lazyPage(() => import("./pages/Login"));
const Register = lazyPage(() => import("./pages/Register"));
const ForgotPassword = lazyPage(() => import("./pages/ForgotPassword"));
const IaIAssist = lazyPage(() => import("./pages/IaIAssist"));
const SuperAdminLayout = lazyPage(() => import("./layouts/SuperAdminLayout"));
const SuperAdminDashboard = lazyPage(() => import("./pages/superadmin/SuperAdminDashboard"));
const SuperAdminProfile = lazyPage(() => import("./pages/superadmin/SuperAdminProfile"));
const SuperAdminAddIAIUser = lazyPage(() => import("./pages/superadmin/SuperAdminAddIAIUser"));
const SuperAdminClientEscalation = lazyPage(() => import("./pages/superadmin/SuperAdminClientEscalation"));
const SuperAdminPassword = lazyPage(() => import("./pages/superadmin/SuperAdminPassword"));
const SuperAdminPasswordManager = lazyPage(() => import("./pages/superadmin/SuperAdminPasswordManager"));
const SuperAdminNotifications = lazyPage(() => import("./pages/superadmin/SuperAdminNotifications"));
const SuperAdminPrimarySkills = lazyPage(() => import("./pages/superadmin/SuperAdminPrimarySkills"));
const SuperAdminSecondarySkills = lazyPage(() => import("./pages/superadmin/SuperAdminSecondarySkills"));
const SuperAdminInterviews = lazyPage(() => import("./pages/superadmin/SuperAdminInterviews"));
const SuperAdminEditRating = lazyPage(() => import("./pages/superadmin/SuperAdminEditRating"));
const SuperAdminRegisteredCandidates = lazyPage(() => import("./pages/superadmin/SuperAdminRegisteredCandidates"));
const SuperAdminInterviewerSchedules = lazyPage(() => import("./pages/superadmin/SuperAdminInterviewerSchedules"));
const SuperAdminRegisteredInterviewers = lazyPage(() => import("./pages/superadmin/SuperAdminRegisteredInterviewers"));
const SuperAdminCity = lazyPage(() => import("./pages/superadmin/SuperAdminCity"));
const SuperAdminTodaysFollowups = lazyPage(() => import("./pages/superadmin/SuperAdminTodaysFollowups"));
const SuperAdminAddProfiles = lazyPage(() => import("./pages/superadmin/SuperAdminAddProfiles"));
const SuperAdminAllProfiles = lazyPage(() => import("./pages/superadmin/SuperAdminAllProfiles"));
const SuperAdminPostJob = lazyPage(() => import("./pages/superadmin/SuperAdminPostJob"));
const SuperAdminInterviewProcess = lazyPage(() => import("./pages/superadmin/SuperAdminInterviewProcess"));
const SuperAdminCompanyOnBoard = lazyPage(() => import("./pages/superadmin/SuperAdminCompanyOnBoard"));
const SuperAdminProfilesDashboard = lazyPage(() => import("./pages/superadmin/SuperAdminProfilesDashboard"));
const SuperAdminReleaseCandidates = lazyPage(() => import("./pages/superadmin/SuperAdminReleaseCandidates"));
const SuperAdminBypassPayment = lazyPage(() => import("./pages/superadmin/SuperAdminBypassPayment"));
const SuperAdminViewRating = lazyPage(() => import("./pages/superadmin/SuperAdminViewRating"));
const AnternClientLayout = lazyPage(() => import("./layouts/AnternClientLayout"));
const AnternClientDashboard = lazyPage(() => import("./pages/antern-client/AnternClientDashboard"));
const AnternClientProfile = lazyPage(() => import("./pages/antern-client/AnternClientProfile"));
const AnternClientPassword = lazyPage(() => import("./pages/antern-client/AnternClientPassword"));
const AnternClientAllPostings = lazyPage(() => import("./pages/antern-client/AnternClientAllPostings"));
const AnternClientCompanyPanels = lazyPage(() => import("./pages/antern-client/AnternClientCompanyPanels"));
const AnternClientDepartments = lazyPage(() => import("./pages/antern-client/AnternClientDepartments"));
const AnternClientDesignations = lazyPage(() => import("./pages/antern-client/AnternClientDesignations"));
const AnternClientSubUsers = lazyPage(() => import("./pages/antern-client/AnternClientSubUsers"));
const AnternClientVendors = lazyPage(() => import("./pages/antern-client/AnternClientVendors"));
const AnternClientAllProfiles = lazyPage(() => import("./pages/antern-client/AnternClientAllProfiles"));
const AnternClientDomain = lazyPage(() => import("./pages/antern-client/AnternClientDomain"));
const AnternClientNotifications = lazyPage(() => import("./pages/antern-client/AnternClientNotifications"));
const AnternRecruiterLayout = lazyPage(() => import("./layouts/AnternRecruiterLayout"));
const AnternRecruiterDashboard = lazyPage(() => import("./pages/antern-recruiter/AnternRecruiterDashboard"));
const AnternRecruiterAllPostings = lazyPage(() => import("./pages/antern-recruiter/AnternRecruiterAllPostings"));
const AnternRecruiterPostJob = lazyPage(() => import("./pages/antern-recruiter/AnternRecruiterPostJob"));
const AnternRecruiterCompanyPanels = lazyPage(() => import("./pages/antern-recruiter/AnternRecruiterCompanyPanels"));
const AnternRecruiterDesignation = lazyPage(() => import("./pages/antern-recruiter/AnternRecruiterDesignation"));
const AnternRecruiterAllProfiles = lazyPage(() => import("./pages/antern-recruiter/AnternRecruiterAllProfiles"));
const AnternRecruiterPostingProfiles = lazyPage(() => import("./pages/antern-recruiter/AnternRecruiterPostingProfiles"));
const AnternRecruiterDomain = lazyPage(() => import("./pages/antern-recruiter/AnternRecruiterDomain"));
const AnternRecruiterInterviewProcess = lazyPage(() => import("./pages/antern-recruiter/AnternRecruiterInterviewProcess"));
const AnternRecruiterProfile = lazyPage(() => import("./pages/antern-recruiter/AnternRecruiterProfile"));
const AnternRecruiterNotifications = lazyPage(() => import("./pages/antern-recruiter/AnternRecruiterNotifications"));
const CandidateGrid = lazyPage(() => import("./pages/shared/CandidateGrid"));
const CandidateLayout = lazyPage(() => import("./layouts/CandidateLayout"));
const CandidateDashboard = lazyPage(() => import("./pages/candidate/CandidateDashboard"));
const CandidateProfile = lazyPage(() => import("./pages/candidate/CandidateProfile"));
const CandidateScheduleInterview = lazyPage(() => import("./pages/candidate/CandidateScheduleInterview"));
const CandidateApplyJobs = lazyPage(() => import("./pages/candidate/CandidateApplyJobs"));
const CandidateViewedProfiles = lazyPage(() => import("./pages/candidate/CandidateViewedProfiles"));
const CandidateInterviewTips = lazyPage(() => import("./pages/candidate/CandidateInterviewTips"));
const InterviewerLayout = lazyPage(() => import("./layouts/InterviewerLayout"));
const InterviewerDashboard = lazyPage(() => import("./pages/interviewer/InterviewerDashboard"));
const InterviewerProfile = lazyPage(() => import("./pages/interviewer/InterviewerProfile"));
const InterviewerPersonalInfo = lazyPage(() => import("./pages/interviewer/InterviewerPersonalInfo"));
const InterviewerSchedule = lazyPage(() => import("./pages/interviewer/InterviewerSchedule"));
const InterviewerPickupSchedule = lazyPage(() => import("./pages/interviewer/InterviewerPickupSchedule"));
const VendorLayout = lazyPage(() => import("./layouts/VendorLayout"));
const VendorDashboard = lazyPage(() => import("./pages/vendor/VendorDashboard"));
const VendorAllPostings = lazyPage(() => import("./pages/vendor/VendorAllPostings"));
const VendorAllProfiles = lazyPage(() => import("./pages/vendor/VendorAllProfiles"));
const VendorUsers = lazyPage(() => import("./pages/vendor/VendorUsers"));
const VendorProfile = lazyPage(() => import("./pages/vendor/VendorProfile"));
const VendorNotifications = lazyPage(() => import("./pages/vendor/VendorNotifications"));
const VendorRecruiterLayout = lazyPage(() => import("./layouts/VendorRecruiterLayout"));
const VendorRecruiterDashboard = lazyPage(() => import("./pages/vendor-recruiter/VendorRecruiterDashboard"));
const VendorRecruiterAllProfiles = lazyPage(() => import("./pages/vendor-recruiter/VendorRecruiterAllProfiles"));
const VendorRecruiterAllPostings = lazyPage(() => import("./pages/vendor-recruiter/VendorRecruiterAllPostings"));
const VendorRecruiterProfile = lazyPage(() => import("./pages/vendor-recruiter/VendorRecruiterProfile"));
const VendorRecruiterNotifications = lazyPage(() => import("./pages/vendor-recruiter/VendorRecruiterNotifications"));
const AccountManagerLayout = lazyPage(() => import("./layouts/AccountManagerLayout"));
const AccountManagerDashboard = lazyPage(() => import("./pages/account-manager/AccountManagerDashboard"));
const AccountManagerAllPostings = lazyPage(() => import("./pages/account-manager/AccountManagerAllPostings"));
const AccountManagerClientEscalation = lazyPage(() => import("./pages/account-manager/AccountManagerClientEscalation"));
const AccountManagerAddProfiles = lazyPage(() => import("./pages/account-manager/AccountManagerAddProfiles"));
const AccountManagerAllProfiles = lazyPage(() => import("./pages/account-manager/AccountManagerAllProfiles"));
const AccountManagerPostJob = lazyPage(() => import("./pages/account-manager/AccountManagerPostJob"));
const AccountManagerViewRating = lazyPage(() => import("./pages/account-manager/AccountManagerViewRating"));
const AccountManagerProfilesDashboard = lazyPage(() => import("./pages/account-manager/AccountManagerProfilesDashboard"));
const AccountManagerProfile = lazyPage(() => import("./pages/account-manager/AccountManagerProfile"));
const AccountManagerNotifications = lazyPage(() => import("./pages/account-manager/AccountManagerNotifications"));
const PortalNotifications = lazyPage(() => import("./pages/shared/PortalNotifications"));

export default function App() {
  return (
    <>
    <SaveNotice />
    <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/proof/:token" element={<LandingPage />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          
          <Route path="/dashboard/superadmin" element={<RequireRole role="SuperAdmin"><SuperAdminLayout /></RequireRole>}>
            <Route index element={<SuperAdminDashboard />} />
            <Route path="assist" element={<IaIAssist />} />
            <Route path="profile" element={<SuperAdminProfile />} />
            <Route path="add-iai-user" element={<SuperAdminAddIAIUser />} />
            <Route path="escalation" element={<SuperAdminClientEscalation />} />
            <Route path="password" element={<SuperAdminPasswordManager />} />
            <Route path="change-password" element={<SuperAdminPassword />} />
            <Route path="notifications" element={<SuperAdminNotifications />} />
            <Route path="skills/primary" element={<SuperAdminPrimarySkills />} />
            <Route path="skills/secondary" element={<SuperAdminSecondarySkills />} />
            <Route path="interviews" element={<SuperAdminInterviews />} />
            <Route path="interviews/rating" element={<SuperAdminEditRating />} />
            <Route path="candidate/bypass" element={<SuperAdminBypassPayment />} />
            <Route path="candidate/registered" element={<SuperAdminRegisteredCandidates />} />
            <Route path="interviewer/schedules" element={<SuperAdminInterviewerSchedules />} />
            <Route path="interviewer/registered" element={<SuperAdminRegisteredInterviewers />} />
            <Route path="city" element={<SuperAdminCity />} />
            <Route path="follow-ups" element={<SuperAdminTodaysFollowups />} />
            <Route path="company/add" element={<SuperAdminAddProfiles />} />
            <Route path="company/all" element={<SuperAdminAllProfiles />} />
            <Route path="company/post" element={<SuperAdminPostJob />} />
            <Route path="company/rating" element={<SuperAdminViewRating />} />
            <Route path="company/interview-process" element={<SuperAdminInterviewProcess />} />
            <Route path="company/onboard" element={<SuperAdminCompanyOnBoard />} />
            <Route path="company/profiles" element={<SuperAdminProfilesDashboard />} />
            <Route path="company/release" element={<SuperAdminReleaseCandidates />} />
            <Route path="candidates/:type" element={<CandidateGrid />} />
            {/* Catch-all for other admin routes currently */}
            <Route path="*" element={<div className="p-8 text-center text-muted-foreground"><h2 className="text-2xl font-bold mb-2">Coming Soon</h2><p>This admin page is under construction.</p></div>} />
          </Route>

          {/* Client Routes */}
          <Route path="/dashboard/antern-client" element={<RequireRole role="Antern Client"><AnternClientLayout /></RequireRole>}>
            <Route index element={<AnternClientDashboard />} />
            <Route path="assist" element={<IaIAssist />} />
            <Route path="profile" element={<AnternClientProfile />} />
            <Route path="notifications" element={<AnternClientNotifications />} />
            <Route path="change-password" element={<AnternClientPassword />} />
            <Route path="postings" element={<AnternClientAllPostings />} />
            <Route path="company-panels" element={<AnternClientCompanyPanels />} />
            <Route path="department" element={<AnternClientDepartments />} />
            <Route path="designation" element={<AnternClientDesignations />} />
            <Route path="sub-users" element={<AnternClientSubUsers />} />
            <Route path="vendor" element={<AnternClientVendors />} />
            <Route path="all-profiles" element={<AnternClientAllProfiles />} />
            <Route path="domain" element={<AnternClientDomain />} />
            {/* Catch-all for other client routes currently */}
            <Route path="*" element={<div className="p-8 text-center text-muted-foreground"><h2 className="text-2xl font-bold mb-2">Coming Soon</h2><p>This client page is under construction.</p></div>} />
          </Route>

          {/* Recruiter Routes */}
          <Route path="/dashboard/antern-recruiter" element={<RequireRole role="Antern Recruiter"><AnternRecruiterLayout /></RequireRole>}>
            <Route index element={<AnternRecruiterDashboard />} />
            <Route path="assist" element={<IaIAssist />} />
            <Route path="profile" element={<AnternRecruiterProfile />} />
            <Route path="notifications" element={<AnternRecruiterNotifications />} />
            <Route path="change-password" element={<div className="w-full space-y-6"><div><h1 className="text-2xl font-bold font-heading text-foreground">Change Password</h1><p className="text-slate-900 mt-1 text-sm">Use a long password that you do not use anywhere else.</p></div><div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6"><PasswordForm askCurrent action="Update Password" /></div></div>} />
            <Route path="postings" element={<AnternRecruiterAllPostings />} />
            <Route path="postings/:id/profiles" element={<AnternRecruiterPostingProfiles />} />
            <Route path="post-job" element={<AnternRecruiterPostJob />} />
            <Route path="company-panels" element={<AnternRecruiterCompanyPanels />} />
            <Route path="designation" element={<AnternRecruiterDesignation />} />
            <Route path="all-profiles" element={<AnternRecruiterAllProfiles />} />
            <Route path="domain" element={<AnternRecruiterDomain />} />
            <Route path="interview-process" element={<AnternRecruiterInterviewProcess />} />
            <Route path="postings/:id/candidates/:type" element={<CandidateGrid />} />
            <Route path="*" element={<div className="p-8 text-center text-muted-foreground"><h2 className="text-2xl font-bold mb-2">Coming Soon</h2><p>This recruiter page is under construction.</p></div>} />
          </Route>

          {/* Candidate Routes */}
          <Route path="/dashboard/candidate" element={<RequireRole role="Candidate"><CandidateLayout /></RequireRole>}>
            <Route index element={<CandidateDashboard />} />
            <Route path="assist" element={<IaIAssist />} />
            <Route path="profile" element={<CandidateProfile />} />
            <Route path="notifications" element={<PortalNotifications subtitle="Updates across your scheduled interviews, recruiter views, and job applications" />} />
            <Route path="change-password" element={<div className="max-w-2xl mx-auto space-y-6"><div><h2 className="text-3xl font-bold font-heading text-foreground tracking-tight">Change Password</h2><p className="text-muted-foreground mt-1">Update your Candidate login password securely.</p></div><PasswordForm askCurrent action="Update Password" /></div>} />
            <Route path="schedule" element={<CandidateScheduleInterview />} />
            <Route path="apply" element={<CandidateApplyJobs />} />
            <Route path="viewed" element={<CandidateViewedProfiles />} />
            <Route path="interview-tips" element={<CandidateInterviewTips />} />
            <Route path="*" element={<div className="p-8 text-center text-muted-foreground"><h2 className="text-2xl font-bold mb-2">Coming Soon</h2><p>This candidate page is under construction.</p></div>} />
          </Route>

          {/* Interviewer Routes */}
          <Route path="/dashboard/interviewer" element={<RequireRole role="Interviewer"><InterviewerLayout /></RequireRole>}>
            <Route index element={<InterviewerDashboard />} />
            <Route path="assist" element={<IaIAssist />} />
            <Route path="profile" element={<InterviewerProfile />} />
            <Route path="notifications" element={<PortalNotifications subtitle="Updates on picked-up interviews, changed interview times and finished interview scores" />} />
            <Route path="change-password" element={<div className="max-w-2xl mx-auto space-y-6"><div><h2 className="text-3xl font-bold font-heading text-foreground tracking-tight">Change Password</h2><p className="text-muted-foreground mt-1">Update your Interviewer login password securely.</p></div><PasswordForm askCurrent action="Update Password" /></div>} />
            <Route path="personal-info" element={<InterviewerPersonalInfo />} />
            <Route path="schedule" element={<InterviewerSchedule />} />
            <Route path="pickup-schedule" element={<InterviewerPickupSchedule />} />
            <Route path="*" element={<div className="p-8 text-center text-muted-foreground"><h2 className="text-2xl font-bold mb-2">Coming Soon</h2><p>This interviewer page is under construction.</p></div>} />
          </Route>

          {/* Vendor Routes */}
          <Route path="/dashboard/vendor" element={<RequireRole role="Vendor"><VendorLayout /></RequireRole>}>
            <Route index element={<VendorDashboard />} />
            <Route path="assist" element={<IaIAssist />} />
            <Route path="profile" element={<VendorProfile />} />
            <Route path="notifications" element={<VendorNotifications />} />
            <Route path="change-password" element={<div className="w-full space-y-6"><div><h1 className="text-2xl font-bold font-heading text-foreground">Change Password</h1><p className="text-slate-900 mt-1 text-sm">Use a long password that you do not use anywhere else.</p></div><div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6"><PasswordForm askCurrent action="Update Password" /></div></div>} />
            <Route path="postings" element={<VendorAllPostings />} />
            <Route path="profiles" element={<VendorAllProfiles />} />
            <Route path="users" element={<VendorUsers />} />
            <Route path="*" element={<div className="p-8 text-center text-muted-foreground"><h2 className="text-2xl font-bold mb-2">Coming Soon</h2><p>This vendor page is under construction.</p></div>} />
          </Route>

          {/* VendorRecruiter Routes */}
          <Route path="/dashboard/vendor-recruiter" element={<RequireRole role="Vendor Recruiter"><VendorRecruiterLayout /></RequireRole>}>
            <Route index element={<VendorRecruiterDashboard />} />
            <Route path="assist" element={<IaIAssist />} />
            <Route path="profile" element={<VendorRecruiterProfile />} />
            <Route path="notifications" element={<VendorRecruiterNotifications />} />
            <Route path="change-password" element={<div className="w-full space-y-6"><div><h1 className="text-2xl font-bold font-heading text-foreground">Change Password</h1><p className="text-slate-900 mt-1 text-sm">Use a long password that you do not use anywhere else.</p></div><div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6"><PasswordForm askCurrent action="Update Password" /></div></div>} />
            <Route path="postings" element={<VendorRecruiterAllPostings />} />
            <Route path="profiles" element={<VendorRecruiterAllProfiles />} />
            <Route path="*" element={<div className="p-8 text-center text-muted-foreground"><h2 className="text-2xl font-bold mb-2">Coming Soon</h2><p>This vendor recruiter page is under construction.</p></div>} />
          </Route>

          {/* Account Manager Routes */}
          <Route path="/dashboard/account-manager" element={<RequireRole role="Account Manager"><AccountManagerLayout /></RequireRole>}>
            <Route index element={<AccountManagerDashboard />} />
            <Route path="assist" element={<IaIAssist />} />
            <Route path="profile" element={<AccountManagerProfile />} />
            <Route path="notifications" element={<AccountManagerNotifications />} />
            <Route path="change-password" element={<div className="max-w-2xl mx-auto space-y-6"><div><h2 className="text-3xl font-bold font-heading text-foreground tracking-tight">Change Password</h2><p className="text-muted-foreground mt-1">Update your Account Manager login password securely.</p></div><PasswordForm askCurrent action="Update Password" /></div>} />
            <Route path="postings" element={<AccountManagerAllPostings />} />
            <Route path="client-escalation" element={<AccountManagerClientEscalation />} />
            <Route path="company/add-profiles" element={<AccountManagerAddProfiles />} />
            <Route path="company/all-profiles" element={<AccountManagerAllProfiles />} />
            <Route path="company/post-job" element={<AccountManagerPostJob />} />
            <Route path="company/view-rating" element={<AccountManagerViewRating />} />
            <Route path="company/profiles-dashboard" element={<AccountManagerProfilesDashboard />} />
            <Route path="*" element={<div className="p-8 text-center text-muted-foreground"><h2 className="text-2xl font-bold mb-2">Coming Soon</h2><p>This account manager page is under construction.</p></div>} />
          </Route>

          <Route path="/dashboard" element={<DashboardRedirect />} />
        </Routes>
    </>
  );
}




