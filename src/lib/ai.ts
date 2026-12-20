import { useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';

const MESSAGES: Record<string, string> = {
  daily_limit: "Today's AI limit has been reached. Try again tomorrow.",
  ai_unavailable: 'The AI service is busy right now. Try again in a minute.',
  sign_in: 'Your login has ended. Sign in again to use AI.',
  not_configured: 'This AI feature is not available yet.',
  // The deployed function is older than the app and does not know this feature.
  invalid_input: 'This AI feature is not available yet.',
};

const invokeEdge = async (body: object): Promise<{ data: any; code?: string }> => {
  if (!supabase) return { data: null, code: 'not_configured' };
  const { data, error } = await supabase.functions.invoke('interview-prep', { body });
  if (!error) return { data };
  const details = await (error.context as Response | undefined)?.json?.().catch(() => null);
  return { data: null, code: details?.error as string | undefined };
};

/**
 * Compatibility adapter when the deployed `interview-prep` Edge Function still runs an older
 * version that only accepts `skills`, `review`, `plan`, `resume`, `resumeCheck`, `feedback`, `jobPost`.
 */
async function callViaDeployedEndpoints(body: Record<string, any>): Promise<any | null> {
  if (body.cramSheet) {
    const rawSkills = (body.cramSheet.skills ?? []).slice(0, 6);
    if (rawSkills.length === 0) return null;
    const { data } = await invokeEdge({ skills: rawSkills });
    const qs: { skill: string; question: string; goodAnswer: string[] }[] = data?.questions ?? [];
    if (qs.length === 0) return null;
    return {
      cramSheet: {
        keyConcepts: qs.slice(0, 5).map((q) => `${q.skill}: ${q.goodAnswer?.[0] || q.question}`),
        rapidChecks: qs.slice(0, 4).map((q) =>
          q.goodAnswer?.[1] ? `${q.skill}: ${q.goodAnswer[1]}` : `Explain trade-offs for: ${q.question}`
        ),
        questionsToAsk: qs.slice(0, 3).map((q) => `How does your team approach ${q.skill} around: ${q.question.replace(/\?$/, '')}?`),
      },
    };
  }

  if (body.jobMatch) {
    const { job, candidate } = body.jobMatch;
    const resumeSummary = [
      candidate?.designation && `Current role: ${candidate.designation}`,
      candidate?.experience && `Experience: ${candidate.experience}`,
      candidate?.primarySkill && `Primary skill: ${candidate.primarySkill}`,
      Array.isArray(candidate?.skills) && candidate.skills.length ? `Skills: ${candidate.skills.join(', ')}` : '',
    ]
      .filter(Boolean)
      .join('. ') || 'Software engineering candidate.';
    const { data } = await invokeEdge({
      resumeCheck: {
        text: resumeSummary,
        job: { title: job.title, experience: job.experience || undefined, skills: (job.skills ?? []).slice(0, 20) },
      },
    });
    const rc = data?.resumeCheck;
    if (!rc) return null;
    const strengths: string[] = rc.strengths ?? [];
    const gaps: string[] = rc.gaps ?? [];
    const changes: { change: string; example: string }[] = rc.changes ?? [];
    return {
      jobMatch: {
        summary: `${strengths[0] || `Matched against ${job.title}.`} ${gaps[0] ? `Key area to address: ${gaps[0]}` : ''}`.trim(),
        transferableSkills: strengths.length ? strengths : [`Background in ${candidate?.primarySkill || 'core engineering'} maps to ${job.title}.`],
        blockers: gaps,
        introNote: changes[0]?.example || strengths.join(' ') || `I bring experience in ${(candidate?.skills ?? []).slice(0, 4).join(', ')} suited for ${job.title}.`,
      },
    };
  }

  if (body.pitch) {
    const { targetRole, designation, experience, primarySkill, skills } = body.pitch;
    const { data } = await invokeEdge({
      resumeCheck: {
        text: `Role: ${designation || targetRole}. Experience: ${experience || 'Relevant experience'}. Primary skill: ${primarySkill || targetRole}. Skills: ${(skills ?? []).join(', ') || targetRole}.`,
        job: { title: targetRole, experience: experience || undefined, skills: (skills?.length ? skills : [primarySkill || targetRole]).slice(0, 20) },
      },
    });
    const rc = data?.resumeCheck;
    if (!rc) return null;
    const coreSkills = (skills?.length ? skills : [primarySkill || targetRole]).slice(0, 4).join(', ');
    const expText = experience ? `${experience} of experience` : 'hands-on experience';
    return {
      pitch: {
        scripts: [
          {
            tone: 'Technical Focus',
            script: `Currently, I work with ${coreSkills} backed by ${expText}. ${rc.strengths?.[0] ?? ''} Now I am looking to bring that technical depth to a ${targetRole} role where I can solve high-impact architecture and delivery challenges.`.trim(),
          },
          {
            tone: 'Concise Present-Past-Future',
            script: `I am a ${designation || targetRole} specializing in ${primarySkill || coreSkills}. Previously, I delivered projects requiring ${(rc.changes?.[0]?.example || coreSkills)}. Next, I want to join a team hiring for ${targetRole} to scale reliable products.`.trim(),
          },
          {
            tone: 'Growth & Ownership',
            script: `With ${expText} across ${coreSkills}, my focus has been shipping clean, maintainable work. ${rc.strengths?.[1] ?? rc.changes?.[0]?.change ?? ''} Stepping into ${targetRole} is the right next step to multiply my impact.`.trim(),
          },
        ],
      },
    };
  }

  if (body.starCoach) {
    const { notes, targetSkill } = body.starCoach;
    const { data } = await invokeEdge({
      feedback: { skill: (targetSkill || 'Problem Solving').slice(0, 60), interviewType: 'Behavioral STAR', notes: String(notes).slice(0, 3000) },
    });
    const fb = data?.feedback;
    if (!fb) return null;
    return {
      starCoach: {
        situation: `In a project focused on ${targetSkill || 'key delivery'}, the team faced the challenge described in your notes.`,
        task: `You took ownership of resolving the bottleneck and delivering a reliable outcome.`,
        action: fb.didWell || notes.slice(0, 250),
        result: fb.workOn || 'Summarized key outcomes; add one concrete metric (latency, revenue, or time saved) to make it stand out.',
        metricPrompts: [
          'What measurable percentage improved (latency, error rate, speed, or adoption)?',
          'How many users, requests, or teammates were impacted by your change?',
        ],
        answersQuestions: [
          `Tell me about a challenging ${targetSkill || 'technical'} problem you solved.`,
          'Describe a time you took ownership under tight constraints.',
        ],
      },
    };
  }

  if (body.bulletRewrite) {
    const { targetRole, bullets, skills } = body.bulletRewrite;
    const { data } = await invokeEdge({
      resumeCheck: {
        text: (bullets ?? []).join('\n'),
        job: { title: targetRole, skills: (skills?.length ? skills : [targetRole]).slice(0, 20) },
      },
    });
    const rc = data?.resumeCheck;
    if (!rc) return null;
    const changes: { change: string; example: string }[] = rc.changes ?? [];
    return {
      bulletRewrite: {
        targetRoleSummary: (rc.strengths ?? []).join(' ') || `Focused your bullets on measurable outcomes relevant to ${targetRole}.`,
        highlightSkills: (skills ?? []).slice(0, 6),
        rewrites: (changes.length ? changes : [{ change: 'Lead with an action verb and metric', example: bullets[0] }]).map((c, idx) => ({
          original: bullets[idx] ?? bullets[0],
          improved: c.example,
          reason: c.change,
        })),
      },
    };
  }

  if (body.debrief) {
    const rawSkills = (body.debrief.skills ?? []).slice(0, 6);
    if (rawSkills.length === 0) return null;
    const summaryNotes = rawSkills
      .map((s: any) => `${s.name} (score ${s.score ?? 'N/A'}/5): ${s.workOn || 'Needs deeper examples'}`)
      .join('\n')
      .slice(0, 3000);
    const { data } = await invokeEdge({
      feedback: { skill: rawSkills[0].name.slice(0, 60), interviewType: 'Scorecard Debrief', notes: summaryNotes },
    });
    const fb = data?.feedback;
    if (!fb) return null;
    return {
      debrief: {
        overallTakeaway: `${fb.didWell || ''} ${fb.workOn || ''}`.trim() || 'Review the highest-leverage gaps below to move from good to 5/5.',
        skillBreakdowns: rawSkills.map((s: any) => ({
          skill: s.name,
          expectationGap: s.workOn || `At ${s.score ?? 3}/5, interviewers look for deeper real-world trade-offs and edge-case reasoning in ${s.name}.`,
          fiveMinuteDrill: `Spend 5 minutes explaining a real failure mode, scalability bottleneck, and trade-off in ${s.name} aloud without notes.`,
        })),
      },
    };
  }

  if (body.viewInsight) {
    const { views, skills } = body.viewInsight;
    const unlocked = views.filter((v: any) => v.hasAccess);
    const topRole = views[0]?.designation || 'Target Role';
    const text = `Profile viewed ${views.length} times (${unlocked.length} unlocked) by: ${views.map((v: any) => `${v.company} (${v.designation}, ${v.hasAccess ? 'unlocked' : 'limited'})`).join('; ')}. Candidate skills: ${(skills ?? []).join(', ')}.`.slice(0, 19_000);
    const { data } = await invokeEdge({
      resumeCheck: { text, job: { title: topRole, skills: (skills?.length ? skills : [topRole]).slice(0, 20) } },
    });
    const rc = data?.resumeCheck;
    if (!rc) return null;
    return {
      viewInsight: {
        summary: `${views.length} profile views recorded (${unlocked.length} unlocked). ${(rc.strengths ?? [])[0] ?? ''}`.trim(),
        unlockDrivers: rc.strengths?.length ? rc.strengths : views.slice(0, 3).map((v: any) => `${v.company} viewed for ${v.designation}`),
        profileTweaks: rc.gaps?.length ? rc.gaps : ['Add quantifiable project outcomes and explicit tech keywords to raise unlock conversions.'],
        targetCompaniesTip: rc.changes?.[0]?.change || `Apply directly to active ${topRole} openings matching your primary skills.`,
      },
    };
  }

  if (body.skillRoi) {
    const { candidateSkills, openJobs } = body.skillRoi;
    const have = new Set((candidateSkills ?? []).map((s: string) => s.toLowerCase()));
    const demandCounts = new Map<string, { label: string; count: number }>();
    for (const j of openJobs ?? []) {
      for (const sk of j.skills ?? []) {
        const key = String(sk).toLowerCase();
        if (!have.has(key)) {
          const prev = demandCounts.get(key);
          demandCounts.set(key, { label: sk, count: (prev?.count ?? 0) + 1 });
        }
      }
    }
    const topMissing = [...demandCounts.values()].sort((a, b) => b.count - a.count).slice(0, 4);
    const targetSkills = topMissing.length ? topMissing.map((m) => m.label) : (candidateSkills ?? []).slice(0, 4);
    const { data } = await invokeEdge({
      resumeCheck: {
        text: `Candidate skills: ${(candidateSkills ?? []).join(', ') || 'General engineering'}`,
        job: { title: 'Live Platform Roles', skills: targetSkills.slice(0, 20) },
      },
    });
    const rc = data?.resumeCheck;
    if (!rc) return null;
    return {
      skillRoi: {
        strategyNote: (rc.gaps?.[0] || rc.strengths?.[0] || `Analyzed ${openJobs.length} open jobs on the platform to rank high-leverage next skills.`),
        topSkills: (topMissing.length ? topMissing : targetSkills.map((label: string) => ({ label, count: 1 }))).map((item, idx) => ({
          skill: item.label,
          matchingJobsCount: item.count,
          reason: rc.gaps?.[idx] || `Requested by ${item.count} active open ${item.count === 1 ? 'role' : 'roles'} right now.`,
          nextStep: rc.changes?.[idx]?.change || `Build one small verifiable demo using ${item.label} and add it to your profile.`,
        })),
      },
    };
  }

  if (body.scheduleRecommend) {
    const { designation, candidateSkills, availableSkills, pastScores, openJobs } = body.scheduleRecommend;
    const avail: string[] = availableSkills ?? [];
    if (avail.length < 4) return null;
    const weakPast = (pastScores ?? []).slice().sort((a: any, b: any) => (a.score ?? 5) - (b.score ?? 5))[0]?.name;
    const jobDemand = new Map<string, number>();
    for (const j of openJobs ?? []) {
      for (const sk of j.skills ?? []) {
        const match = avail.find((a) => a.toLowerCase() === String(sk).toLowerCase());
        if (match) jobDemand.set(match, (jobDemand.get(match) ?? 0) + 1);
      }
    }
    const rankedAvail = [...avail].sort((a, b) => {
      const aWeak = weakPast && a.toLowerCase() === weakPast.toLowerCase() ? 100 : 0;
      const bWeak = weakPast && b.toLowerCase() === weakPast.toLowerCase() ? 100 : 0;
      const aMine = (candidateSkills ?? []).some((s: string) => s.toLowerCase() === a.toLowerCase()) ? 10 : 0;
      const bMine = (candidateSkills ?? []).some((s: string) => s.toLowerCase() === b.toLowerCase()) ? 10 : 0;
      return (bWeak + (jobDemand.get(b) ?? 0) * 5 + bMine) - (aWeak + (jobDemand.get(a) ?? 0) * 5 + aMine);
    });
    const primarySkill = rankedAvail[0];
    const secondarySkills = rankedAvail.slice(1, 5);
    const { data } = await invokeEdge({
      resumeCheck: {
        text: `Role: ${designation || 'Candidate'}. Skills: ${(candidateSkills ?? []).join(', ')}. Weakest score: ${weakPast || 'None'}.`,
        job: { title: designation || 'Recommended Technical Stack', skills: [primarySkill, ...secondarySkills] },
      },
    });
    const rc = data?.resumeCheck;
    if (!rc) return null;
    return {
      scheduleRecommend: {
        rationale: rc.strengths?.[0] || `Selected ${primarySkill} as primary focus paired with ${secondarySkills.slice(0, 3).join(', ')} based on your profile and active demand.`,
        primarySkill,
        secondarySkills,
      },
    };
  }

  if (body.scheduleScope) {
    const { primarySkill, secondarySkills, designation } = body.scheduleScope;
    const rawSkills = [primarySkill, ...(secondarySkills ?? [])]
      .filter(Boolean)
      .slice(0, 6)
      .map((name: string) => ({ name }));
    const { data } = await invokeEdge({ skills: rawSkills });
    const qs: { skill: string; question: string; goodAnswer: string[] }[] = data?.questions ?? [];
    if (qs.length === 0) return null;
    return {
      scheduleScope: {
        timeBreakdown: [
          { segment: 'Primary Deep-Dive', minutes: '30 mins', focus: `${primarySkill} core architecture, hands-on design, and real trade-offs` },
          { segment: 'Supporting Stack', minutes: '20 mins', focus: `Applied scenarios across ${(secondarySkills ?? []).slice(0, 3).join(', ')}` },
          { segment: 'Wrap-up & Q&A', minutes: '10 mins', focus: `End-to-end debugging approach for ${designation || 'your level'} and candidate questions` },
        ],
        sampleTopics: qs.slice(0, 4).map((q) => `${q.skill}: ${q.question}`),
        tip: qs[0]?.goodAnswer?.[0] ? `Anchor answers with concrete examples: ${qs[0].goodAnswer[0]}` : 'Walk through trade-offs clearly before jumping into implementation.',
      },
    };
  }

  if (body.scheduleRolePreset) {
    const { roleTitle, jobSkills, availableSkills } = body.scheduleRolePreset;
    const avail: string[] = availableSkills ?? [];
    if (avail.length < 4) return null;
    const matches = (jobSkills ?? [])
      .map((sk: string) => avail.find((a) => a.toLowerCase() === String(sk).toLowerCase() || a.toLowerCase().includes(String(sk).toLowerCase())))
      .filter((x: string | undefined): x is string => Boolean(x));
    const uniqueOrdered = [...new Set([...matches, ...avail])];
    const primarySkill = uniqueOrdered[0];
    const secondarySkills = uniqueOrdered.slice(1, 5);
    const { data } = await invokeEdge({
      resumeCheck: {
        text: `Preparing for target role: ${roleTitle}.`,
        job: { title: roleTitle, skills: [primarySkill, ...secondarySkills] },
      },
    });
    const rc = data?.resumeCheck;
    if (!rc) return null;
    return {
      scheduleRolePreset: {
        rationale: rc.strengths?.[0] || `Mapped ${roleTitle} requirements to ${primarySkill} plus ${secondarySkills.slice(0, 3).join(', ')}.`,
        primarySkill,
        secondarySkills,
      },
    };
  }

  if (body.scheduleRoadmap) {
    const { primarySkill, skills, daysUntil } = body.scheduleRoadmap;
    const rawSkills = (skills ?? [primarySkill]).slice(0, 6).map((name: string) => ({ name }));
    const { data } = await invokeEdge({ skills: rawSkills });
    const qs: { skill: string; question: string; goodAnswer: string[] }[] = data?.questions ?? [];
    if (qs.length === 0) return null;
    const days = [
      {
        dayLabel: daysUntil <= 1 ? 'Next 12 Hours' : 'Day 1 (Today)',
        focus: `${primarySkill} Core Concepts & Architecture`,
        checklist: [
          qs[0]?.goodAnswer?.[0] || `Review core fundamentals of ${primarySkill}`,
          `Practice answering: ${qs[0]?.question || `${primarySkill} trade-offs`}`,
        ],
      },
      {
        dayLabel: daysUntil <= 2 ? 'Before Joining' : `Day ${Math.min(daysUntil, 2)}`,
        focus: `Supporting Stack & Trade-offs (${rawSkills.slice(1, 4).map((s: any) => s.name).join(', ')})`,
        checklist: [
          qs[1]?.goodAnswer?.[0] || `Drill ${rawSkills[1]?.name ?? primarySkill} real project examples`,
          qs[2]?.question ? `Prepare concise example for: ${qs[2].question}` : 'Time-box two 60-second STAR project walkthroughs',
        ],
      },
    ];
    if (daysUntil >= 3) {
      days.push({
        dayLabel: 'Interview Day',
        focus: 'Final Cram Sheet & Mic/Camera Check',
        checklist: [
          'Run the 5-min Cram Sheet on your Dashboard right before joining',
          'Prepare 2 thoughtful questions for the interviewer',
        ],
      });
    }
    return {
      scheduleRoadmap: {
        summary: `With ${daysUntil} ${daysUntil === 1 ? 'day' : 'days'} until your slot, focus first on ${primarySkill} depth and then supporting stack scenarios.`,
        days,
      },
    };
  }

  if (body.interviewerGuide) {
    const { skills, experience } = body.interviewerGuide;
    const rawSkills = (skills ?? []).slice(0, 6).map((name: string) => ({ name }));
    if (rawSkills.length === 0) return null;
    const { data } = await invokeEdge({ skills: rawSkills });
    const qs: { skill: string; question: string; goodAnswer: string[] }[] = data?.questions ?? [];
    if (qs.length === 0) return null;
    return {
      interviewerGuide: {
        focusPlan: `Spend 30 mins on ${skills[0]} deep-dive, 20 mins on ${skills.slice(1, 3).join(', ') || 'supporting topics'}, and 10 mins on ${experience ? `${experience} trade-offs` : 'wrap-up Q&A'}.`,
        questions: qs.slice(0, 4).map((q) => ({
          skill: q.skill,
          question: q.question,
          strongSignal: q.goodAnswer?.[0] || `Clear architecture trade-offs and concrete production reasoning in ${q.skill}.`,
          weakSignal: q.goodAnswer?.[1] ? `Misses ${q.goodAnswer[1].toLowerCase()}` : `Surface-level definitions without practical edge cases in ${q.skill}.`,
        })),
      },
    };
  }

  if (body.feedbackCheck) {
    const { scores, didWell, workOn } = body.feedbackCheck;
    const vals = Object.values(scores ?? {}).map(Number).filter((n) => !Number.isNaN(n));
    const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 3;
    const { data } = await invokeEdge({
      feedback: {
        skill: Object.keys(scores ?? {})[0] || 'Technical Evaluation',
        interviewType: 'Calibration Check',
        notes: `Scores avg ${avg.toFixed(1)}/5. Strengths: ${didWell}. Gaps: ${workOn}`.slice(0, 3000),
      },
    });
    const fb = data?.feedback;
    if (!fb) return null;
    const minScore = vals.length ? Math.min(...vals) : 3;
    const maxScore = vals.length ? Math.max(...vals) : 3;
    const needsReview = (avg >= 4.2 && workOn.trim().length > didWell.trim().length) || (avg <= 2.5 && didWell.trim().length > workOn.trim().length) || (didWell.trim().length < 25 || workOn.trim().length < 25);
    return {
      feedbackCheck: {
        status: needsReview ? 'review' : 'aligned',
        headline: needsReview
          ? `Scores (${minScore}-${maxScore}/5) may benefit from tighter evidence alignment.`
          : `Scores (avg ${avg.toFixed(1)}/5) align well with your written strengths and gaps.`,
        suggestion: fb.workOn || 'Ensure each 4-5 or 1-2 rating cites one specific example observed during the interview.',
      },
    };
  }

  if (body.pickupMatch) {
    const { panelistSkills, bookedCountOnDay, request } = body.pickupMatch;
    const { skills, experience } = request ?? {};
    const { data } = await invokeEdge({
      resumeCheck: {
        text: `Panelist skills: ${(panelistSkills ?? []).join(', ') || 'General engineering'}. Already booked on day: ${bookedCountOnDay ?? 0}.`,
        job: { title: `${skills?.[0] || 'Technical'} Interview`, experience: experience || undefined, skills: (skills ?? []).slice(0, 20) },
      },
    });
    const rc = data?.resumeCheck;
    if (!rc) return null;
    return {
      pickupMatch: {
        fitSummary: rc.strengths?.[0] || `Covers ${(skills ?? []).join(', ')} with ${bookedCountOnDay ?? 0} existing slots on this date.`,
        depthExpectation: experience ? `Candidate has ${experience} experience — evaluate architectural decisions and edge-case handling.` : 'Probe fundamentals first, then escalate to practical debugging scenarios.',
        focusTips: (rc.changes ?? []).map((c: any) => c.change).slice(0, 3).length
          ? (rc.changes ?? []).map((c: any) => c.change).slice(0, 3)
          : [`Start with ${skills?.[0] || 'primary skill'} fundamentals before combining supporting skills.`],
      },
    };
  }

  if (body.panelistProfile) {
    const { primarySkill, catalogSkills, notes } = body.panelistProfile;
    const avail: string[] = catalogSkills ?? [];
    const { data } = await invokeEdge({
      resumeCheck: {
        text: `Interviewer primary skill: ${primarySkill}. Background notes: ${notes || primarySkill}.`,
        job: { title: `${primarySkill} Interview Panelist`, skills: avail.slice(0, 20) },
      },
    });
    const rc = data?.resumeCheck;
    if (!rc) return null;
    const secondary = avail.filter((s) => s.toLowerCase() !== primarySkill.toLowerCase()).slice(0, 5);
    return {
      panelistProfile: {
        profileName: `${primarySkill} Specialist`,
        secondarySkills: secondary,
        rationale: rc.strengths?.[0] || `Pairs ${primarySkill} with high-frequency complementary skills (${secondary.slice(0, 3).join(', ')}).`,
      },
    };
  }

  if (body.scheduleDemand) {
    const { panelistSkills, openRequests } = body.scheduleDemand;
    const bySlot = new Map<string, { date: string; timeSlot: string; count: number; skills: string[] }>();
    for (const r of openRequests ?? []) {
      const k = `${r.date}|${r.timeSlot}`;
      const prev = bySlot.get(k);
      bySlot.set(k, {
        date: r.date,
        timeSlot: r.timeSlot,
        count: (prev?.count ?? 0) + 1,
        skills: [...new Set([...(prev?.skills ?? []), ...(r.skills ?? [])])],
      });
    }
    const topSlots = [...bySlot.values()].sort((a, b) => b.count - a.count).slice(0, 3);
    if (topSlots.length === 0) return null;
    const { data } = await invokeEdge({
      resumeCheck: {
        text: `Panelist evaluates: ${(panelistSkills ?? []).join(', ') || 'General engineering'}.`,
        job: { title: 'Open Interview Queue', skills: topSlots[0].skills.slice(0, 20) },
      },
    });
    const rc = data?.resumeCheck;
    if (!rc) return null;
    return {
      scheduleDemand: {
        summary: rc.strengths?.[0] || `Found ${openRequests.length} waiting interview requests across ${topSlots.length} peak windows.`,
        recommendedSlots: topSlots.map((s) => ({
          date: s.date,
          timeSlot: s.timeSlot,
          waitingCount: s.count,
          reason: `${s.count} waiting ${s.count === 1 ? 'candidate' : 'candidates'} requesting ${s.skills.slice(0, 3).join(', ')}.`,
        })),
      },
    };
  }

  if (body.adminBriefing) {
    const { scope, summaryData } = body.adminBriefing;
    const flatText = typeof summaryData === 'string' ? summaryData : JSON.stringify(summaryData).slice(0, 4000);
    const { data } = await invokeEdge({
      resumeCheck: {
        text: `Operational Scope: ${scope}. Snapshot: ${flatText}`,
        job: { title: `${scope} Operations Review`, skills: ['SLA Compliance', 'Pipeline Velocity', 'Escalation Resolution', 'Panel Coverage'] },
      },
    });
    const rc = data?.resumeCheck;
    if (!rc) return null;
    const hasRisk = (rc.gaps ?? []).length > 1;
    return {
      adminBriefing: {
        headline: rc.strengths?.[0] || `${scope} snapshot analyzed across active platform entities.`,
        riskLevel: hasRisk ? 'Moderate' : 'Low',
        highlights: [...(rc.strengths ?? []), ...(rc.gaps ?? [])].slice(0, 4),
        nextActions: (rc.changes ?? []).map((c: any) => c.change).slice(0, 4).length
          ? (rc.changes ?? []).map((c: any) => c.change).slice(0, 4)
          : ['Review open escalations and prioritize today’s pending follow-ups.'],
      },
    };
  }

  if (body.escalationTriage) {
    const { company, severity, status, title, description } = body.escalationTriage;
    const { data } = await invokeEdge({
      feedback: {
        skill: `${company || 'Client'} Escalation`,
        interviewType: `Severity: ${severity} (${status})`,
        notes: `Escalation title: ${title}. Details: ${description || title}. Summarize root cause constructively and outline client resolution communication.`,
      },
    });
    const fb = data?.feedback;
    if (!fb) return null;
    const sevNorm = String(severity || 'medium').toLowerCase();
    const severitySuggestion = sevNorm === 'critical' ? 'Critical' : sevNorm === 'high' ? 'High' : sevNorm === 'low' ? 'Low' : 'Medium';
    return {
      escalationTriage: {
        severitySuggestion,
        rootCause: fb.workOn || `Escalation triggered on ${title} requiring coordinator ownership and SLA alignment.`,
        clientReplyDraft: `Thank you for flagging "${title}". Our operations team is actively reviewing the panel timeline and candidate coordination details. We have scheduled a priority follow-up and will share confirmed resolution updates shortly.`,
        nextSteps: [
          'Verify interview panelist availability and candidate responsiveness log.',
          fb.didWell || 'Log status update and set a confirmed follow-up date with the Account Manager.',
          'Notify client point of contact once corrective slot/action is locked.',
        ],
      },
    };
  }

  if (body.followupCoach) {
    const { entityType, title, notes, dueDate, status } = body.followupCoach;
    const { data } = await invokeEdge({
      feedback: {
        skill: `${entityType || 'Operations'} Follow-up`,
        interviewType: `Due: ${dueDate || 'Today'} (${status})`,
        notes: `Follow-up: ${title}. Notes: ${notes || 'Standard pending check-in'}. Provide actionable follow-up approach.`,
      },
    });
    const fb = data?.feedback;
    if (!fb) return null;
    const isUrgent = Boolean(dueDate && dueDate <= new Date().toISOString().slice(0, 10) && String(status).toLowerCase() === 'pending');
    return {
      followupCoach: {
        urgencyLevel: isUrgent ? 'Urgent' : 'Standard',
        reason: fb.workOn || `Scheduled for ${dueDate || 'today'} (${status}) on ${entityType}.`,
        outreachScript: `Hi, following up regarding "${title}". Wanted to confirm the latest status and close any pending action items today so the hiring pipeline stays on track.`,
        nextStep: fb.didWell || 'Call/message stakeholder, log notes in audit history, and update status once confirmed.',
      },
    };
  }

  if (body.ratingAudit) {
    const { skill, rating, softRating, feedback, isGenuine, recommend } = body.ratingAudit;
    const { data } = await invokeEdge({
      resumeCheck: {
        text: `Skill: ${skill}. Tech rating: ${rating}/5. Soft rating: ${softRating}/5. Genuine: ${isGenuine}. Recommend: ${recommend}. Feedback: ${feedback || 'None provided'}`,
        job: { title: `${skill} Rating Audit`, skills: [skill, 'Communication', 'Evaluation Evidence'] },
      },
    });
    const rc = data?.resumeCheck;
    if (!rc) return null;
    const flags: string[] = [];
    if (!String(feedback || '').trim()) flags.push('Overall feedback text is empty — add concise evidence supporting the numeric score.');
    if (Math.abs(Number(rating || 0) - Number(softRating || 0)) >= 2) flags.push('Technical and Soft Skill scores differ by 2+ points — double-check weighting.');
    if (Number(rating || 0) >= 4 && !recommend) flags.push('Score is 4+ but Recommend Candidate is unchecked — verify decision.');
    if (!isGenuine) flags.push('Marked as non-genuine interview — confirm integrity notes before locking.');
    return {
      ratingAudit: {
        alignmentSummary: rc.strengths?.[0] || `Evaluated ${skill} at ${rating}/5 (Soft: ${softRating}/5).`,
        flags: flags.length > 0 ? flags : (rc.gaps ?? []).slice(0, 2),
        calibrationTip: rc.changes?.[0]?.change || 'Ensure written feedback cites specific strengths and areas to improve.',
      },
    };
  }

  if (body.taxonomySuggest) {
    const { mode, contextLabel, existingItems } = body.taxonomySuggest;
    const existingSet = new Set((existingItems ?? []).map((x: string) => String(x).toLowerCase()));
    const { data } = await invokeEdge({
      skills: [{ name: String(contextLabel).slice(0, 60), workOn: `Mode: ${mode}. Avoid: ${(existingItems ?? []).slice(0, 8).join(', ')}` }],
    });
    const qs: { skill: string; question: string; goodAnswer: string[] }[] = data?.questions ?? [];
    if (qs.length === 0) return null;
    const curated = qs
      .filter((q) => !existingSet.has(q.question.toLowerCase()))
      .slice(0, 4)
      .map((q, idx) => ({
        title: mode === 'interview_rounds'
          ? `Round ${idx + 1}: ${q.skill} ${idx === 0 ? 'Screening' : idx === 1 ? 'Architecture' : 'Scenario Lab'}`
          : mode === 'topics'
          ? (q.goodAnswer?.[0] || q.question).slice(0, 45)
          : `${contextLabel} — ${q.goodAnswer?.[0]?.split(' ').slice(0, 3).join(' ') || `Track ${idx + 1}`}`,
        subtitle: mode === 'interview_rounds' ? (idx === 2 ? 'Managerial' : 'Technical') : contextLabel,
        description: q.question,
      }));
    return {
      taxonomySuggest: {
        summary: `Generated ${curated.length} structured ${mode.replace(/_/g, ' ')} suggestions for ${contextLabel}.`,
        suggestions: curated,
      },
    };
  }

  if (body.candidateTriage) {
    const { mode, subject } = body.candidateTriage;
    const subText = JSON.stringify(subject).slice(0, 4000);
    const skillsList: string[] = Array.isArray(subject?.skills) && subject.skills.length
      ? subject.skills.slice(0, 10)
      : [subject?.primarySkill || 'Software Engineering'];
    const { data } = await invokeEdge({
      resumeCheck: {
        text: `Admin review mode: ${mode}. Subject details: ${subText}`,
        job: { title: `${subject?.company || subject?.role || 'Target Pipeline'} Readiness`, skills: skillsList },
      },
    });
    const rc = data?.resumeCheck;
    if (!rc) return null;
    return {
      candidateTriage: {
        summary: rc.strengths?.[0] || `Reviewed ${subject?.name || 'record'} for ${mode.replace(/_/g, ' ')}.`,
        strengths: (rc.strengths ?? []).slice(0, 3),
        watchouts: (rc.gaps ?? []).slice(0, 3),
        recommendation: rc.changes?.[0]?.change || 'Proceed with next workflow milestone once verified details are confirmed.',
      },
    };
  }

  return null;
}

/** Asks the AI function. Throws an Error whose message can be shown to the user. */
export async function callAI(body: object, fallback: string) {
  if (!supabase) throw new Error(fallback);
  const { data, code } = await invokeEdge(body);
  if (data) return data;
  if (code === 'invalid_input') {
    const adapted = await callViaDeployedEndpoints(body as Record<string, any>);
    if (adapted) return adapted;
  }
  throw new Error((code && MESSAGES[code]) ?? fallback);
}

/** Loading and error state for one AI action. A second call is ignored while one is running. */
export function useAI(fallback: string) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const busy = useRef(false);

  const run = async (action: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    setError('');
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : fallback);
    } finally {
      busy.current = false;
      setLoading(false);
    }
  };

  return { loading, error, run };
}
