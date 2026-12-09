import {
  buildActionPlan,
  createDefaultProfile,
  createStarterOpportunities,
  formatReadableDate,
  normalizeTokens,
  parseCalendarDate,
  rankOpportunities,
  scoreOpportunity,
  todayISO,
} from "./js/matcher.js";

const STORAGE_KEY = "opportunity-compass:v1";

export const PARTNER_SITES = [
  {
    id: "deadline-desk",
    name: "Deadline Desk",
    role: "Discovers active contests & hackathons with backward deadline milestones",
    networkUrl: "https://deadline-desk-agent.pages.dev/deadline_desk",
    pageUrl: "https://deadline-desk-agent.pages.dev/",
  },
  {
    id: "spare-hours",
    name: "Spare Hours",
    role: "Checks weekly free hours & calculates realistic latest start dates",
    networkUrl: "https://spare-hours-agent.pages.dev/spare_hours",
    pageUrl: "https://spare-hours-agent.pages.dev/",
  },
  {
    id: "bounty-desk",
    name: "Bounty Desk",
    role: "Finds live developer bounties & ranks them against skills",
    networkUrl: "https://jdz-green.github.io/bounty-desk/bounty_desk",
    pageUrl: "https://jdz-green.github.io/bounty-desk/",
  },
];

function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function slugifyId(title) {
  const base = String(title ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `opp-${base || "custom"}-${Math.random().toString(36).slice(2, 6)}`;
}

class OpportunityCompassPage {
  constructor() {
    this.storageAvailable = typeof localStorage !== "undefined";
    this.state = this._loadState();
    this.filterMode = "all";
    this.announcer = null;
  }

  _defaultState() {
    const baseToday = todayISO();
    const opportunities = createStarterOpportunities(baseToday);
    return {
      version: 1,
      profile: createDefaultProfile(),
      opportunities,
      shortlistIds: [opportunities[0].id],
      committedPlan: null,
    };
  }

  _loadState() {
    if (!this.storageAvailable) return this._defaultState();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return this._defaultState();
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.profile || !Array.isArray(parsed.opportunities)) {
        return this._defaultState();
      }
      return {
        version: Number(parsed.version) || 1,
        profile: {
          skills: normalizeTokens(parsed.profile.skills),
          interests: normalizeTokens(parsed.profile.interests),
          goal: String(parsed.profile.goal ?? ""),
          weeklyHours: Math.max(1, Math.min(80, Number(parsed.profile.weeklyHours) || 8)),
        },
        opportunities: parsed.opportunities,
        shortlistIds: Array.isArray(parsed.shortlistIds) ? parsed.shortlistIds : [],
        committedPlan: parsed.committedPlan ?? null,
      };
    } catch {
      return this._defaultState();
    }
  }

  _saveState() {
    if (!this.storageAvailable) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore storage quota errors in restricted contexts
    }
  }

  _partnerLinksFromDom() {
    const links = {};
    for (const partner of PARTNER_SITES) {
      const anchor =
        typeof document !== "undefined"
          ? document.getElementById(`partner-link-${partner.id}`)
          : null;
      links[partner.id] = {
        name: partner.name,
        pageUrl: anchor?.getAttribute?.("href") || partner.pageUrl,
        networkUrl: partner.networkUrl,
      };
    }
    return links;
  }

  _ranked() {
    return rankOpportunities(this.state.opportunities, this.state.profile, todayISO());
  }

  _shortlistItems(ranked) {
    const set = new Set(this.state.shortlistIds);
    return ranked.filter((opp) => set.has(opp.id));
  }

  getState() {
    const today = todayISO();
    const ranked = this._ranked();
    const shortlist = this._shortlistItems(ranked);
    const livePlan = buildActionPlan(shortlist, this.state.profile, today);

    return {
      today,
      todayFormatted: formatReadableDate(today),
      version: this.state.version,
      profile: {
        skills: [...this.state.profile.skills],
        interests: [...this.state.profile.interests],
        goal: this.state.profile.goal,
        weeklyHours: this.state.profile.weeklyHours,
      },
      rankedOpportunities: ranked.map((opp) => ({
        ...opp,
        shortlisted: this.state.shortlistIds.includes(opp.id),
      })),
      shortlistIds: [...this.state.shortlistIds],
      livePlan,
      committedPlan: this.state.committedPlan
        ? JSON.parse(JSON.stringify(this.state.committedPlan))
        : null,
      partnerLinks: this._partnerLinksFromDom(),
      pageFacts: {
        supportedActions: [
          "Profile preferences (skills, interests, goals, weekly free hours)",
          "Opportunity scoring & prioritization (relevance, deadline feasibility, weekly workload)",
          "Shortlist management & week-by-week preparation schedule",
          "Committing a locked action plan snapshot & Markdown export",
        ],
        unsupportedCapabilities: [
          "Submitting applications or registrations on external hackathon platforms",
          "Syncing private Google/Outlook calendars automatically",
          "Real-time team formation or messaging other participants",
        ],
      },
    };
  }

  evaluateOpportunity(input) {
    if (!input || typeof input !== "object") {
      return { ok: false, reason: "Opportunity details are required.", field: "title" };
    }
    const title = String(input.title ?? "").trim();
    if (!title) {
      return { ok: false, reason: "Opportunity title is required.", field: "title" };
    }
    const deadline = String(input.deadline ?? "").trim();
    if (!parseCalendarDate(deadline)) {
      return {
        ok: false,
        reason: "Deadline must be a valid calendar date in YYYY-MM-DD format.",
        field: "deadline",
      };
    }
    const estimatedHours = Number(input.estimatedHours);
    if (!Number.isFinite(estimatedHours) || estimatedHours < 1 || estimatedHours > 500) {
      return {
        ok: false,
        reason: "Estimated hours must be between 1 and 500.",
        field: "estimatedHours",
      };
    }

    const candidate = {
      id: input.id || "eval-preview",
      title,
      category: String(input.category ?? "Hackathon").trim() || "Hackathon",
      source: String(input.source ?? "Evaluated").trim() || "Evaluated",
      url: String(input.url ?? "").trim(),
      deadline,
      estimatedHours,
      requiredSkills: normalizeTokens(input.requiredSkills ?? []),
      tags: normalizeTokens(input.tags ?? []),
      prize: String(input.prize ?? "").trim(),
      notes: String(input.notes ?? "").trim(),
    };

    const scored = scoreOpportunity(candidate, this.state.profile, todayISO());
    return {
      ok: true,
      today: todayISO(),
      evaluation: scored,
    };
  }

  updateProfile(input) {
    if (!input || typeof input !== "object") {
      return { ok: false, reason: "Profile settings are required.", field: "skills" };
    }
    const skills =
      input.skills !== undefined ? normalizeTokens(input.skills) : this.state.profile.skills;
    const interests =
      input.interests !== undefined
        ? normalizeTokens(input.interests)
        : this.state.profile.interests;
    const goal =
      input.goal !== undefined ? String(input.goal).trim() : this.state.profile.goal;
    const weeklyHours =
      input.weeklyHours !== undefined
        ? Number(input.weeklyHours)
        : this.state.profile.weeklyHours;

    if (!skills.length) {
      return {
        ok: false,
        reason: "Enter at least one skill (for example: React, Python).",
        field: "skills",
      };
    }
    if (!goal || goal.length > 240) {
      return {
        ok: false,
        reason: "Goal must be between 1 and 240 characters.",
        field: "goal",
      };
    }
    if (!Number.isFinite(weeklyHours) || weeklyHours < 1 || weeklyHours > 80) {
      return {
        ok: false,
        reason: "Weekly free hours must be between 1 and 80.",
        field: "weeklyHours",
      };
    }

    this.state.profile = {
      skills,
      interests,
      goal,
      weeklyHours: Number(weeklyHours.toFixed(1)),
    };
    this.state.version += 1;
    this._saveState();
    this._clearErrors();
    this.render();
    this._announce("Profile updated and opportunities re-ranked.");
    return { ok: true, state: this.getState() };
  }

  upsertOpportunity(input) {
    const check = this.evaluateOpportunity(input);
    if (!check.ok) return check;

    const title = String(input.title).trim();
    const existingIndex = input.id
      ? this.state.opportunities.findIndex((o) => o.id === input.id)
      : this.state.opportunities.findIndex(
          (o) => o.title.toLowerCase() === title.toLowerCase()
        );

    const record = {
      id:
        existingIndex >= 0
          ? this.state.opportunities[existingIndex].id
          : String(input.id || "").trim() || slugifyId(title),
      title,
      category: String(input.category ?? "Hackathon").trim() || "Hackathon",
      source: String(input.source ?? "Custom").trim() || "Custom",
      url: String(input.url ?? "").trim(),
      deadline: String(input.deadline).trim(),
      estimatedHours: Number(input.estimatedHours),
      requiredSkills: normalizeTokens(input.requiredSkills ?? []),
      tags: normalizeTokens(input.tags ?? []),
      prize: String(input.prize ?? "").trim(),
      notes: String(input.notes ?? "").trim(),
    };

    if (existingIndex >= 0) {
      this.state.opportunities[existingIndex] = record;
    } else {
      this.state.opportunities.push(record);
    }

    if (input.shortlist === true && !this.state.shortlistIds.includes(record.id)) {
      this.state.shortlistIds.push(record.id);
    }

    this.state.version += 1;
    this._saveState();
    this._clearErrors();
    this.render();
    this._announce(`Saved opportunity ${record.title}.`);
    return {
      ok: true,
      opportunity: scoreOpportunity(record, this.state.profile, todayISO()),
      version: this.state.version,
    };
  }

  manageShortlist(input) {
    if (!input || typeof input !== "object") {
      return { ok: false, reason: "Provide opportunityId and action.", field: "opportunityId" };
    }
    const id = String(input.opportunityId ?? "").trim();
    const action = String(input.action ?? "").trim();
    const exists = this.state.opportunities.some((o) => o.id === id);
    if (!exists) {
      return {
        ok: false,
        reason: `No opportunity found with id "${id}".`,
        field: "opportunityId",
      };
    }
    if (action !== "add" && action !== "remove") {
      return {
        ok: false,
        reason: 'Action must be "add" or "remove".',
        field: "action",
      };
    }

    const inList = this.state.shortlistIds.includes(id);
    if (action === "add" && !inList) {
      this.state.shortlistIds.push(id);
    } else if (action === "remove" && inList) {
      this.state.shortlistIds = this.state.shortlistIds.filter((x) => x !== id);
    }

    this.state.version += 1;
    this._saveState();
    this._clearErrors();
    this.render();
    this._announce(`Shortlist updated (${this.state.shortlistIds.length} items).`);
    return {
      ok: true,
      shortlistIds: [...this.state.shortlistIds],
      version: this.state.version,
    };
  }

  checkCommitPlan(input) {
    if (!input || typeof input !== "object") {
      return { ok: false, reason: "Plan commitment input is required.", field: "planTitle" };
    }
    const planTitle = String(input.planTitle ?? "").trim();
    if (!planTitle || planTitle.length > 100) {
      return {
        ok: false,
        reason: "Plan title must be between 1 and 100 characters.",
        field: "planTitle",
      };
    }
    const expectedVersion = Number(input.expectedVersion);
    if (!Number.isInteger(expectedVersion) || expectedVersion !== this.state.version) {
      return {
        ok: false,
        reason: `The workspace changed since you last read it (expected version ${expectedVersion}, current is ${this.state.version}). Review the updated shortlist and try again.`,
        field: "expectedVersion",
      };
    }

    const ranked = this._ranked();
    const shortlist = this._shortlistItems(ranked);
    if (shortlist.length === 0) {
      return {
        ok: false,
        reason: "Your shortlist is empty. Add at least one opportunity before committing a plan.",
        field: "shortlist",
      };
    }

    const plan = buildActionPlan(shortlist, this.state.profile, todayISO());
    if (plan.weeks.length === 0) {
      return {
        ok: false,
        reason: "Shortlisted opportunities have no remaining days before their deadlines.",
        field: "shortlist",
      };
    }

    return {
      ok: true,
      summary: {
        planTitle,
        weeklyCapacity: plan.weeklyCapacity,
        totalShortlistHours: plan.totalShortlistHours,
        maxHorizonWeeks: plan.maxHorizonWeeks,
        overCapacityWeeks: plan.overCapacityWeeks,
        shortlistedTitles: shortlist.map((s) => s.title),
      },
    };
  }

  commitActionPlan(input) {
    const check = this.checkCommitPlan(input);
    if (!check.ok) return check;

    const ranked = this._ranked();
    const shortlist = this._shortlistItems(ranked);
    const plan = buildActionPlan(shortlist, this.state.profile, todayISO());
    const committedAt = new Date().toISOString();
    const snapshot = {
      planId: `PLAN-${this.state.version}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      planTitle: String(input.planTitle).trim(),
      notes: String(input.notes ?? "").trim().slice(0, 300),
      committedAt,
      committedDateFormatted: formatReadableDate(todayISO()),
      profileSnapshot: { ...this.state.profile },
      shortlist: shortlist.map((s) => ({
        id: s.id,
        title: s.title,
        deadline: s.deadline,
        deadlineFormatted: s.deadlineFormatted,
        estimatedHours: s.estimatedHours,
        verdictLabel: s.verdictLabel,
      })),
      plan,
    };

    this.state.committedPlan = snapshot;
    this.state.version += 1;
    this._saveState();
    this._clearErrors();
    this.render();
    this._announce(`Committed action plan ${snapshot.planTitle}.`);
    return {
      ok: true,
      committedPlan: snapshot,
      version: this.state.version,
    };
  }

  resetDemoData() {
    this.state = this._defaultState();
    this._saveState();
    this._clearErrors();
    this.render();
    this._announce("Reset to starter student scenario.");
    return { ok: true, state: this.getState() };
  }

  exportCommittedMarkdown() {
    const snap = this.state.committedPlan;
    if (!snap) return null;
    const lines = [
      `# ${snap.planTitle} (${snap.planId})`,
      `Committed: ${snap.committedDateFormatted} | Weekly Capacity: ${snap.profileSnapshot.weeklyHours} hrs/week`,
      `Skills: ${snap.profileSnapshot.skills.join(", ")}`,
      snap.notes ? `Notes: ${snap.notes}` : "",
      "",
      "## Shortlisted Opportunities",
      ...snap.shortlist.map(
        (s) =>
          `- **${s.title}** — Deadline: ${s.deadlineFormatted} (${s.estimatedHours}h est.) — *${s.verdictLabel}*`
      ),
      "",
      "## Week-by-Week Schedule",
      ...snap.plan.weeks.map((w) => {
        const tasks = w.items.map((i) => `${i.title}: ${i.hours}h (${i.focus})`).join("; ");
        return `- **Week ${w.weekNumber}** (${w.rangeLabel}) — ${w.totalPlannedHours}/${w.capacityHours}h [${w.status}]: ${tasks || "Open"}`;
      }),
    ].filter(Boolean);
    return lines.join("\n");
  }

  _clearErrors() {
    if (typeof document === "undefined") return;
    for (const id of ["profile-error", "add-opp-error", "commit-error"]) {
      const el = document.getElementById(id);
      if (el) {
        el.textContent = "";
        el.hidden = true;
      }
    }
  }

  _showError(containerId, message) {
    if (typeof document === "undefined") return;
    const box = document.getElementById(containerId);
    if (!box) return;
    box.textContent = message;
    box.hidden = false;
  }

  _announce(text) {
    if (this.announcer) {
      this.announcer.textContent = "";
      setTimeout(() => {
        if (this.announcer) this.announcer.textContent = text;
      }, 30);
    }
  }

  render() {
    if (typeof document === "undefined") return;
    const today = todayISO();
    const ranked = this._ranked();
    const shortlist = this._shortlistItems(ranked);
    const livePlan = buildActionPlan(shortlist, this.state.profile, today);

    // Header metrics
    const mTotal = document.getElementById("metric-opportunities");
    const mShort = document.getElementById("metric-shortlist");
    const mHours = document.getElementById("metric-hours");
    const mDate = document.getElementById("metric-today");
    if (mTotal) mTotal.textContent = String(ranked.length);
    if (mShort) mShort.textContent = String(shortlist.length);
    if (mHours) mHours.textContent = `${this.state.profile.weeklyHours}h/wk`;
    if (mDate) mDate.textContent = formatReadableDate(today);

    // Populate profile inputs only if not actively focused
    const setIfIdle = (id, val) => {
      const el = document.getElementById(id);
      if (el && document.activeElement !== el) el.value = val;
    };
    setIfIdle("profile-skills", this.state.profile.skills.join(", "));
    setIfIdle("profile-interests", this.state.profile.interests.join(", "));
    setIfIdle("profile-goal", this.state.profile.goal);
    setIfIdle("profile-hours", String(this.state.profile.weeklyHours));

    // Render Opportunity Board
    const boardEl = document.getElementById("opportunity-list");
    if (boardEl) {
      const filtered = ranked.filter((opp) => {
        if (this.filterMode === "shortlisted") return this.state.shortlistIds.includes(opp.id);
        if (this.filterMode === "realistic") return opp.feasibility === "realistic";
        return true;
      });

      if (filtered.length === 0) {
        boardEl.innerHTML = `<p class="empty-note">No opportunities match the current filter. Try switching to "All" or adding a new opportunity.</p>`;
      } else {
        boardEl.innerHTML = filtered
          .map((opp) => {
            const isShortlisted = this.state.shortlistIds.includes(opp.id);
            const badgeIcon =
              opp.verdictTone === "excellent"
                ? "✓"
                : opp.verdictTone === "warning"
                  ? "!"
                  : opp.verdictTone === "moderate"
                    ? "~"
                    : "×";
            const matchedPills = opp.matchedSkills
              .map((s) => `<span class="pill pill-match">${escapeHtml(s)}</span>`)
              .join("");
            const missingPills = opp.missingSkills
              .map((s) => `<span class="pill pill-missing">+ ${escapeHtml(s)}</span>`)
              .join("");
            const daysText =
              opp.daysRemaining >= 0 ? `${opp.daysRemaining}d left` : "Deadline passed";

            return `
              <article class="opp-card" data-opp-id="${escapeHtml(opp.id)}">
                <div class="opp-top">
                  <div>
                    <div class="opp-meta">
                      <span class="badge-category">${escapeHtml(opp.category)}</span>
                      <span class="badge-source">${escapeHtml(opp.source)}</span>
                      ${opp.prize ? `<span class="badge-prize">${escapeHtml(opp.prize)}</span>` : ""}
                    </div>
                    <h3>${escapeHtml(opp.title)}</h3>
                  </div>
                  <div class="score-ring" aria-label="Priority score ${opp.overallScore} out of 100">
                    <span class="score-num">${opp.overallScore}</span>
                    <span class="score-sub">Score</span>
                  </div>
                </div>

                <p class="verdict verdict-${escapeHtml(opp.verdictTone)}">
                  <span aria-hidden="true">${badgeIcon}</span> ${escapeHtml(opp.verdictLabel)}
                </p>

                <dl class="opp-stats">
                  <div><dt>Deadline</dt><dd>${escapeHtml(opp.deadlineFormatted)} (${escapeHtml(daysText)})</dd></div>
                  <div><dt>Effort</dt><dd>${opp.estimatedHours}h total · ${opp.requiredHoursPerWeek}h/wk</dd></div>
                  <div><dt>Skill Match</dt><dd>${opp.skillMatchPct}%</dd></div>
                </dl>

                <div class="pill-row" aria-label="Skill overlap">
                  ${matchedPills}${missingPills}
                </div>

                ${opp.notes ? `<p class="opp-notes">${escapeHtml(opp.notes)}</p>` : ""}

                <div class="opp-actions">
                  <button
                    type="button"
                    class="btn ${isShortlisted ? "btn-secondary" : "btn-primary"}"
                    data-shortlist-toggle="${escapeHtml(opp.id)}"
                    aria-pressed="${isShortlisted ? "true" : "false"}"
                  >
                    ${isShortlisted ? "In Shortlist (Remove)" : "Add to Shortlist"}
                  </button>
                  ${
                    opp.url
                      ? `<a class="btn-link" href="${escapeHtml(opp.url)}" target="_blank" rel="noopener noreferrer">View source</a>`
                      : ""
                  }
                </div>
              </article>
            `;
          })
          .join("");
      }
    }

    // Render Milestones
    const milestonesEl = document.getElementById("milestones-list");
    if (milestonesEl) {
      if (livePlan.milestones.length === 0) {
        milestonesEl.innerHTML = `<p class="empty-note">Add at least one active opportunity to your shortlist to generate backward milestones.</p>`;
      } else {
        milestonesEl.innerHTML = livePlan.milestones
          .map(
            (m) => `
            <div class="milestone-card">
              <div class="milestone-head">
                <h4>${escapeHtml(m.title)}</h4>
                <span>Due ${escapeHtml(m.deadlineFormatted)} · ${m.estimatedHours}h</span>
              </div>
              <ol class="phase-steps">
                ${m.phases
                  .map(
                    (p) => `
                    <li>
                      <strong>${escapeHtml(p.name)}</strong>
                      <span>Target: ${escapeHtml(p.targetFormatted)} (${p.sharePct}%)</span>
                    </li>`
                  )
                  .join("")}
              </ol>
            </div>`
          )
          .join("");
      }
    }

    // Render Week-by-Week Schedule Table
    const scheduleBody = document.getElementById("schedule-tbody");
    const scheduleSummary = document.getElementById("schedule-summary");
    if (scheduleSummary) {
      scheduleSummary.textContent =
        livePlan.weeks.length > 0
          ? `${shortlist.length} shortlisted · ${livePlan.totalShortlistHours}h total across ${livePlan.maxHorizonWeeks} weeks (${livePlan.overCapacityWeeks} week(s) over your ${livePlan.weeklyCapacity}h budget)`
          : "No active shortlisted opportunities yet.";
    }
    if (scheduleBody) {
      if (livePlan.weeks.length === 0) {
        scheduleBody.innerHTML = `<tr><td colspan="4">Add an opportunity to your shortlist to see your weekly preparation plan.</td></tr>`;
      } else {
        scheduleBody.innerHTML = livePlan.weeks
          .map((w) => {
            const taskSummary = w.items.length
              ? w.items
                  .map(
                    (item) =>
                      `${escapeHtml(item.title)} (${item.hours}h — ${escapeHtml(item.focus)})`
                  )
                  .join("; ")
              : "Open week";
            const statusClass =
              w.status === "Over budget" ? "status-warn" : "status-ok";
            return `
              <tr>
                <th scope="row">Week ${w.weekNumber}</th>
                <td>${escapeHtml(w.rangeLabel)}</td>
                <td><span class="status-pill ${statusClass}">${w.totalPlannedHours}h / ${w.capacityHours}h (${escapeHtml(w.status)})</span></td>
                <td>${taskSummary}</td>
              </tr>
            `;
          })
          .join("");
      }
    }

    // Render Committed Plan Snapshot
    const committedBox = document.getElementById("committed-plan-box");
    if (committedBox) {
      const snap = this.state.committedPlan;
      if (!snap) {
        committedBox.innerHTML = `<p class="empty-note">No action plan committed yet. Lock your current shortlist and weekly schedule below when ready.</p>`;
      } else {
        committedBox.innerHTML = `
          <div class="committed-card">
            <div class="committed-head">
              <strong>${escapeHtml(snap.planTitle)}</strong>
              <span class="badge-category">${escapeHtml(snap.planId)}</span>
            </div>
            <p class="committed-meta">Committed ${escapeHtml(snap.committedDateFormatted)} · ${snap.profileSnapshot.weeklyHours}h/wk · ${snap.shortlist.length} opportunities</p>
            ${snap.notes ? `<p class="committed-notes">${escapeHtml(snap.notes)}</p>` : ""}
            <button type="button" id="export-plan-btn" class="btn btn-secondary">Download Markdown Plan</button>
          </div>
        `;
      }
    }

    const versionInput = document.getElementById("commit-expected-version");
    if (versionInput) versionInput.value = String(this.state.version);
  }

  mountDom() {
    if (typeof document === "undefined") return;

    this.announcer = document.createElement("div");
    this.announcer.setAttribute("aria-live", "polite");
    this.announcer.className = "visually-hidden";
    document.body.append(this.announcer);

    // Profile form
    const profileForm = document.getElementById("profile-form");
    profileForm?.addEventListener("submit", (e) => {
      e.preventDefault();
      const res = this.updateProfile({
        skills: document.getElementById("profile-skills")?.value,
        interests: document.getElementById("profile-interests")?.value,
        goal: document.getElementById("profile-goal")?.value,
        weeklyHours: document.getElementById("profile-hours")?.value,
      });
      if (!res.ok) {
        this._showError("profile-error", res.reason);
        const fieldMap = {
          skills: "profile-skills",
          goal: "profile-goal",
          weeklyHours: "profile-hours",
        };
        document.getElementById(fieldMap[res.field])?.focus();
      }
    });

    // Add opportunity form
    const oppForm = document.getElementById("add-opportunity-form");
    oppForm?.addEventListener("submit", (e) => {
      e.preventDefault();
      const res = this.upsertOpportunity({
        title: document.getElementById("opp-title")?.value,
        category: document.getElementById("opp-category")?.value,
        deadline: document.getElementById("opp-deadline")?.value,
        estimatedHours: document.getElementById("opp-hours")?.value,
        requiredSkills: document.getElementById("opp-skills")?.value,
        url: document.getElementById("opp-url")?.value,
        notes: document.getElementById("opp-notes")?.value,
        shortlist: document.getElementById("opp-shortlist")?.checked,
      });
      if (!res.ok) {
        this._showError("add-opp-error", res.reason);
      } else {
        oppForm.reset();
      }
    });

    // Commit plan form
    const commitForm = document.getElementById("commit-plan-form");
    commitForm?.addEventListener("submit", (e) => {
      e.preventDefault();
      const res = this.commitActionPlan({
        planTitle: document.getElementById("commit-plan-title")?.value,
        notes: document.getElementById("commit-plan-notes")?.value,
        expectedVersion: this.state.version,
      });
      if (!res.ok) {
        this._showError("commit-error", res.reason);
      }
    });

    // Filter buttons
    const filterButtons = [
      document.getElementById("filter-all"),
      document.getElementById("filter-realistic"),
      document.getElementById("filter-shortlisted"),
    ].filter(Boolean);
    for (const btn of filterButtons) {
      btn.addEventListener("click", () => {
        this.filterMode = btn.getAttribute("data-filter") || "all";
        for (const b of filterButtons) {
          b.setAttribute("aria-pressed", b === btn ? "true" : "false");
        }
        this.render();
      });
    }

    // Delegated clicks for shortlist toggle and markdown export
    document.addEventListener("click", (e) => {
      const toggleBtn = e.target.closest?.("[data-shortlist-toggle]");
      if (toggleBtn) {
        const id = toggleBtn.getAttribute("data-shortlist-toggle");
        const isCurrentlyShortlisted = this.state.shortlistIds.includes(id);
        this.manageShortlist({
          opportunityId: id,
          action: isCurrentlyShortlisted ? "remove" : "add",
        });
        return;
      }

      if (e.target.id === "export-plan-btn") {
        const md = this.exportCommittedMarkdown();
        if (!md) return;
        const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "opportunity-compass-plan.md";
        a.click();
        URL.revokeObjectURL(url);
      }
    });

    // Reset button
    document.getElementById("reset-demo-btn")?.addEventListener("click", () => {
      this.resetDemoData();
    });

    // Sync aria-invalid with :user-invalid in real browser contexts
    if (typeof window !== "undefined") {
      document.querySelectorAll("input, select, textarea").forEach((el) => {
        el.setAttribute("aria-invalid", "false");
      });
      document.addEventListener(
        "blur",
        (e) => {
          const el = e.target;
          if (!el.matches?.("input, select, textarea")) return;
          const invalid = el.matches?.(":user-invalid") ?? !el.checkValidity?.();
          el.setAttribute("aria-invalid", invalid ? "true" : "false");
        },
        true
      );
      document.addEventListener("input", (e) => {
        const el = e.target;
        if (el.hasAttribute?.("aria-invalid")) {
          el.setAttribute("aria-invalid", "false");
        }
      });
    }

    this.render();
  }
}

export class App {
  static page = new OpportunityCompassPage();
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => App.page.mountDom());
  } else {
    App.page.mountDom();
  }
}
