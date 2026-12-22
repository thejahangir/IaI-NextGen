import { useEffect, useState, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CheckCircle2, ChevronDown, ChevronUp, Plus, Trash2, X } from 'lucide-react';
import { supabase, toLocalDateString } from '../../lib/supabase';
import { useAuth } from '../lib/auth';
import { fetchJobChoices, JOB_STATUSES, JOB_TYPES, jobsHaveDepartments, saveJob, WORK_MODES, type PostedJob } from '../lib/jobs';
import { skillKey } from '../lib/skills';
import JobDescriptionField from './JobDescriptionField';
import { SearchableSelect } from './SearchableSelect';

const asChoices = (names: string[]) => names.map((name) => ({ value: name, label: name }));

const ASSESSMENTS = ['Interview', 'Interview + CodeTest'];
const REQUIREMENTS = [
  { id: 'zoom', label: 'Schedule Zoom Interview' },
  { id: 'processSteps', label: 'Add Process Steps' },
  { id: 'calibration', label: 'Expectations Call' },
  { id: 'clientApproved', label: 'Client Approved' },
  { id: 'panels', label: 'Panels Available' },
];

const input = 'w-full px-4 h-11 border border-border/50 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all text-sm font-medium placeholder:font-normal bg-white';

const daysFromNow = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return toLocalDateString(d);
};

/** Form values. Numbers stay text while typing. */
const startValues = (job: PostedJob | null, suggestedCode: string) => ({
  jobTitle: job?.jobTitle ?? '',
  companyId: job?.companyId ?? '',
  departmentId: job?.departmentId ?? '',
  jobType: job?.jobType ?? 'Full Time',
  jobCode: job?.jobCode ?? suggestedCode,
  status: job?.status ?? 'Active',
  description: job?.description ?? '',
  clientInputs: job?.internal.clientInputs ?? '',
  assessmentType: job?.internal.assessmentType ?? ASSESSMENTS[0],
  assessmentName: job?.internal.assessmentName ?? '',
  requirements: job?.internal.requirements ?? { zoom: true },
  domain: job?.internal.domain ?? '',
  designation: job?.internal.designation ?? '',
  primarySkill: job?.primarySkill ?? '',
  minExp: job ? String(job.minExp) : '',
  maxExp: job ? String(job.maxExp) : '',
  lowestPay: job?.lowestPay == null ? '' : String(job.lowestPay),
  highestPay: job ? String(job.highestPay) : '',
  postingStDate: job?.postingStDate ?? daysFromNow(0),
  postingEndDate: job?.postingEndDate ?? daysFromNow(30),
  cityId: job?.cityId ?? '',
  workMode: job?.workMode ?? 'On-site',
});

type Values = ReturnType<typeof startValues>;

interface SecondarySkill {
  id: number;
  skill: string;
  needComments: boolean;
}

/** The first thing to correct, with the section it is in. */
function findProblem(v: Values, secondary: SecondarySkill[]): { section: string; text: string } | null {
  const missing = (section: string, fields: [string, string][]) => {
    const names = fields.filter(([, value]) => !value.trim()).map(([name]) => name);
    return names.length > 0 ? { section, text: `Fill in ${names.join(', ')}.` } : null;
  };
  const inRange = (value: string, min: number, max: number) => Number(value) >= min && Number(value) <= max;
  const general = (text: string) => ({ section: 'General Info', text });
  const skills = [v.primarySkill, ...secondary.map((s) => s.skill).filter(Boolean)].map(skillKey);

  return (
    missing('Job Info', [['Job Title', v.jobTitle], ['Company', v.companyId], ['Job Type', v.jobType], ['Job Code', v.jobCode], ['Job Description', v.description]]) ??
    missing('Technology', [['Primary Skill', v.primarySkill]]) ??
    (new Set(skills).size < skills.length ? { section: 'Technology', text: 'Each skill can be added only once.' } : null) ??
    missing('General Info', [
      ['Min Experience', v.minExp], ['Max Experience', v.maxExp], ['Posting Start Date', v.postingStDate], ['Posting End Date', v.postingEndDate],
      ...(v.workMode === 'Remote' ? [] : [['Location', v.cityId] as [string, string]]), ['Highest Pay', v.highestPay],
    ]) ??
    (![v.minExp, v.maxExp].every((e) => inRange(e, 0, 50) && Number.isInteger(Number(e))) ? general('Experience must be a whole number of years, from 0 to 50.') : null) ??
    (Number(v.maxExp) < Number(v.minExp) ? general('Max Experience must not be lower than Min Experience.') : null) ??
    (v.postingEndDate < v.postingStDate ? general('Posting End Date must not be before the start date.') : null) ??
    (!inRange(v.highestPay, 0.1, 99_999) || (v.lowestPay && !inRange(v.lowestPay, 0, 99_999)) ? general('Enter the pay in lakhs, for example 25.') : null) ??
    (v.lowestPay && Number(v.highestPay) < Number(v.lowestPay) ? general('Highest Pay must not be lower than Lowest Pay.') : null)
  );
}

