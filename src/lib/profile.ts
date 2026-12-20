import { useEffect, useRef, useState } from 'react';
import { ownMessage } from '../../lib/saves';
import { supabase } from '../../lib/supabase';
import { useAuth } from './auth';

/** What the candidate fills in on My Profile. */
export interface ProfileForm {
  mobile: string;
  linkedin: string;
  github: string;
  designation: string;
  experience: string;
  primarySkill: string;
  /** Separated by commas. */
  skills: string;
  education: string;
  city: string;
  currentPay: string;
  noticePeriod: string;
  isConfidential: boolean;
}

export interface Profile extends ProfileForm {
  resumeName: string | null;
  resumeUpdatedAt: string | null;
}

const EMPTY: Profile = {
  mobile: '', linkedin: '', github: '', designation: '', experience: '', primarySkill: '', skills: '', education: '',
  city: '', currentPay: '', noticePeriod: '', isConfidential: false, resumeName: null, resumeUpdatedAt: null,
};

const LOAD_FAILED = 'Your profile could not be loaded. Check your connection and try again.';
const SAVE_FAILED = 'Your profile could not be saved. Check your connection and try again.';

/** Skills typed with commas, as a list without empty or repeated names. */
export const skillList = (skills: string) => [...new Set(skills.split(',').map((s) => s.trim()).filter(Boolean))];

export async function fetchProfile(id: string): Promise<Profile> {
  if (!supabase) throw new Error(LOAD_FAILED);
  const { data, error } = await supabase.from('candidate_profiles').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error(LOAD_FAILED);
  // A new candidate has no row until the first save.
  if (!data) return EMPTY;
  return {
    mobile: data.mobile, linkedin: data.linkedin, github: data.github, designation: data.designation, experience: data.experience,
    primarySkill: data.primary_skill, skills: data.skills.join(', '), education: data.education, city: data.city,
    currentPay: data.current_pay, noticePeriod: data.notice_period, isConfidential: data.is_confidential,
    resumeName: data.resume_name, resumeUpdatedAt: data.resume_updated_at,
  };
}

export async function saveProfile(id: string, form: ProfileForm) {
  const skills = skillList(form.skills);
  if (skills.length > 40) throw new Error('You can add up to 40 skills. Keep the most important ones.');
  if (skills.some((s) => s.length > 60)) throw new Error('One skill is too long. Put a comma between skills.');
  if (!supabase) throw new Error(SAVE_FAILED);
  const { error } = await ownMessage(supabase.from('candidate_profiles').upsert({
    id, mobile: form.mobile.trim(), linkedin: form.linkedin.trim(), github: form.github.trim(), designation: form.designation,
    experience: form.experience, primary_skill: form.primarySkill, skills, education: form.education.trim(), city: form.city,
    current_pay: form.currentPay.trim(), notice_period: form.noticePeriod, is_confidential: form.isConfidential,
  }));
  // 23514: a text is longer than the table allows.
  if (error) throw new Error(error.code === '23514' ? 'One of the details is too long. Shorten it and save again.' : SAVE_FAILED);
}

// ---- Resume ----

const TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};
const resumePath = (id: string) => `${id}/resume`;

/** Stores the resume in the candidate's private folder, in place of the old one. */
export async function uploadResume(id: string, file: File): Promise<Pick<Profile, 'resumeName' | 'resumeUpdatedAt'>> {
  const type = TYPES[file.name.split('.').pop()?.toLowerCase() ?? ''];
  if (!type) throw new Error('Choose a PDF or DOCX file.');
  if (file.size > 5 * 1024 * 1024) throw new Error('This file is larger than 5 MB. Choose a smaller one.');
  const failed = 'Your resume could not be uploaded. Check your connection and try again.';
  if (!supabase) throw new Error(failed);
  const body = new File([file], file.name, { type });
  const stored = await supabase.storage.from('resumes').upload(resumePath(id), body, { upsert: true, contentType: type, cacheControl: '0' });
  if (stored.error) throw new Error(failed);
  const resumeName = file.name.slice(-255);
  const resumeUpdatedAt = new Date().toISOString();
  const { error } = await ownMessage(
    supabase.from('candidate_profiles').upsert({ id, resume_name: resumeName, resume_updated_at: resumeUpdatedAt })
  );
  if (error) throw new Error(failed);
  return { resumeName, resumeUpdatedAt };
}

/** The stored resume. Works for the candidate, and for recruiters after the candidate applied. */
export async function fetchResume(id: string, name: string): Promise<File> {
  const failed = new Error('The resume could not be opened. Check your connection and try again.');
  if (!supabase) throw failed;
  const { data, error } = await supabase.storage.from('resumes').download(resumePath(id));
  if (error || !data) throw failed;
  return new File([data], name, { type: data.type });
}

/** Saves the stored resume on this device. */
export async function downloadResume(id: string, name: string) {
  const url = URL.createObjectURL(await fetchResume(id, name));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// ---- Reading a profile ----

/** How much of the profile is filled in, out of 100. */
export function profileStrength(p: Profile) {
  const details = [
    p.mobile, p.linkedin, p.github, p.designation, p.experience, p.primarySkill, p.skills, p.education, p.city, p.currentPay, p.noticePeriod, p.resumeName,
  ];
  return Math.round((details.filter((d) => d?.trim()).length / details.length) * 100);
}

/** The signed-in candidate's profile. */
export function useProfile() {
  const id = useAuth().user?.id ?? '';
  const [profile, setProfile] = useState(null as Profile | null);
  const [error, setError] = useState('');
  const latest = useRef(0);

  const reload = async () => {
    const call = ++latest.current;
    setError('');
    try {
      const loaded = await fetchProfile(id);
      if (call === latest.current) setProfile(loaded);
    } catch (err) {
      if (call === latest.current) setError((err as Error).message);
    }
  };

  useEffect(() => {
    reload();
    return () => {
      latest.current++;
    };
  }, [id]);

  return { profile, setProfile, error, reload };
}
