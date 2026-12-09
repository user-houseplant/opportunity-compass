// Public read-only actions Opportunity Compass shares with other Open Agentic Websites
// through its action bridge (hidden iframe on this origin).
// Never reads localStorage or personal visitor profiles, shortlists, or plans.
import {
  createDefaultProfile,
  createStarterOpportunities,
  formatReadableDate,
  normalizeTokens,
  parseCalendarDate,
  rankOpportunities,
  scoreOpportunity,
  todayISO,
} from "../js/matcher.js";

class BridgeActions {
  /**
   * Every site may call these stateless public reads. They never access any
   * visitor's localStorage profile, shortlist, or committed plans.
   */
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    actions.register({
      name: "get_compass_state",
      description:
        "Read Opportunity Compass's public capabilities, today's date, and starter example opportunities. Never exposes any visitor's personal profile or shortlist. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => {
        const today = todayISO();
        const baselineProfile = createDefaultProfile();
        const starter = rankOpportunities(
          createStarterOpportunities(today),
          baselineProfile,
          today
        );
        return {
          today,
          todayFormatted: formatReadableDate(today),
          publicExampleProfile: baselineProfile,
          starterOpportunities: starter,
          note: "Personal visitor profiles stay local in the visitor's own browser tab.",
        };
      },
    });

    actions.register({
      name: "evaluate_opportunity",
      description:
        "Statelessly score a candidate opportunity against provided skills and weeklyHours (or default public baseline) for skill overlap, deadline feasibility, and weekly workload. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["title", "deadline", "estimatedHours"],
        properties: {
          title: {
            type: "string",
            minLength: 1,
            maxLength: 120,
            description: "Opportunity title.",
          },
          deadline: {
            type: "string",
            format: "date",
            description: "Submission deadline in YYYY-MM-DD.",
          },
          estimatedHours: {
            type: "number",
            minimum: 1,
            maximum: 500,
            description: "Estimated total hours needed.",
          },
          category: {
            type: "string",
            maxLength: 40,
            description: "Category such as AI Hackathon or Dev Bounty.",
          },
          requiredSkills: {
            type: "array",
            items: { type: "string", maxLength: 40 },
            maxItems: 20,
            description: "Skills requested by the opportunity.",
          },
          tags: {
            type: "array",
            items: { type: "string", maxLength: 40 },
            maxItems: 20,
            description: "Topic tags.",
          },
          notes: {
            type: "string",
            maxLength: 240,
            description: "Short summary.",
          },
        },
      },
      execute: (args) => {
        if (!parseCalendarDate(args.deadline)) {
          return {
            ok: false,
            reason: "Deadline must be a valid YYYY-MM-DD date.",
            field: "deadline",
          };
        }
        const today = todayISO();
        const baselineProfile = createDefaultProfile();
        const scored = scoreOpportunity(
          {
            id: "bridge-eval",
            title: String(args.title).trim(),
            category: String(args.category ?? "Hackathon").trim(),
            source: "External Caller",
            url: "",
            deadline: args.deadline,
            estimatedHours: Number(args.estimatedHours),
            requiredSkills: normalizeTokens(args.requiredSkills ?? []),
            tags: normalizeTokens(args.tags ?? []),
            notes: String(args.notes ?? "").trim(),
          },
          baselineProfile,
          today
        );
        return {
          ok: true,
          today,
          evaluation: scored,
        };
      },
    });
  }
}

export const registerActions = BridgeActions.registerActions;
