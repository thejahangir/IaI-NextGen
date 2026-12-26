import React, { useEffect, useState } from 'react';
import { 
  User, 
  Mail, 
  Phone, 
  MapPin, 
  Briefcase, 
  Award, 
  Linkedin, 
  Github, 
  ShieldAlert,
  Save,
  Check,
  FileText,
  Lightbulb,
  Sparkles,
  ChevronRight,
  Undo2
} from 'lucide-react';
import SkillTagsInput from '../../components/SkillTagsInput';
import { useInterviewSkills } from '../../lib/interviews';
import { SearchableSelect } from '../../components/SearchableSelect';
import ProfileFromResume, { type ProfileChange, type ResumeDetails } from '../../components/ProfileFromResume';
import ResumeBulletCoach from '../../components/ResumeBulletCoach';
import ResumeButtons from '../../components/ResumeButtons';
import { useAuth, type SessionUser } from '../../lib/auth';
import { profileStrength, saveProfile, useProfile, type Profile } from '../../lib/profile';
import { skillKey } from '../../lib/skills';
import { cn } from '@/lib/utils';

// The text itself is stored, so recruiters see the same words.
const asOptions = (names: string[]): Option[] => names.map((name) => ({ value: name, label: name }));

const cityOptions = asOptions(['Bangalore, India', 'Hyderabad, India', 'Pune, India', 'Mumbai, India', 'Delhi NCR, India', 'Chennai, India']);
const experienceOptions = asOptions(['0-2 Years', '3-5 Years', '6-8 Years', '9-12 Years', '12+ Years']);
const designationOptions = asOptions(['Software Engineer', 'Senior Software Engineer', 'Tech Lead', 'Engineering Manager', 'Solutions Architect']);
const noticePeriodOptions = asOptions(['Immediate Joiner', '15 Days', '30 Days', '60 Days', '90 Days']);
const primarySkillOptions = asOptions(['React.js', 'Node.js', 'Java', 'Python', 'AWS']);

interface Option {
  value: string;
  label: string;
}

const CITY_NAMES: Record<string, string> = { bengaluru: 'bangalore', delhi: 'delhincr', newdelhi: 'delhincr', gurugram: 'delhincr', gurgaon: 'delhincr', noida: 'delhincr' };

const simplify = (text: string) => CITY_NAMES[skillKey(text)] ?? skillKey(text);

const findOption = (options: Option[], text: string) =>
  options.find((o) => [o.value, o.label, o.label.split(',')[0]].some((name) => simplify(name) === simplify(text)));

/** Keeps a value that is not in the list visible in its dropdown. */
const withValue = (options: Option[], value: string) =>
  !value || options.some((o) => o.value === value) ? options : [...options, { value, label: value }];

/** Last ten digits, so the same number with other spacing or no +91 counts as equal. */
const digits = (phone: string) => phone.replace(/\D/g, '').slice(-10);

/** Each detail that counts towards Profile Strength, and where it is on the page. */
const DETAILS: { field: keyof Profile; label: string }[] = [
  { field: 'resumeName', label: 'Add Your Resume' },
  { field: 'designation', label: 'Add Your Designation' },
  { field: 'experience', label: 'Add Your Experience' },
  { field: 'primarySkill', label: 'Add Your Primary Skill' },
  { field: 'skills', label: 'Add Your Skills' },
  { field: 'city', label: 'Add Your Current City' },
  { field: 'noticePeriod', label: 'Add Your Notice Period' },
  { field: 'currentPay', label: 'Add Your Current Pay' },
  { field: 'education', label: 'Add Your Education' },
  { field: 'mobile', label: 'Add Your Mobile Number' },
  { field: 'linkedin', label: 'Add Your LinkedIn Profile' },
  { field: 'github', label: 'Add Your GitHub Link' },
];

/** Scrolls to a field and puts the cursor in it. */
const goToField = (field: string) => {
  const box = document.getElementById(`field-${field}`);
  if (!box) return;
  box.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const target = box.querySelector<HTMLElement>('input:not([readonly]), button');
  window.setTimeout(() => target?.focus({ preventScroll: true }), 300);
};

const experienceRange = (years: number) =>
  years < 3 ? '0-2 Years' : years < 6 ? '3-5 Years' : years < 9 ? '6-8 Years' : years <= 12 ? '9-12 Years' : '12+ Years';