interface JobFormModalProps {
  /** The job to change, or null for a new one. */
  job: PostedJob | null;
  suggestedCode: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}

/** Add or edit a job. Used by every Post Job page, inside AnimatePresence. */
export default function JobFormModal({ job, suggestedCode, onClose, onSaved }: JobFormModalProps) {
  const { user } = useAuth();
  const [values, setValues] = useState(() => startValues(job, suggestedCode));
  const [secondary, setSecondary] = useState((): SecondarySkill[] =>
    (job?.skills.slice(1) ?? []).map((skill, id) => ({ id, skill, needComments: job?.internal.commentSkills?.includes(skill) ?? false })));
  const [choices, setChoices] = useState({ companies: [], cities: [], skills: [] } as Awaited<ReturnType<typeof fetchJobChoices>>);
  const [designationChoices, setDesignationChoices] = useState<{ value: string; label: string }[]>([]);
  const [domainChoices, setDomainChoices] = useState<{ value: string; label: string }[]>([]);
  const [departments, setDepartments] = useState<{ id: string; name: string; companyId: string }[]>([]);
  const [openSection, setOpenSection] = useState('Job Info');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchJobChoices(),
      supabase ? supabase.from('company_designations').select('name').order('name') : Promise.resolve({ data: [] }),
      supabase ? supabase.from('company_domains').select('name').order('name') : Promise.resolve({ data: [] }),
      supabase ? supabase.from('company_departments').select('id, name, company_id').order('name') : Promise.resolve({ data: [] }),
    ]).then(
      ([c, desRes, domRes, depRes]) => {
        if (!active) return;
        setDepartments(((depRes.data ?? []) as any[]).map((d) => ({ id: d.id, name: d.name, companyId: d.company_id ?? '' })));
        setChoices(c);
        const desNames = Array.from(new Set<string>((desRes.data ?? []).map((r: any) => r.name).filter(Boolean)));
        const domNames = Array.from(new Set<string>((domRes.data ?? []).map((r: any) => r.name).filter(Boolean)));
        setDesignationChoices(asChoices(desNames));
        setDomainChoices(asChoices(domNames));
      },
      (err: Error) => active && setError(err.message)
    );
    return () => {
      active = false;
    };
  }, []);

  const set = (field: keyof Values) => (value: string) => setValues((v) => ({ ...v, [field]: value }));
  const changeSkill = (id: number, change: Partial<SecondarySkill>) => setSecondary((all) => all.map((s) => (s.id === id ? { ...s, ...change } : s)));
  // A saved skill or an inactive company stays visible, even when it is no longer in the list.
  const withCurrent = (options: { value: string; label: string }[], value: string, label = value) =>
    !value || options.some((o) => o.value === value) ? options : [...options, { value, label }];

  // A department belongs to one company, so a new company clears it.
  useEffect(() => {
    const dep = departments.find((d) => d.id === values.departmentId);
    if (dep && dep.companyId !== values.companyId) setValues((v) => ({ ...v, departmentId: '' }));
  }, [values.companyId, departments]);
  const departmentChoices = [
    { value: '', label: 'No department' },
    ...departments.filter((d) => d.companyId === values.companyId).map((d) => ({ value: d.id, label: d.name })),
  ];

  const save = async () => {
    if (saving) return;
    const problem = findProblem(values, secondary);
    setError(problem?.text ?? '');
    if (problem) {
      setOpenSection(problem.section);
      return;
    }
    const added = secondary.filter((s) => s.skill);
    const { clientInputs, assessmentType, assessmentName, requirements, domain, designation } = values;
    setSaving(true);
    try {
      await saveJob({
        jobCode: values.jobCode.trim(),
        jobTitle: values.jobTitle.trim(),
        companyId: values.companyId,
        departmentId: values.departmentId,
        cityId: values.cityId,
        workMode: values.workMode,
        jobType: values.jobType,
        skills: [values.primarySkill, ...added.map((s) => s.skill)],
        minExp: Number(values.minExp),
        maxExp: Number(values.maxExp),
        lowestPay: values.lowestPay ? Number(values.lowestPay) : null,
        highestPay: Number(values.highestPay),
        description: values.description.trim(),
        postingStDate: values.postingStDate,
        postingEndDate: values.postingEndDate,
        status: values.status,
        postedBy: job ? job.postedBy : user?.name ?? '',
        internal: {
          clientInputs, assessmentType, assessmentName, requirements, domain, designation,
          commentSkills: added.filter((s) => s.needComments).map((s) => s.skill),
        },
      }, job?.id);
      onSaved(`${values.jobCode.trim()} saved.`);
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  };

  const textInput = (field: 'jobTitle' | 'jobCode' | 'assessmentName' | 'minExp' | 'maxExp' | 'lowestPay' | 'highestPay' | 'postingStDate' | 'postingEndDate', label: string, props: object = {}) => (
    <Labelled label={label}>
      <input type="text" aria-label={label} placeholder={label} {...props} value={values[field]} onChange={(e) => set(field)(e.target.value)} className={input} />
    </Labelled>
  );
  const select = (field: 'companyId' | 'departmentId' | 'jobType' | 'status' | 'domain' | 'designation' | 'primarySkill' | 'cityId' | 'workMode', label: string, options: { value: string; label: string }[]) => (
    <Labelled label={label}>
      <SearchableSelect options={options} value={values[field]} onChange={set(field)} placeholder={label} className="w-full h-11" />
    </Labelled>
  );
  const section = { open: openSection, onToggle: (title: string) => setOpenSection((s) => (s === title ? '' : title)) };

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 m-0! bg-black/60 backdrop-blur-sm z-[100]"
        onClick={onClose}
      />
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        role="dialog"
        aria-labelledby="job-form-title"
        className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-4xl bg-white rounded-2xl shadow-2xl z-[101] border border-border/50 flex flex-col max-h-[90vh]"
      >
        <div className="flex items-center justify-between p-6 border-b border-border/50 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-primary/10 rounded-lg">
              <Plus className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h3 id="job-form-title" className="text-xl font-bold font-heading text-foreground">{job ? 'Edit Job' : 'Add New Job'}</h3>
              <p className="text-sm text-muted-foreground mt-0.5">
                {job ? <span className="font-bold text-foreground">{job.jobCode}</span> : 'Fill in the details to create a new job posting.'}
              </p>
            </div>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="p-2 rounded-xl hover:bg-secondary text-muted-foreground transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 bg-secondary/10 space-y-4">
          <Section title="Job Info" {...section}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {textInput('jobTitle', 'Job Title *', { maxLength: 150 })}
              {select('companyId', 'Company *', withCurrent(choices.companies, values.companyId, job?.company))}
              {select('jobType', 'Job Type *', asChoices(JOB_TYPES))}
              {textInput('jobCode', 'Job Code *', { maxLength: 30 })}
              {jobsHaveDepartments() && select('departmentId', values.companyId ? 'Department' : 'Department (choose a company first)', withCurrent(departmentChoices, values.departmentId, job?.department))}
              <JobDescriptionField
                value={values.description}
                onChange={set('description')}
                job={{
                  jobTitle: values.jobTitle,
                  primarySkill: [values.primarySkill, ...secondary.map((s) => s.skill)].filter(Boolean).join(', '),
                  minExp: values.minExp,
                  maxExp: values.maxExp,
                }}
              />
              <Labelled label="Client Inputs">
                <textarea
                  aria-label="Client Inputs"
                  placeholder="Only for recruiters. Candidates do not see this."
                  rows={4}
                  maxLength={4000}
                  value={values.clientInputs}
                  onChange={(e) => set('clientInputs')(e.target.value)}
                  className="w-full px-4 py-3 border border-border/50 rounded-xl resize-none focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all text-sm font-medium placeholder:font-normal bg-white"
                />
              </Labelled>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <p className="text-sm font-bold text-muted-foreground mb-3">Assessment Type *</p>
                <div className="flex p-1 bg-secondary/50 rounded-xl w-max max-w-full">
                  {ASSESSMENTS.map((type) => (
                    <label key={type} className="cursor-pointer relative px-4 sm:px-6 py-2.5 rounded-lg text-sm font-medium transition-colors">
                      <input type="radio" name="assessmentType" value={type} checked={values.assessmentType === type} onChange={() => set('assessmentType')(type)} className="peer sr-only" />
                      <span className="relative z-10 text-muted-foreground peer-checked:text-foreground">{type}</span>
                      <div className="absolute inset-0 bg-white shadow-sm rounded-lg opacity-0 peer-checked:opacity-100 transition-opacity"></div>
                    </label>
                  ))}
                </div>
                <div className="mt-6">{textInput('assessmentName', 'Assessment Name', { maxLength: 150 })}</div>
                <div className="mt-6">{select('status', 'Status *', asChoices(JOB_STATUSES))}</div>
              </div>
              <div className="pt-2">
                <p className="text-sm font-bold text-muted-foreground mb-3">Job Requirements</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {REQUIREMENTS.map(({ id, label }) => (
                    <label key={id} className="flex items-center justify-between p-3 border border-border/50 rounded-xl bg-white cursor-pointer hover:border-primary/50 hover:shadow-sm transition-all group">
                      <span className="text-sm font-medium text-foreground group-hover:text-primary transition-colors">{label}</span>
                      <CheckBox
                        checked={!!values.requirements[id]}
                        onChange={(checked) => setValues((v) => ({ ...v, requirements: { ...v.requirements, [id]: checked } }))}
                      />
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </Section>

          <Section title="Technology" {...section}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {select('domain', 'Domain', withCurrent(domainChoices, values.domain))}
              {select('primarySkill', 'Primary Skill *', withCurrent(choices.skills, values.primarySkill))}
            </div>
            <div className="space-y-4 pt-4">
              <div className="flex items-center justify-between pb-3 border-b border-border/50">
                <h4 className="text-sm font-bold text-foreground">Secondary Skills</h4>
                <button
                  type="button"
                  disabled={secondary.length >= 14}
                  onClick={() => setSecondary((all) => [...all, { id: Date.now(), skill: '', needComments: false }])}
                  className="min-h-7 py-1 px-3 text-xs flex items-center gap-1.5 font-bold text-primary bg-primary/5 hover:bg-primary/10 rounded-lg transition-colors disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" /> ADD NEW SKILL
                </button>
              </div>
              <div className="space-y-3">
                {secondary.map((s, index) => (
                  <div key={s.id} className="flex flex-wrap sm:flex-nowrap items-center gap-3 p-2.5 bg-white border border-border/50 rounded-xl shadow-sm hover:border-primary/30 transition-colors">
                    <div className="relative w-full sm:flex-1 max-w-xl">
                      <div className="absolute -top-2 left-2.5 bg-white px-1 text-[10px] font-bold text-muted-foreground z-10">{`Secondary Skill ${index + 1}`}</div>
                      <SearchableSelect
                        options={withCurrent(choices.skills, s.skill)}
                        value={s.skill}
                        onChange={(skill) => changeSkill(s.id, { skill })}
                        placeholder="Select Skill..."
                        className="w-full h-10 bg-white"
                      />
                    </div>
                    <label className="flex items-center gap-2 cursor-pointer shrink-0">
                      <CheckBox checked={s.needComments} onChange={(needComments) => changeSkill(s.id, { needComments })} />
                      <span className="text-xs font-medium text-muted-foreground mr-2">Need Comments</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setSecondary((all) => all.filter((other) => other.id !== s.id))}
                      className="shrink-0 p-1.5 rounded-lg text-muted-foreground hover:bg-red-50 hover:text-red-500 transition-colors"
                      title="Remove Skill"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                {secondary.length === 0 && (
                  <div className="text-center p-8 border border-dashed border-border/80 rounded-xl bg-white text-muted-foreground text-sm">
                    No secondary skills added yet. Click "Add New Skill" to add requirements.
                  </div>
                )}
              </div>
            </div>
          </Section>

          <Section title="General Info" {...section}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {textInput('minExp', 'Min Experience (years) *', { type: 'number', min: 0, max: 50 })}
              {textInput('maxExp', 'Max Experience (years) *', { type: 'number', min: 0, max: 50 })}
              {textInput('lowestPay', 'Lowest Pay (lakhs a year)', { type: 'number', min: 0, step: 0.5 })}
              {textInput('highestPay', 'Highest Pay (lakhs a year) *', { type: 'number', min: 0, step: 0.5 })}
              {textInput('postingStDate', 'Posting Start Date *', { type: 'date' })}
              {textInput('postingEndDate', 'Posting End Date *', { type: 'date', min: values.postingStDate })}
              {select('workMode', 'Work Mode *', asChoices(WORK_MODES))}
              {select('cityId', values.workMode === 'Remote' ? 'Location' : 'Location *', withCurrent(choices.cities, values.cityId, job?.city))}
              {select('designation', 'Designation', withCurrent(designationChoices, values.designation))}
            </div>
          </Section>
        </div>

        <div className="p-6 border-t border-border/50 flex flex-wrap items-center justify-end gap-3 bg-white shrink-0 rounded-b-2xl shadow-[0_-4px_10px_rgba(0,0,0,0.02)]">
          <p role="alert" className="mr-auto text-sm font-medium text-red-600">{error}</p>
          <button type="button" onClick={onClose} className="px-6 py-2.5 rounded-xl text-sm font-bold text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors">
            Cancel
          </button>
          <button
            type="button"
            aria-disabled={saving}
            onClick={save}
            className="min-h-9 py-1.5 px-4 text-sm rounded-xl font-bold bg-primary text-white hover:bg-primary/90 transition-colors shadow-sm shadow-primary/20 active:scale-95 aria-disabled:opacity-60"
          >
            {saving ? 'Saving...' : job ? 'Save Changes' : 'Save Job'}
          </button>
        </div>
      </motion.div>
    </>
  );
}

function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="relative mt-2">
      <div className="absolute -top-2 left-3 bg-white px-1 text-[10px] font-bold text-muted-foreground z-10">{label}</div>
      {children}
    </div>
  );
}

function CheckBox({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <span className="relative flex items-center justify-center shrink-0">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span className="w-5 h-5 border-2 border-border rounded flex items-center justify-center transition-colors peer-checked:bg-primary peer-checked:border-primary peer-focus-visible:ring-2 peer-focus-visible:ring-primary/40">
        {checked && <CheckCircle2 className="w-3.5 h-3.5 text-white" />}
      </span>
    </span>
  );
}

/** One accordion section. Only one is open at a time. */
function Section({ title, open, onToggle, children }: { title: string; open: string; onToggle: (title: string) => void; children: ReactNode }) {
  const isOpen = open === title;
  const Icon = isOpen ? ChevronUp : ChevronDown;
  return (
    <div className="bg-white rounded-xl border border-border/50 shadow-sm">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => onToggle(title)}
        className={`w-full flex items-center justify-between p-4 bg-secondary/30 hover:bg-secondary/50 transition-colors ${isOpen ? 'rounded-t-xl' : 'rounded-xl'}`}
      >
        <span className="font-bold text-foreground">{title}</span>
        <Icon className="w-5 h-5 text-muted-foreground" />
      </button>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ height: 0, overflow: 'hidden' }}
            animate={{ height: 'auto', transitionEnd: { overflow: 'visible' } }}
            exit={{ height: 0, overflow: 'hidden' }}
          >
            <div className="p-6 border-t border-border/50 space-y-6">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
