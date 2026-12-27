import React, { useState, useEffect } from 'react';
import { 
  Search, 
  RefreshCw, 
  LayoutGrid, 
  List, 
  Plus,
  Trash2,
  X,
  FileEdit,
  ChevronLeft,
  ChevronRight,
  Briefcase,
  Layers,
  CalendarClock,
  Sparkles,
  Loader2
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import { SearchableSelect } from '../../components/SearchableSelect';
import { useAuth } from '../../lib/auth';
import { supabase } from '../../../lib/supabase';
import { SkillDemandCard } from '../../components/InterviewerAITools';
import { useInterviewRequests } from '../../lib/interviews';
import { fetchLookupOptions } from '../../lib/portalData';
import { callAI, useAI } from '../../lib/ai';

import { HelperGroup } from "../../components/AccountManagerAITools";
// Types
interface Profile {
  id: string;
  profileName: string;
  primarySkill: string;
  secondarySkills: string[];
  interviewsCount: number;
}

export default function InterviewerProfile() {
  const { user } = useAuth();
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [skillOptions, setSkillOptions] = useState<{ value: string; label: string }[]>([]);
  const [viewMode, setViewMode] = useState<'cards' | 'grid'>('cards');
  const [searchQuery, setSearchQuery] = useState('');
  const [isReloading, setIsReloading] = useState(false);
  const requests = useInterviewRequests();

  const loadProfiles = async () => {
    setIsReloading(true);
    try {
      const [{ data }, lookups] = await Promise.all([
        supabase
          .from('interviewer_skill_profiles')
          .select('id, profile_name, primary_skill, secondary_skills, interviews_count')
          .order('created_at', { ascending: false }),
        fetchLookupOptions(),
      ]);
      setSkillOptions(lookups.skills.map((s) => ({ value: s.name, label: s.name })));
      setProfiles(
        (data ?? []).map((p: any) => ({
          id: p.id,
          profileName: p.profile_name,
          primarySkill: p.primary_skill,
          secondarySkills: Array.isArray(p.secondary_skills) ? p.secondary_skills : [],
          interviewsCount: p.interviews_count ?? 0,
        }))
      );
    } finally {
      setIsReloading(false);
    }
  };

  useEffect(() => {
    void loadProfiles();
  }, [user?.id]);
  
  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  
  // Form State
  const [formName, setFormName] = useState('');
  const [formPrimarySkill, setFormPrimarySkill] = useState('');
  const [formSecondarySkills, setFormSecondarySkills] = useState<string[]>(['', '', '', '', '', '']);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  /** Opens the form empty, or filled in with a skill from "Skills in demand". */
  const openAdd = (skill = '') => {
    setEditingId(null);
    setFormError('');
    setAiRationale('');
    setFormName(skill ? `${skill} Interviewer` : '');
    setFormPrimarySkill(skill);
    setFormSecondarySkills(['', '', '', '', '', '']);
    if (skill && !skillOptions.some((o) => o.value === skill)) setSkillOptions((all) => [{ value: skill, label: skill }, ...all]);
    setIsModalOpen(true);
  };
  const openEdit = (p: Profile) => {
    setEditingId(p.id);
    setFormError('');
    setAiRationale('');
    setFormName(p.profileName);
    setFormPrimarySkill(p.primarySkill);
    setFormSecondarySkills([...p.secondarySkills, '', '', '', '', '', ''].slice(0, 6));
    setIsModalOpen(true);
  };
  const [aiRationale, setAiRationale] = useState('');
  const suggestAI = useAI('Could not suggest profile skills right now. Please try again.');

  const handleSuggestProfile = () => {
    if (!formPrimarySkill) return;
    setAiRationale('');
    void suggestAI.run(async () => {
      const res = await callAI(
        {
          panelistProfile: {
            primarySkill: formPrimarySkill,
            catalogSkills: skillOptions.map((o) => o.value),
            notes: formName.trim(),
          },
        },
        'Could not suggest profile skills right now. Please try again.'
      );
      const data = res.panelistProfile as { profileName?: string; secondarySkills?: string[]; rationale?: string } | undefined;
      if (!data) return;
      if (data.profileName && !formName.trim()) {
        setFormName(data.profileName);
      }
      if (Array.isArray(data.secondarySkills) && data.secondarySkills.length > 0) {
        const next = ['', '', '', '', '', ''];
        data.secondarySkills.slice(0, 6).forEach((s, i) => {
          next[i] = s;
        });
        setFormSecondarySkills(next);
      }
      if (data.rationale) setAiRationale(data.rationale);
    });
  };

  // Filter Data
  const filteredProfiles = profiles.filter(profile => 
    profile.profileName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Pagination Logic
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;
  const totalPages = Math.max(1, Math.ceil(filteredProfiles.length / itemsPerPage));
  const paginatedProfiles = filteredProfiles.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery]);

  const handleReload = () => {
    void loadProfiles();
  };

  const handleDelete = async (id: string) => {
    if (confirm("Are you sure you want to delete this profile?")) {
      const { error } = await supabase.from('interviewer_skill_profiles').delete().eq('id', id);
      if (error) return;
      setProfiles(prev => prev.filter(p => p.id !== id));
    }
  };

  const handleSaveProfile = async () => {
    // Validate
    if (!formName.trim() || !formPrimarySkill) {
      setFormError('Add a profile name and a main skill.');
      return;
    }
    if (saving) return;
    setSaving(true);
    setFormError('');
    const fields = {
      profile_name: formName.trim(),
      primary_skill: formPrimarySkill,
      secondary_skills: [...new Set(formSecondarySkills.filter(s => s !== '' && s !== formPrimarySkill))],
    };
    const { error } = editingId
      ? await supabase.from('interviewer_skill_profiles').update(fields).eq('id', editingId)
      : await supabase.from('interviewer_skill_profiles').insert({ ...fields, account_id: user?.id || null, interviews_count: 0 });
    setSaving(false);
    if (error) {
      setFormError('Could not save the profile. Check your connection and try again.');
      return;
    }
    await loadProfiles();
    setIsModalOpen(false);
    setEditingId(null);
    
    // Reset form
    setFormName('');
    setFormPrimarySkill('');
    setFormSecondarySkills(['', '', '', '', '', '']);
  };

  const updateSecondarySkill = (index: number, value: string) => {
    const newSkills = [...formSecondarySkills];
    newSkills[index] = value;
    setFormSecondarySkills(newSkills);
  };

  return (
    <div className="w-full space-y-6">
      {/* Header section with Title */}
      <div>
        <h1 className="text-2xl font-bold font-heading text-foreground">Profile</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Your skill profiles. Candidates who booked these skills are shown to you first.
        </p>
      </div>

      <HelperGroup>
        <SkillDemandCard
          requests={requests.items}
          loading={requests.loading || isReloading}
          mySkills={[...new Set<string>(profiles.flatMap((p) => [p.primarySkill, ...p.secondarySkills]).filter(Boolean))]}
          onAdd={openAdd}
        />
      </HelperGroup>

      {/* Search & Action Panel */}
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-border/50 flex flex-col xl:flex-row gap-4 items-end xl:items-center justify-between">
        <div className="flex flex-col md:flex-row gap-4 w-full xl:w-auto flex-1">
          {/* Search */}
          <div className="relative w-full md:w-80 shrink-0">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <label htmlFor="profile-search" className="sr-only">Search by profile name</label>
            <input 
              id="profile-search"
              type="search" 
              placeholder="Search by profile name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand transition-all"
            />
          </div>
          
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-3 w-full xl:w-auto justify-between xl:justify-end">
          {/* View Toggle */}
          <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
            <button
              onClick={() => setViewMode('cards')}
              className={cn(
                "min-h-9 py-1.5 px-4 text-sm flex items-center gap-2 rounded-lg font-bold transition-all",
                viewMode === 'cards' 
                  ? "bg-white text-foreground shadow-sm" 
                  : "text-muted-foreground hover:text-foreground hover:bg-black/5"
              )}
            >
              <LayoutGrid className="w-4 h-4" />
              Cards
            </button>
            <button
              onClick={() => setViewMode('grid')}
              className={cn(
                "min-h-9 py-1.5 px-4 text-sm flex items-center gap-2 rounded-lg font-bold transition-all",
                viewMode === 'grid' 
                  ? "bg-white text-foreground shadow-sm" 
                  : "text-muted-foreground hover:text-foreground hover:bg-black/5"
              )}
            >
              <List className="w-4 h-4" />
              Grid
            </button>
          </div>

          <button 
            onClick={handleReload}
            className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 hover:text-brand-strong hover:bg-brand/5 transition-colors group shrink-0"
            title="Reload Data"
          >
            <RefreshCw className={cn("w-5 h-5", isReloading && "animate-spin text-brand-strong")} />
          </button>

          <button 
            type="button"
            onClick={() => openAdd()}
            className="min-h-9 py-1.5 px-4 text-sm flex items-center gap-2 bg-brand hover:bg-brand/90 text-white rounded-xl font-bold transition-colors shadow-sm shadow-brand/20 shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add Profile
          </button>
        </div>
      </div>

      {/* Content Area */}
      {viewMode === 'cards' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {paginatedProfiles.map(profile => (
            <div key={profile.id} className="bg-white rounded-3xl p-6 shadow-sm border border-border/50 hover:shadow-md hover:border-brand/20 transition-all flex flex-col group relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-bl from-brand/5 to-transparent rounded-bl-full" />
              
              <div className="flex justify-between items-start mb-6 relative z-10">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-500 flex items-center justify-center shrink-0 border border-blue-100 mt-1 group-hover:bg-brand group-hover:text-white transition-colors duration-300">
                    <Briefcase className="w-5 h-5" />
                  </div>
                  <div className="flex flex-col justify-center mt-1">
                    <h3 className="text-xl font-bold text-slate-800 leading-tight group-hover:text-brand-strong transition-colors line-clamp-1" title={profile.profileName}>{profile.profileName}</h3>
                  </div>
                </div>
              </div>

              <div className="relative z-10 flex-1">
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-bold text-slate-900 shrink-0">Main skill:</p>
                    <span className="text-sm font-semibold text-brand-strong">
                      {profile.primarySkill}
                    </span>
                  </div>

                  {profile.secondarySkills.length > 0 && (
                    <div>
                      <p className="text-xs font-bold text-slate-900 mb-2">Other skills</p>
                      <div className="flex flex-wrap gap-2">
                        {profile.secondarySkills.map((skill, idx) => (
                          <span key={idx} className="inline-flex px-2.5 py-1 bg-slate-50 text-slate-900 rounded-md text-xs font-semibold border border-slate-200">
                            {skill}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="relative z-10 mt-6 pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-slate-900 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-100">
                  <CalendarClock className="w-3.5 h-3.5 text-slate-900" />
                  <span className="text-xs font-bold">{profile.interviewsCount} Interviews</span>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => openEdit(profile)} className="min-h-7 py-1 px-3 text-xs flex items-center gap-1.5 hover:bg-slate-100 text-slate-900 hover:text-brand-strong rounded-lg font-bold transition-colors">
                    <FileEdit className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button 
                    onClick={() => handleDelete(profile.id)}
                    className="min-h-7 py-1 px-3 text-xs flex items-center gap-1.5 hover:bg-rose-50 text-slate-900 hover:text-rose-500 rounded-lg font-bold transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
          {filteredProfiles.length === 0 && (
            <div className="col-span-full py-20 flex flex-col items-center justify-center text-center bg-white rounded-3xl border border-border/50 border-dashed">
              <div className="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center mb-4">
                <Search className="w-8 h-8 text-slate-300" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">{isReloading && profiles.length === 0 ? 'Loading your profiles...' : profiles.length === 0 ? 'You have no skill profiles yet' : 'No profiles match your search'}</h3>
              {!isReloading && (
                <p className="text-slate-900 max-w-sm mt-1">{profiles.length === 0 ? 'Add the skills you can interview for. Candidates who booked them are shown to you.' : 'Try other words, or clear the search.'}</p>
              )}
              {!isReloading && profiles.length === 0 && (
                <button type="button" onClick={() => openAdd()} className="mt-4 min-h-9 py-1.5 px-4 text-sm inline-flex items-center gap-2 bg-brand hover:bg-brand/90 text-white rounded-xl font-bold shadow-sm shadow-brand/20">
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  Add Your First Profile
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        /* Grid (Table) View */
        <div className="bg-white rounded-3xl shadow-sm border border-border/50 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-slate-900 bg-slate-50/80 border-b border-border/50">
                <tr>
                  <th scope="col" className="px-6 py-4 font-bold">Profile Name</th>
                  <th scope="col" className="px-6 py-4 font-bold">Main Skill</th>
                  <th scope="col" className="px-6 py-4 font-bold">Other Skills</th>
                  <th scope="col" className="px-6 py-4 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {paginatedProfiles.map(profile => (
                  <tr key={profile.id} className="hover:bg-slate-50/50 transition-colors group">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex flex-col">
                        <span className="font-bold text-slate-800 text-base group-hover:text-brand-strong transition-colors">{profile.profileName}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="text-sm font-semibold text-brand-strong">
                        {profile.primarySkill}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-wrap gap-2">
                        {profile.secondarySkills.length > 0 ? (
                          profile.secondarySkills.map((skill, idx) => (
                            <span key={idx} className="inline-flex px-2 py-0.5 bg-slate-100 text-slate-900 rounded-md text-xs font-semibold border border-slate-200">
                              {skill}
                            </span>
                          ))
                        ) : (
                          <span className="text-slate-900 italic text-xs">None</span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button 
                          type="button"
                          onClick={() => openEdit(profile)}
                          aria-label={`Edit ${profile.profileName}`}
                          className="inline-flex items-center justify-center p-2 bg-slate-100 text-slate-900 hover:bg-slate-200 hover:text-brand-strong rounded-lg transition-colors"
                          title="Edit Profile"
                        >
                          <FileEdit className="w-4 h-4" />
                        </button>
                        <button 
                          onClick={() => handleDelete(profile.id)}
                          className="inline-flex items-center justify-center p-2 bg-rose-50 text-rose-500 hover:bg-rose-500 hover:text-white rounded-lg transition-colors"
                          title="Delete Profile"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredProfiles.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-6 py-12 text-center text-slate-900">
                      {profiles.length === 0 ? 'You have no skill profiles yet. Use "Add Profile" to add one.' : 'No profiles match your search.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Pagination Controls */}
      {totalPages > 1 && filteredProfiles.length > 0 && (
        <motion.div 
          layout
          className="flex items-center justify-between bg-white px-4 py-3 sm:px-6 rounded-2xl border border-border/50 shadow-sm mt-4 relative z-0"
        >
          <div className="hidden sm:flex sm:flex-1 sm:items-center sm:justify-between">
            <div>
              <p className="text-sm text-slate-900">
                Showing <span className="font-medium text-slate-900">{(currentPage - 1) * itemsPerPage + 1}</span> to <span className="font-medium text-slate-900">{Math.min(currentPage * itemsPerPage, filteredProfiles.length)}</span> of{' '}
                <span className="font-medium text-slate-900">{filteredProfiles.length}</span> results
              </p>
            </div>
            <div>
              <nav className="isolate inline-flex -space-x-px rounded-xl shadow-sm" aria-label="Pagination">
                <button
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="relative inline-flex items-center rounded-l-xl px-2 py-2 text-slate-900 ring-1 ring-inset ring-slate-200 hover:bg-slate-50 focus:z-20 focus:outline-offset-0 disabled:opacity-50 disabled:hover:bg-transparent transition-colors"
                >
                  <span className="sr-only">Previous</span>
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                
                {[...Array(totalPages)].map((_, idx) => {
                  const pageNumber = idx + 1;
                  const isCurrent = pageNumber === currentPage;
                  
                  if (
                    pageNumber === 1 || 
                    pageNumber === totalPages || 
                    (pageNumber >= currentPage - 1 && pageNumber <= currentPage + 1)
                  ) {
                    return (
                      <button
                        key={pageNumber}
                        onClick={() => setCurrentPage(pageNumber)}
                        className={`relative inline-flex items-center px-4 py-2 text-sm font-semibold ring-1 ring-inset ring-slate-200 focus:z-20 focus:outline-offset-0 transition-colors ${
                          isCurrent 
                            ? 'z-10 bg-brand text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand' 
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {pageNumber}
                      </button>
                    );
                  } else if (
                    pageNumber === currentPage - 2 || 
                    pageNumber === currentPage + 2
                  ) {
                    return (
                      <span key={pageNumber} className="relative inline-flex items-center px-4 py-2 text-sm font-semibold text-slate-900 ring-1 ring-inset ring-slate-200 focus:outline-offset-0">
                        ...
                      </span>
                    );
                  }
                  return null;
                })}

                <button
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="relative inline-flex items-center rounded-r-xl px-2 py-2 text-slate-900 ring-1 ring-inset ring-slate-200 hover:bg-slate-50 focus:z-20 focus:outline-offset-0 disabled:opacity-50 disabled:hover:bg-transparent transition-colors"
                >
                  <span className="sr-only">Next</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </nav>
            </div>
          </div>
        </motion.div>
      )}

      {/* Add Profile Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
              onClick={() => setIsModalOpen(false)}
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-border/50 max-h-[90vh] flex flex-col"
            >
              <div className="flex items-center justify-between p-6 border-b border-border/50 bg-slate-50/50 rounded-t-3xl">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-brand/10 text-brand-strong flex items-center justify-center border border-brand/20">
                    <Plus className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold font-heading">{editingId ? 'Edit Profile' : 'Add New Profile'}</h2>
                    <p className="text-xs text-slate-900 mt-0.5">A main skill and up to 6 other skills you can interview for</p>
                  </div>
                </div>
                <button 
                  onClick={() => setIsModalOpen(false)}
                  className="p-2 hover:bg-slate-200 rounded-xl text-slate-900 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <div className="p-6 space-y-6 overflow-y-auto">
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">Profile Name <span className="text-rose-500">*</span></label>
                    <input 
                      type="text" 
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      placeholder="e.g. Senior Frontend Engineer"
                      className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand transition-all shadow-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">Main Skill <span className="text-rose-500">*</span></label>
                    <SearchableSelect
                      options={skillOptions}
                      value={formPrimarySkill}
                      onChange={(val) => {
                        setFormPrimarySkill(val);
                        setAiRationale('');
                      }}
                      placeholder="Search and choose the main skill..."
                      icon={<Briefcase className="w-4 h-4 text-slate-900" />}
                      className="h-[46px]"
                    />
                  </div>

                  {formPrimarySkill && (
                    <div className="rounded-2xl bg-blue-50/70 border border-blue-100 p-4 space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-bold text-brand-strong">
                          <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                          Skill suggestions
                        </div>
                        <button
                          type="button"
                          onClick={handleSuggestProfile}
                          disabled={suggestAI.loading}
                          className="min-h-7 py-1 px-3 text-xs inline-flex items-center justify-center gap-1.5 bg-brand hover:bg-brand/90 disabled:opacity-60 text-white rounded-xl font-bold transition-colors"
                        >
                          {suggestAI.loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />}
                          {suggestAI.loading ? 'Suggesting...' : 'Suggest Name & Complementary Skills'}
                        </button>
                      </div>
                      {suggestAI.error && (
                        <p role="alert" className="text-xs font-medium text-rose-600">{suggestAI.error}</p>
                      )}
                      {aiRationale && !suggestAI.error && (
                        <p className="text-xs text-slate-900 leading-relaxed">{aiRationale}</p>
                      )}
                    </div>
                  )}
                </div>

                <div className="pt-6 border-t border-slate-100">
                  <div className="mb-4">
                    <h4 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                      <Layers className="w-4 h-4 text-brand-strong" />
                      Other Skills
                    </h4>
                    <p className="text-xs text-slate-900 mt-1">Add up to 6 additional skills (optional)</p>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-4">
                    {[0, 1, 2, 3, 4, 5].map(idx => (
                      <div key={idx} className="flex items-center gap-3">
                        <span className="w-6 h-6 rounded-full bg-slate-100 text-slate-900 flex items-center justify-center text-xs font-bold shrink-0">
                          {idx + 1}
                        </span>
                        <div className="flex-1">
                          <SearchableSelect
                            options={skillOptions}
                            value={formSecondarySkills[idx]}
                            onChange={(val) => updateSecondarySkill(idx, val)}
                            placeholder={`Skill ${idx + 1}...`}
                            className="h-11"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="p-6 bg-slate-50 border-t border-border/50 flex flex-wrap items-center justify-end gap-3 rounded-b-3xl">
                {formError && <p role="alert" className="mr-auto text-sm font-medium text-red-600">{formError}</p>}
                <button 
                  onClick={() => setIsModalOpen(false)}
                  className="min-h-9 py-1.5 px-4 text-sm bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 rounded-xl font-bold transition-colors shadow-sm"
                >
                  Cancel
                </button>
                <button 
                  onClick={handleSaveProfile}
                  disabled={saving}
                  className="min-h-9 py-1.5 px-4 text-sm bg-brand hover:bg-brand/90 text-white rounded-xl font-bold transition-all shadow-md shadow-brand/20 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save Profile'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