export default function CandidateProfile() {
  const { user } = useAuth();
  const { profile, setProfile, error, reload } = useProfile();

  return (
    <div className="w-full space-y-8">
      <div>
        <h1 className="text-3xl font-bold font-heading text-slate-800">My Profile</h1>
        <p className="text-slate-900 mt-2">Manage your personal details, resume, and visibility settings.</p>
      </div>
      {profile && user ? (
        <ProfileEditor user={user} saved={profile} onSaved={setProfile} />
      ) : (
        <div className="bg-white rounded-3xl p-8 text-center shadow-sm border border-slate-200/60">
          <p role={error ? 'alert' : 'status'} className="text-slate-900">{error || 'Loading your profile...'}</p>
          {error && <button type="button" onClick={reload} className="min-h-9 py-1.5 px-4 text-sm mt-4 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl font-bold transition-colors">Try Again</button>}
        </div>
      )}
    </div>
  );
}

/** The form. It opens only after the saved profile has loaded, so saving can never empty it by accident. */
function ProfileEditor({ user, saved, onSaved }: { user: SessionUser; saved: Profile; onSaved: (profile: Profile) => void }) {
  const [formData, setFormData] = useState(saved);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [savedNow, setSavedNow] = useState(false);
  const strength = profileStrength(formData);
  const [fillOpen, setFillOpen] = useState(false);
  const [bulletCoachOpen, setBulletCoachOpen] = useState(false);
  const [addedCount, setAddedCount] = useState(0);
  const skillCatalog = useInterviewSkills();
  const missing = DETAILS.filter((d) => !String(formData[d.field] ?? '').trim());
  // Changes that are not saved yet. The resume is saved the moment it is uploaded, so it does not count.
  const unsaved = Object.keys(formData).some((k) => k !== 'resumeName' && k !== 'resumeUpdatedAt' && formData[k as keyof Profile] !== saved[k as keyof Profile]);

  // Warns before the page is closed or reloaded with unsaved changes.
  useEffect(() => {
    if (!unsaved) return;
    const onLeave = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    // Links inside the app (the menu, the logo) ask first too.
    const onClick = (e: MouseEvent) => {
      const link = (e.target as HTMLElement).closest('a[href]');
      if (!link || link.getAttribute('target') === '_blank') return;
      if (!window.confirm('You have changes that are not saved. Leave this page without saving?')) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('beforeunload', onLeave);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onLeave);
      document.removeEventListener('click', onClick, true);
    };
  }, [unsaved]);

  // Matches what AI found in the resume to this form. Email stays as it is, because it is the login.
  const toChanges = (found: ResumeDetails): ProfileChange[] => {
    const choice = (field: 'designation' | 'city' | 'primarySkill', label: string, options: Option[]) => {
      const option = findOption(options, found[field]);
      const current = withValue(options, formData[field]).find((o) => o.value === formData[field])?.label ?? '';
      return { field, label, value: option?.value ?? found[field], text: option?.label ?? found[field], current };
    };
    const text = (field: 'mobile' | 'linkedin' | 'github' | 'skills' | 'education', label: string, value: string) =>
      ({ field, label, value, text: value, current: formData[field] });
    const range = found.yearsOfExperience === null ? '' : experienceRange(found.yearsOfExperience);
    const rangeLabel = (value: string) => experienceOptions.find((o) => o.value === value)?.label ?? '';

    return [
      choice('designation', 'Designation', designationOptions),
      { field: 'experience', label: 'Experience', value: range, text: rangeLabel(range), current: rangeLabel(formData.experience) },
      choice('primarySkill', 'Primary Skill', primarySkillOptions),
      text('skills', 'Skills', found.skills.join(', ')),
      text('education', 'Education', found.education.join('; ')),
      choice('city', 'Current City', cityOptions),
      text('mobile', 'Mobile Number', found.mobile),
      text('linkedin', 'LinkedIn Profile', found.linkedin),
      text('github', 'GitHub Portfolio', found.github),
    ].filter((c) => c.value && (c.field === 'mobile' ? digits(c.text) !== digits(c.current) : c.text !== c.current));
  };

  const applyChanges = (changes: ProfileChange[]) => {
    setSavedNow(false);
    setFormData(prev => ({ ...prev, ...Object.fromEntries(changes.map((c) => [c.field, c.value])) }));
    setAddedCount(changes.length);
  };

  // Handlers
  const handleSelectChange = (field: string) => (value: string) => {
    setSavedNow(false);
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setSavedNow(false);
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const toggleConfidential = () => {
    setSavedNow(false);
    setFormData(prev => ({ ...prev, isConfidential: !prev.isConfidential }));
  };

  const handleSave = async () => {
    setIsSaving(true);
    setSaveError('');
    setSavedNow(false);
    try {
      await saveProfile(user.id, formData);
      onSaved(formData);
      setAddedCount(0);
      setSavedNow(true);
    } catch (err) {
      setSaveError((err as Error).message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Main Form Column */}
        <div className="lg:col-span-2 space-y-8">
          
          {/* Section: Basic Info */}
          <div className="bg-white rounded-3xl p-6 md:p-8 shadow-sm border border-slate-200/60">
            <h2 className="text-xl font-bold text-slate-800 mb-6 flex items-center gap-2 pb-4 border-b border-slate-100">
              <User className="w-5 h-5 text-[#0085F7]" />
              Basic Information
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700 ml-1">Email ID</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Mail className="h-4 w-4 text-slate-900" />
                  </div>
                  <input
                    type="email"
                    name="email"
                    value={user.email}
                    readOnly
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none cursor-not-allowed"
                  />
                </div>
              </div>
              <div id="field-mobile" className="space-y-2">
                <label htmlFor="profile-mobile" className="text-sm font-bold text-slate-700 ml-1">Mobile Number</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Phone className="h-4 w-4 text-slate-900" />
                  </div>
                  <input
                    id="profile-mobile"
                    type="tel"
                    name="mobile"
                    value={formData.mobile}
                    onChange={handleInputChange}
                    className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0085F7]/20 focus:border-[#0085F7] transition-all"
                  />
                </div>
              </div>
              <div id="field-linkedin" className="space-y-2">
                <label htmlFor="profile-linkedin" className="text-sm font-bold text-slate-700 ml-1">LinkedIn Profile</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Linkedin className="h-4 w-4 text-slate-900" />
                  </div>
                  <input
                    id="profile-linkedin"
                    type="text"
                    name="linkedin"
                    value={formData.linkedin}
                    onChange={handleInputChange}
                    className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0085F7]/20 focus:border-[#0085F7] transition-all"
                  />
                </div>
              </div>
              <div id="field-github" className="space-y-2">
                <label htmlFor="profile-github" className="text-sm font-bold text-slate-700 ml-1">GitHub Portfolio</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Github className="h-4 w-4 text-slate-900" />
                  </div>
                  <input
                    id="profile-github"
                    type="text"
                    name="github"
                    value={formData.github}
                    onChange={handleInputChange}
                    className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0085F7]/20 focus:border-[#0085F7] transition-all"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Section: Professional Details */}
          <div className="bg-white rounded-3xl p-6 md:p-8 shadow-sm border border-slate-200/60">
            <h2 className="text-xl font-bold text-slate-800 mb-6 flex items-center gap-2 pb-4 border-b border-slate-100">
              <Briefcase className="w-5 h-5 text-[#0085F7]" />
              Professional Details
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div id="field-designation" className="space-y-2">
                <label className="text-sm font-bold text-slate-700 ml-1">Designation</label>
                <SearchableSelect
                  options={withValue(designationOptions, formData.designation)}
                  value={formData.designation}
                  onChange={handleSelectChange('designation')}
                  placeholder="Select Designation"
                />
              </div>
              <div id="field-experience" className="space-y-2">
                <label className="text-sm font-bold text-slate-700 ml-1">Experience</label>
                <SearchableSelect
                  options={withValue(experienceOptions, formData.experience)}
                  value={formData.experience}
                  onChange={handleSelectChange('experience')}
                  placeholder="Select Experience"
                />
              </div>
              <div id="field-primarySkill" className="space-y-2">
                <label className="text-sm font-bold text-slate-700 ml-1">Primary Skill</label>
                <SearchableSelect
                  options={withValue(primarySkillOptions, formData.primarySkill)}
                  value={formData.primarySkill}
                  onChange={handleSelectChange('primarySkill')}
                  placeholder="Select Primary Skill"
                />
              </div>
              <div id="field-city" className="space-y-2">
                <label className="text-sm font-bold text-slate-700 ml-1">Current City</label>
                <SearchableSelect
                  options={withValue(cityOptions, formData.city)}
                  value={formData.city}
                  onChange={handleSelectChange('city')}
                  placeholder="Search City..."
                />
              </div>
              <div id="field-currentPay" className="space-y-2">
                <label htmlFor="profile-currentPay" className="text-sm font-bold text-slate-700 ml-1">Current Pay</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <span className="text-slate-900 text-sm font-medium">₹</span>
                  </div>
                  <input
                    id="profile-currentPay"
                    type="text"
                    name="currentPay"
                    value={formData.currentPay}
                    onChange={handleInputChange}
                    placeholder="e.g. 15,00,000 INR"
                    className="w-full pl-8 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0085F7]/20 focus:border-[#0085F7] transition-all"
                  />
                </div>
              </div>
              <div id="field-noticePeriod" className="space-y-2">
                <label className="text-sm font-bold text-slate-700 ml-1">Notice Period</label>
                <SearchableSelect
                  options={withValue(noticePeriodOptions, formData.noticePeriod)}
                  value={formData.noticePeriod}
                  onChange={handleSelectChange('noticePeriod')}
                  placeholder="Select Notice Period"
                />
              </div>
              <div id="field-skills" className="space-y-2 md:col-span-2">
                <label htmlFor="profile-skills" className="text-sm font-bold text-slate-700 ml-1">Skills</label>
                <SkillTagsInput
                  id="profile-skills"
                  value={formData.skills}
                  onChange={handleSelectChange('skills')}
                  suggestions={skillCatalog.items}
                  placeholder="Type a skill, for example React.js, then press Enter"
                />
                <p className="text-xs text-slate-900 ml-1">Press Enter or a comma after each skill. Tap the cross to remove one.</p>
              </div>
              <div id="field-education" className="space-y-2 md:col-span-2">
                <label htmlFor="profile-education" className="text-sm font-bold text-slate-700 ml-1">Education</label>
                <input
                  id="profile-education"
                  type="text"
                  name="education"
                  value={formData.education}
                  onChange={handleInputChange}
                  placeholder="e.g. B.Tech, Computer Science"
                  className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0085F7]/20 focus:border-[#0085F7] transition-all"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Settings, Resume & Info */}
        <div className="space-y-8">
          
          {/* Profile Strength */}
          <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200/60 flex flex-col justify-center">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-bold text-slate-800">Profile Strength</h3>
              <span className="text-emerald-600 font-bold text-lg">{strength}%</span>
            </div>
            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden mb-4">
              <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${strength}%` }} />
            </div>
            {missing.length === 0 ? (
              <p className="text-sm text-slate-900 leading-relaxed">Your profile is complete. Keep your resume up to date.</p>
            ) : (
              <>
                <p className="text-sm text-slate-900 leading-relaxed">Recruiters see these details when you apply. Still missing:</p>
                <ul className="mt-2 divide-y divide-slate-100">
                  {missing.map((d) => (
                    <li key={d.field}>
                      <button
                        type="button"
                        onClick={() => goToField(d.field)}
                        className="w-full min-h-9 flex items-center justify-between gap-2 py-1.5 text-sm font-bold text-blue-600 hover:underline underline-offset-4 rounded outline-none focus-visible:ring-3 focus-visible:ring-[#0085F7]/40"
                      >
                        {d.label}
                        <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          {/* Privacy Settings */}
          <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200/60 border-l-4 border-l-amber-400">
            <div>
              <div className="flex items-center gap-3 mb-4">
                <ShieldAlert className="w-6 h-6 text-amber-500" />
                <h3 className="text-lg font-bold text-slate-800">Privacy Settings</h3>
              </div>
              <p className="text-sm text-slate-900 mb-6 leading-relaxed">
                When enabled, your profile details will be hidden from public searches and recruiters. Only companies you apply to will see your information.
              </p>
              
              <div className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl border border-slate-200/70">
                <span className="font-semibold text-sm text-slate-900">Keep Profile Confidential</span>
                <button 
                  type="button"
                  role="switch"
                  aria-checked={formData.isConfidential}
                  aria-label="Keep Profile Confidential"
                  onClick={toggleConfidential}
                  className={cn(
                    "relative w-12 h-6 rounded-full transition-colors duration-300 outline-none focus-visible:ring-3 focus-visible:ring-[#0085F7]/40 shrink-0",
                    formData.isConfidential ? "bg-amber-500" : "bg-slate-300"
                  )}
                >
                  <div className={cn(
                    "absolute top-1 w-4 h-4 rounded-full bg-white transition-transform duration-300 shadow-sm",
                    formData.isConfidential ? "left-[26px]" : "left-1"
                  )} />
                </button>
              </div>
            </div>
          </div>

          {/* Resume Block */}
          <div id="field-resumeName" className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200/60">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-blue-50 text-[#0085F7] rounded-xl flex items-center justify-center border border-blue-100 shrink-0">
                <FileText className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-800">My Resume</h3>
            </div>
            <div className="mt-3">
              <ResumeButtons
                profile={formData}
                onChange={(resume) => {
                  setFormData(prev => ({ ...prev, ...resume }));
                  onSaved({ ...saved, ...resume });
                }}
              />
            </div>

            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => setFillOpen(true)}
              className="min-h-9 py-1.5 px-4 text-sm w-full mt-3 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl font-bold transition-colors flex items-center justify-center gap-2 outline-none focus-visible:ring-3 focus-visible:ring-[#0085F7]/40"
            >
              <Sparkles className="w-4 h-4 text-[#0085F7]" aria-hidden="true" />
              Fill Profile from Resume
            </button>
            <p role="status" className={addedCount ? "mt-3 text-sm text-emerald-700 font-medium" : "sr-only"}>
              {addedCount > 0 && `${addedCount} ${addedCount === 1 ? 'detail' : 'details'} added. Check the form, then save your changes.`}
            </p>
            <ProfileFromResume open={fillOpen} onOpenChange={setFillOpen} toChanges={toChanges} onApply={applyChanges} />

            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => setBulletCoachOpen(true)}
              className="min-h-9 py-1.5 px-4 text-sm w-full mt-3 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl font-bold transition-colors flex items-center justify-center gap-2 outline-none focus-visible:ring-3 focus-visible:ring-[#0085F7]/40"
            >
              <Sparkles className="w-4 h-4 text-[#0085F7]" aria-hidden="true" />
              Improve Resume Points
            </button>
            <ResumeBulletCoach open={bulletCoachOpen} onOpenChange={setBulletCoachOpen} profile={formData} />

          </div>
          
        </div>
      </div>

      {/* Save bar: it floats at the bottom of the screen while there are unsaved changes */}
      {unsaved && <div className="h-20" aria-hidden="true" />}
      <div
        className={cn(
          'flex flex-wrap items-center justify-end gap-3 mt-8',
          unsaved && 'fixed bottom-4 inset-x-4 sm:left-auto sm:right-6 sm:max-w-xl mt-0 z-40 rounded-2xl bg-white border border-amber-200 shadow-lg p-3 sm:px-5 animate-in fade-in slide-in-from-bottom-2 duration-200'
        )}
      >
        {unsaved && (
          <p className="mr-auto text-sm font-bold text-amber-800 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-amber-500" aria-hidden="true" />
            You have changes that are not saved
          </p>
        )}
        {saveError && <p role="alert" className="text-sm font-medium text-red-600">{saveError}</p>}
        <p role="status" className={savedNow && !unsaved ? "text-sm font-medium text-emerald-700" : "sr-only"}>{savedNow && !unsaved && 'Your profile is saved.'}</p>
        {unsaved && (
          <button
            type="button"
            onClick={() => {
              setFormData({ ...saved, resumeName: formData.resumeName, resumeUpdatedAt: formData.resumeUpdatedAt });
              setAddedCount(0);
              setSaveError('');
            }}
            className="min-h-9 py-1.5 px-4 text-sm bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl font-bold transition-colors flex items-center gap-2"
          >
            <Undo2 className="w-4 h-4" aria-hidden="true" />
            Undo Changes
          </button>
        )}
        <button 
          onClick={handleSave}
          disabled={isSaving}
          className="min-h-9 py-1.5 px-4 text-sm bg-[#0085F7] hover:bg-[#0085F7]/90 text-white rounded-xl font-bold transition-all shadow-sm shadow-[#0085F7]/20 flex items-center gap-2"
        >
          {isSaving ? (
            <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            <>
              <Save className="w-4 h-4" />
              Save Changes
            </>
          )}
        </button>
      </div>
    </>
  );
}
