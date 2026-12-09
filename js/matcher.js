/**
 * Pure deterministic opportunity matching, deadline feasibility,
 * and week-by-week preparation schedule generator.
 *
 * Uses location-agnostic ISO calendar dates (YYYY-MM-DD) with pure UTC
 * day arithmetic (or Temporal.PlainDate when available) to avoid timezone drift.
 */

const DAY_MS = 86_400_000;

export function todayISO(now = new Date()) {
  if (globalThis.Temporal?.Now?.plainDateISO) {
    return globalThis.Temporal.Now.plainDateISO().toString();
  }
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseCalendarDate(iso) {
  if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split("-").map(Number);
  const utc = Date.UTC(y, m - 1, d);
  const check = new Date(utc);
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() + 1 !== m ||
    check.getUTCDate() !== d
  ) {
    return null;
  }
  return { year: y, month: m, day: d, utc };
}

export function daysBetween(startIso, endIso) {
  const a = parseCalendarDate(startIso);
  const b = parseCalendarDate(endIso);
  if (!a || !b) return null;
  return Math.round((b.utc - a.utc) / DAY_MS);
}

export function addDaysISO(iso, deltaDays) {
  const parsed = parseCalendarDate(iso);
  if (!parsed) return null;
  const shifted = new Date(parsed.utc + deltaDays * DAY_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatReadableDate(iso) {
  const parsed = parseCalendarDate(iso);
  if (!parsed) return String(iso ?? "");
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(parsed.utc));
}

export function normalizeTokens(listOrText) {
  const raw = Array.isArray(listOrText)
    ? listOrText
    : String(listOrText ?? "").split(/[,;\n]+/);
  const seen = new Set();
  const out = [];
  for (const item of raw) {
    const clean = String(item).trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

export function createDefaultProfile() {
  return {
    skills: ["React", "Python", "JavaScript", "APIs"],
    interests: ["AI hackathons", "Open agentic web", "Developer tools"],
    goal: "Ship a winning AI hackathon prototype without burning out on coursework",
    weeklyHours: 8,
  };
}

export function createStarterOpportunities(baseToday = todayISO()) {
  return [
    {
      id: "opp-agentic-web-sprint",
      title: "Open Agentic Web Challenge",
      category: "AI Hackathon",
      source: "Starter Board",
      url: "https://worldwideagenticweb.org/",
      deadline: addDaysISO(baseToday, 28),
      estimatedHours: 24,
      requiredSkills: ["React", "Python", "JavaScript", "AI Agents"],
      tags: ["AI hackathons", "Open agentic web", "Browser runtime"],
      prize: "Main Challenge Track",
      notes: "Build a browser-native agentic website conforming to MVP Profile 0.3.",
    },
    {
      id: "opp-flash-rag-jam",
      title: "48h Real-Time AI Agents Sprint",
      category: "AI Hackathon",
      source: "Starter Board",
      url: "https://deadline-desk-agent.pages.dev/",
      deadline: addDaysISO(baseToday, 4),
      estimatedHours: 18,
      requiredSkills: ["Python", "React", "AI Agents"],
      tags: ["AI hackathons", "LLM workflows"],
      prize: "$3,000 Prize Pool",
      notes: "Great technical overlap, but submission closes in only a few days.",
    },
    {
      id: "opp-devtools-bounty",
      title: "Open-Source WebMCP Validator Bounty",
      category: "Dev Bounty",
      source: "Starter Board",
      url: "https://jdz-green.github.io/bounty-desk/",
      deadline: addDaysISO(baseToday, 21),
      estimatedHours: 15,
      requiredSkills: ["JavaScript", "TypeScript", "Testing"],
      tags: ["Developer tools", "Open agentic web"],
      prize: "$800 Bounty",
      notes: "Moderate skill overlap; comfortably achievable within an 8 hr/week schedule.",
    },
    {
      id: "opp-full-stack-civic",
      title: "Civic Data Compass Buildathon",
      category: "Buildathon",
      source: "Starter Board",
      url: "https://deadline-desk-agent.pages.dev/",
      deadline: addDaysISO(baseToday, 35),
      estimatedHours: 32,
      requiredSkills: ["Python", "React", "Data Visualization"],
      tags: ["AI hackathons", "Public data"],
      prize: "$5,000 + Mentorship",
      notes: "Five-week runway lets you pace build and polish at ~6.4 hrs/week.",
    },
    {
      id: "opp-rust-zk-systems",
      title: "Zero-Knowledge Kernel Proof Contest",
      category: "Systems Contest",
      source: "Starter Board",
      url: "https://jdz-green.github.io/bounty-desk/",
      deadline: addDaysISO(baseToday, 14),
      estimatedHours: 36,
      requiredSkills: ["Rust", "Cryptography", "C++"],
      tags: ["Systems", "ZK Proofs"],
      prize: "$10,000 Grant",
      notes: "Requires Rust/ZK stack and 18 hrs/week — steep mismatch for current profile.",
    },
  ];
}

function tokenMatches(userToken, targetToken) {
  const a = userToken.toLowerCase();
  const b = targetToken.toLowerCase();
  return a === b || a.includes(b) || b.includes(a);
}

/**
 * Deterministically score and classify a single opportunity against a profile.
 */
export function scoreOpportunity(opportunity, profile, baseToday = todayISO()) {
  const userSkills = normalizeTokens(profile.skills);
  const userInterests = normalizeTokens(profile.interests);
  const goalText = String(profile.goal ?? "").toLowerCase();
  const weeklyBudget = Math.max(1, Number(profile.weeklyHours) || 1);

  const reqSkills = normalizeTokens(opportunity.requiredSkills);
  const oppTags = normalizeTokens(opportunity.tags);
  const oppSearchBlob = `${opportunity.title} ${opportunity.category} ${oppTags.join(" ")} ${opportunity.notes ?? ""}`.toLowerCase();

  // 1. Skill match
  const matchedSkills = [];
  const missingSkills = [];
  for (const req of reqSkills) {
    if (userSkills.some((u) => tokenMatches(u, req))) {
      matchedSkills.push(req);
    } else {
      missingSkills.push(req);
    }
  }
  const skillMatchPct = reqSkills.length
    ? Math.round((matchedSkills.length / reqSkills.length) * 100)
    : 50;

  // 2. Goal & interest alignment
  let interestHits = 0;
  for (const interest of userInterests) {
    if (
      oppTags.some((t) => tokenMatches(interest, t)) ||
      oppSearchBlob.includes(interest.toLowerCase())
    ) {
      interestHits += 1;
    }
  }
  const goalWords = goalText
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3);
  const goalHit = goalWords.some((w) => oppSearchBlob.includes(w));
  const interestScore = userInterests.length
    ? Math.min(100, Math.round(((interestHits + (goalHit ? 0.5 : 0)) / userInterests.length) * 100))
    : goalHit
      ? 80
      : 50;

  // 3. Deadline & workload feasibility
  const daysRemaining = daysBetween(baseToday, opportunity.deadline);
  const estimatedHours = Math.max(1, Number(opportunity.estimatedHours) || 10);
  const effectiveWeeks = daysRemaining && daysRemaining > 0
    ? Math.max(0.4, daysRemaining / 7)
    : 0;
  const requiredHoursPerWeek =
    daysRemaining && daysRemaining > 0
      ? Number((estimatedHours / effectiveWeeks).toFixed(1))
      : estimatedHours;
  const utilizationPct = Math.round((requiredHoursPerWeek / weeklyBudget) * 100);

  let feasibility = "realistic";
  let feasibilityScore = 100;
  if (daysRemaining === null || daysRemaining < 0) {
    feasibility = "expired";
    feasibilityScore = 0;
  } else if (daysRemaining <= 6 && estimatedHours > weeklyBudget * 1.1) {
    feasibility = "deadline_too_close";
    feasibilityScore = 20;
  } else if (requiredHoursPerWeek > weeklyBudget * 1.15) {
    feasibility = "over_budget";
    feasibilityScore = 25;
  } else if (requiredHoursPerWeek > weeklyBudget * 0.85 || daysRemaining <= 7) {
    feasibility = "tight";
    feasibilityScore = 65;
  } else {
    feasibility = "realistic";
    feasibilityScore = Math.max(75, Math.min(100, 110 - Math.round(utilizationPct * 0.3)));
  }

  // Weighted overall priority score
  let overallScore = Math.round(
    skillMatchPct * 0.5 + interestScore * 0.2 + feasibilityScore * 0.3
  );
  if (feasibility === "expired") {
    overallScore = 0;
  }

  // Human-readable verdict matching the Opportunity Compass mental model
  let verdictLabel = "Low match or infeasible right now";
  let verdictTone = "low";

  if (feasibility === "expired") {
    verdictLabel = "Deadline passed";
    verdictTone = "low";
  } else if (skillMatchPct >= 65 && feasibility === "realistic") {
    verdictLabel = "Excellent skill match, realistic workload";
    verdictTone = "excellent";
  } else if (
    (skillMatchPct >= 60 || interestScore >= 60) &&
    (feasibility === "deadline_too_close" || feasibility === "over_budget")
  ) {
    verdictLabel =
      feasibility === "deadline_too_close"
        ? "Great match, but the deadline is too close"
        : "Great match, but exceeds weekly hours";
    verdictTone = "warning";
  } else if (skillMatchPct >= 30 && (feasibility === "realistic" || feasibility === "tight")) {
    verdictLabel =
      feasibility === "tight"
        ? "Moderate match, tight but achievable"
        : "Moderate match, achievable with existing skills";
    verdictTone = "moderate";
  } else if (feasibility === "deadline_too_close" || feasibility === "over_budget") {
    verdictLabel = "Low skill match and tight timeline";
    verdictTone = "low";
  }

  return {
    ...opportunity,
    deadlineFormatted: formatReadableDate(opportunity.deadline),
    daysRemaining: daysRemaining ?? -1,
    requiredHoursPerWeek,
    utilizationPct,
    skillMatchPct,
    interestScore,
    feasibility,
    feasibilityScore,
    overallScore,
    matchedSkills,
    missingSkills,
    verdictLabel,
    verdictTone,
  };
}

export function rankOpportunities(opportunities, profile, baseToday = todayISO()) {
  return opportunities
    .map((opp) => scoreOpportunity(opp, profile, baseToday))
    .sort((a, b) => {
      if (b.overallScore !== a.overallScore) return b.overallScore - a.overallScore;
      return a.daysRemaining - b.daysRemaining;
    });
}

/**
 * Build backward milestones and a week-by-week preparation schedule
 * for the shortlisted opportunities within the user's weekly hours budget.
 */
export function buildActionPlan(shortlistedScored, profile, baseToday = todayISO()) {
  const active = shortlistedScored
    .filter((item) => item.daysRemaining > 0)
    .sort((a, b) => a.daysRemaining - b.daysRemaining);

  const weeklyCapacity = Math.max(1, Number(profile.weeklyHours) || 8);

  if (active.length === 0) {
    return {
      generatedAt: baseToday,
      weeklyCapacity,
      totalShortlistHours: 0,
      maxHorizonWeeks: 0,
      overCapacityWeeks: 0,
      milestones: [],
      weeks: [],
    };
  }

  const maxDays = Math.max(...active.map((o) => o.daysRemaining));
  const maxHorizonWeeks = Math.max(1, Math.min(12, Math.ceil(maxDays / 7)));

  const milestones = active.map((opp) => {
    const span = Math.max(3, opp.daysRemaining);
    const submitBuffer = span >= 7 ? 1 : 0;
    const usableDays = Math.max(2, span - submitBuffer);

    const scopeDate = addDaysISO(baseToday, Math.max(1, Math.round(usableDays * 0.2)));
    const buildDate = addDaysISO(baseToday, Math.max(2, Math.round(usableDays * 0.65)));
    const polishDate = addDaysISO(baseToday, Math.max(2, Math.round(usableDays * 0.9)));
    const submitDate = addDaysISO(baseToday, Math.max(1, span - submitBuffer));

    return {
      opportunityId: opp.id,
      title: opp.title,
      deadline: opp.deadline,
      deadlineFormatted: opp.deadlineFormatted,
      estimatedHours: opp.estimatedHours,
      verdictLabel: opp.verdictLabel,
      phases: [
        { name: "Scope & Architecture", targetDate: scopeDate, targetFormatted: formatReadableDate(scopeDate), sharePct: 20 },
        { name: "Core Build & Integration", targetDate: buildDate, targetFormatted: formatReadableDate(buildDate), sharePct: 45 },
        { name: "Testing & Demo Polish", targetDate: polishDate, targetFormatted: formatReadableDate(polishDate), sharePct: 25 },
        { name: "Final Submission", targetDate: submitDate, targetFormatted: formatReadableDate(submitDate), sharePct: 10 },
      ],
    };
  });

  // Distribute hours week-by-week across active opportunities
  const weeks = [];
  let overCapacityWeeks = 0;

  for (let w = 1; w <= maxHorizonWeeks; w += 1) {
    const startOffset = (w - 1) * 7;
    const endOffset = w * 7 - 1;
    const startDate = addDaysISO(baseToday, startOffset);
    const endDate = addDaysISO(baseToday, endOffset);
    const items = [];
    let totalPlannedHours = 0;

    for (const opp of active) {
      const oppWeeks = Math.max(1, Math.min(maxHorizonWeeks, Math.ceil(opp.daysRemaining / 7)));
      if (w > oppWeeks) continue;

      const weeklySlice = Number((opp.estimatedHours / oppWeeks).toFixed(1));
      const progressRatio = w / oppWeeks;
      let focus = "Core Build & Integration";
      if (oppWeeks === 1) {
        focus = "Rapid Prototype, Test & Submit";
      } else if (w === 1) {
        focus = "Scope, Architecture & Setup";
      } else if (w === oppWeeks) {
        focus = "Final Polish, Demo Video & Submit";
      } else if (progressRatio > 0.65) {
        focus = "Testing & Edge-Case Hardening";
      }

      totalPlannedHours += weeklySlice;
      items.push({
        opportunityId: opp.id,
        title: opp.title,
        hours: weeklySlice,
        focus,
      });
    }

    totalPlannedHours = Number(totalPlannedHours.toFixed(1));
    const overCapacity = totalPlannedHours > weeklyCapacity;
    if (overCapacity) overCapacityWeeks += 1;

    weeks.push({
      weekNumber: w,
      startDate,
      endDate,
      rangeLabel: `${formatReadableDate(startDate)} – ${formatReadableDate(endDate)}`,
      totalPlannedHours,
      capacityHours: weeklyCapacity,
      status: overCapacity ? "Over budget" : totalPlannedHours === 0 ? "Open" : "Fits budget",
      items,
    });
  }

  return {
    generatedAt: baseToday,
    weeklyCapacity,
    totalShortlistHours: active.reduce((sum, o) => sum + o.estimatedHours, 0),
    maxHorizonWeeks,
    overCapacityWeeks,
    milestones,
    weeks,
  };
}
