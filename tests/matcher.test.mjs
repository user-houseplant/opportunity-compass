import test from "node:test";
import assert from "node:assert/strict";

import {
  addDaysISO,
  buildActionPlan,
  createDefaultProfile,
  createStarterOpportunities,
  rankOpportunities,
  todayISO,
} from "../js/matcher.js";
import { App } from "../app.js";

test("matcher differentiates realistic, tight deadline, and low-fit opportunities", () => {
  const base = "2026-12-09";
  const profile = createDefaultProfile();
  const starter = createStarterOpportunities(base);
  const ranked = rankOpportunities(starter, profile, base);

  const mainChallenge = ranked.find((o) => o.id === "opp-agentic-web-sprint");
  const flashSprint = ranked.find((o) => o.id === "opp-flash-rag-jam");
  const bounty = ranked.find((o) => o.id === "opp-devtools-bounty");
  const zkContest = ranked.find((o) => o.id === "opp-rust-zk-systems");

  assert.equal(mainChallenge.verdictTone, "excellent");
  assert.equal(flashSprint.verdictTone, "warning");
  assert.match(flashSprint.verdictLabel, /deadline is too close/i);
  assert.equal(bounty.verdictTone, "moderate");
  assert.ok(mainChallenge.overallScore > zkContest.overallScore);
});

test("buildActionPlan allocates weekly schedule and detects over-capacity weeks", () => {
  const base = "2026-12-09";
  const profile = createDefaultProfile();
  const starter = createStarterOpportunities(base);
  const ranked = rankOpportunities(starter, profile, base);

  const singleRealistic = ranked.filter((o) => o.id === "opp-agentic-web-sprint");
  const plan = buildActionPlan(singleRealistic, profile, base);

  assert.equal(plan.milestones.length, 1);
  assert.equal(plan.weeks.length, 4);
  assert.equal(plan.overCapacityWeeks, 0);
  assert.equal(plan.weeks[0].status, "Fits budget");

  // Shortlisting two concurrent items (6h/wk + 5h/wk = 11h/wk) exceeds 8h/wk budget
  const concurrentTwo = ranked.filter((o) =>
    ["opp-agentic-web-sprint", "opp-devtools-bounty"].includes(o.id)
  );
  const combinedPlan = buildActionPlan(concurrentTwo, profile, base);
  assert.equal(combinedPlan.overCapacityWeeks, 3);
  assert.equal(combinedPlan.weeks[0].status, "Over budget");

  // Adding a 4-day 18h sprint should trigger over-capacity in week 1
  const overloaded = buildActionPlan(
    ranked.filter((o) => ["opp-agentic-web-sprint", "opp-flash-rag-jam"].includes(o.id)),
    profile,
    base
  );
  assert.ok(overloaded.overCapacityWeeks >= 1);
  assert.equal(overloaded.weeks[0].status, "Over budget");
});

test("App.page enforces validation, version checks, and read-only evaluation", () => {
  App.page.resetDemoData();
  const initial = App.page.getState();
  const initialVersion = initial.version;

  // Read-only evaluation does not increment version or add to board
  const evalRes = App.page.evaluateOpportunity({
    title: "Test Weekend Hack",
    deadline: addDaysISO(todayISO(), 14),
    estimatedHours: 12,
    requiredSkills: ["React", "Python"],
  });
  assert.equal(evalRes.ok, true);
  assert.equal(App.page.getState().version, initialVersion);

  // Invalid profile hours refused without mutating state
  const badProfile = App.page.updateProfile({ weeklyHours: 0 });
  assert.equal(badProfile.ok, false);
  assert.equal(badProfile.field, "weeklyHours");
  assert.equal(App.page.getState().version, initialVersion);

  // Valid profile update increments version
  const goodProfile = App.page.updateProfile({ weeklyHours: 10 });
  assert.equal(goodProfile.ok, true);
  const afterUpdateVersion = App.page.getState().version;
  assert.equal(afterUpdateVersion, initialVersion + 1);

  // Stale expectedVersion is refused by checkCommitPlan / commitActionPlan
  const staleCommit = App.page.commitActionPlan({
    planTitle: "My Sprint",
    expectedVersion: initialVersion,
  });
  assert.equal(staleCommit.ok, false);
  assert.equal(staleCommit.field, "expectedVersion");

  // Matching expectedVersion succeeds and locks snapshot
  const goodCommit = App.page.commitActionPlan({
    planTitle: "My Sprint",
    notes: "Focus on MVP Profile 0.3",
    expectedVersion: afterUpdateVersion,
  });
  assert.equal(goodCommit.ok, true);
  assert.equal(goodCommit.committedPlan.planTitle, "My Sprint");
  assert.ok(App.page.exportCommittedMarkdown().includes("My Sprint"));
});
