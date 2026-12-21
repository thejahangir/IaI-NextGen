import React, { useState } from 'react';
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
  Sparkles
} from 'lucide-react';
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
              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700 ml-1">Mobile Number</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Phone className="h-4 w-4 text-slate-900" />
                  </div>
                  <input
                    type="tel"
                    name="mobile"
                    value={formData.mobile}
                    onChange={handleInputChange}
                    className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0085F7]/20 focus:border-[#0085F7] transition-all"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700 ml-1">LinkedIn Profile</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Linkedin className="h-4 w-4 text-slate-900" />
                  </div>
                  <input
                    type="text"
                    name="linkedin"
                    value={formData.linkedin}
                    onChange={handleInputChange}
                    className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0085F7]/20 focus:border-[#0085F7] transition-all"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700 ml-1">GitHub Portfolio</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Github className="h-4 w-4 text-slate-900" />
                  </div>
                  <input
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
              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700 ml-1">Designation</label>
                <SearchableSelect
                  options={withValue(designationOptions, formData.designation)}
                  value={formData.designation}
                  onChange={handleSelectChange('designation')}
                  placeholder="Select Designation"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700 ml-1">Experience</label>
                <SearchableSelect
                  options={withValue(experienceOptions, formData.experience)}
                  value={formData.experience}
                  onChange={handleSelectChange('experience')}
                  placeholder="Select Experience"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700 ml-1">Primary Skill</label>
                <SearchableSelect
                  options={withValue(primarySkillOptions, formData.primarySkill)}
                  value={formData.primarySkill}
                  onChange={handleSelectChange('primarySkill')}
                  placeholder="Select Primary Skill"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700 ml-1">Current City</label>
                <SearchableSelect
                  options={withValue(cityOptions, formData.city)}
                  value={formData.city}
                  onChange={handleSelectChange('city')}
                  placeholder="Search City..."
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700 ml-1">Current Pay</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <span className="text-slate-900 text-sm font-medium">₹</span>
                  </div>
                  <input
                    type="text"
                    name="currentPay"
                    value={formData.currentPay}
                    onChange={handleInputChange}
                    placeholder="e.g. 15,00,000 INR"
                    className="w-full pl-8 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0085F7]/20 focus:border-[#0085F7] transition-all"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-700 ml-1">Notice Period</label>
                <SearchableSelect
                  options={withValue(noticePeriodOptions, formData.noticePeriod)}
                  value={formData.noticePeriod}
                  onChange={handleSelectChange('noticePeriod')}
                  placeholder="Select Notice Period"
                />
              </div>
              {[
                { name: 'skills', label: 'Skills', hint: 'e.g. React.js, TypeScript, Node.js' },
                { name: 'education', label: 'Education', hint: 'e.g. B.Tech, Computer Science' },
              ].map(({ name, label, hint }) => (
                <div key={name} className="space-y-2 md:col-span-2">
                  <label htmlFor={`profile-${name}`} className="text-sm font-bold text-slate-700 ml-1">{label}</label>
                  <input
                    id={`profile-${name}`}
                    type="text"
                    name={name}
                    value={formData[name as 'skills' | 'education']}
                    onChange={handleInputChange}
                    placeholder={hint}
                    className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0085F7]/20 focus:border-[#0085F7] transition-all"
                  />
                </div>
              ))}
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
            <p className="text-sm text-slate-900 leading-relaxed">
              {strength === 100 ? 'Your profile is complete. Keep your resume up to date.' : 'Fill in the empty details and add your resume to reach 100%. Recruiters see them when you apply.'}
            </p>
          </div>

          {/* Privacy Settings */}
          <div className="bg-slate-800 rounded-3xl p-6 shadow-md relative overflow-hidden text-white border border-slate-700">
            <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/20 blur-3xl rounded-full pointer-events-none" />
            <div className="relative z-10">
              <div className="flex items-center gap-3 mb-4">
                <ShieldAlert className="w-6 h-6 text-amber-400" />
                <h3 className="text-lg font-bold">Privacy Settings</h3>
              </div>
              <p className="text-sm text-slate-300 mb-6 leading-relaxed">
                When enabled, your profile details will be hidden from public searches and recruiters. Only companies you apply to will see your information.
              </p>
              
              <div className="flex items-center justify-between p-4 bg-slate-900/50 rounded-2xl border border-slate-700/50">
                <span className="font-semibold text-sm">Keep Profile Confidential</span>
                <button 
                  type="button"
                  role="switch"
                  aria-checked={formData.isConfidential}
                  aria-label="Keep Profile Confidential"
                  onClick={toggleConfidential}
                  className={cn(
                    "relative w-12 h-6 rounded-full transition-colors duration-300 outline-none focus-visible:ring-3 focus-visible:ring-white/60 shrink-0",
                    formData.isConfidential ? "bg-amber-500" : "bg-slate-600"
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
          <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200/60">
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
              className="min-h-9 py-1.5 px-4 text-sm w-full mt-3 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-100 rounded-xl font-bold transition-colors flex items-center justify-center gap-2 outline-none focus-visible:ring-3 focus-visible:ring-[#0085F7]/40"
            >
              <Sparkles className="w-4 h-4 text-[#0085F7]" aria-hidden="true" />
              Improve Resume Points with AI
            </button>
            <ResumeBulletCoach open={bulletCoachOpen} onOpenChange={setBulletCoachOpen} profile={formData} />

            <p className="text-xs text-slate-900 mt-5 text-center w-full">
              PDF or Word file, up to 5 MB
            </p>
          </div>
          
        </div>
      </div>

      {/* Page-level Action */}
      <div className="flex flex-wrap items-center justify-end gap-4 pt-8">
        {saveError && <p role="alert" className="text-sm font-medium text-red-600">{saveError}</p>}
        <p role="status" className={savedNow ? "text-sm font-medium text-emerald-700" : "sr-only"}>{savedNow && 'Your profile is saved.'}</p>
        <button 
          onClick={handleSave}
          disabled={isSaving}
          className="min-h-9 py-1.5 px-4 text-sm bg-[#0085F7] hover:bg-[#0085F7]/90 text-white rounded-xl font-bold transition-all shadow-sm shadow-[#0085F7]/20 flex items-center gap-2"
        >
          {isSaving ? (
            <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            <>
              <Save className="w-5 h-5" />
              Save Changes
            </>
          )}
        </button>
      </div>
    </>
  );
}
