import { skillList, type Profile } from './profile';

/** The candidate's skills, the primary one first. Recruiters see the same list. */
export const mySkills = (profile: Profile | null) => (profile ? skillList(`${profile.primarySkill},${profile.skills}`) : []);
