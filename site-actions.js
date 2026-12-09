// Registers Opportunity Compass operations with the browser runtime.
// Loaded by agent-manifest.json via actions.module.
import { App } from "./app.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getCompassStateAction());
    actions.register(SiteActions.evaluateOpportunityAction());
    actions.register(SiteActions.updateProfileAction());
    actions.register(SiteActions.upsertOpportunityAction());
    actions.register(SiteActions.manageShortlistAction());
    actions.register(SiteActions.commitActionPlanAction());
  }

  static getCompassStateAction() {
    return {
      name: "get_compass_state",
      description:
        "Read today's date, the visitor's profile (skills, interests, goal, weeklyHours), ranked opportunities, shortlist, weekly plan, version, committedPlan, partnerLinks, and unsupportedCapabilities. Changes nothing. Call it first in every turn that needs current board state or version.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => App.page.getState(),
    };
  }

  static evaluateOpportunityAction() {
    return {
      name: "evaluate_opportunity",
      description:
        "Score a candidate opportunity against the visitor's profile (or given skills and weeklyHours) for relevance, deadline feasibility, and weekly workload. Changes nothing on the page.",
      effect: "read",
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
      execute: (args) => App.page.evaluateOpportunity(args),
    };
  }

  static updateProfileAction() {
    return {
      name: "update_profile",
      description:
        "Call it only when the visitor asks to change their skills, interests, goal, or weeklyHours. Updates the profile on the page and re-ranks opportunities. Returns the updated state.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          skills: {
            type: "array",
            items: { type: "string", maxLength: 40 },
            maxItems: 30,
            description: "Updated skill list.",
          },
          interests: {
            type: "array",
            items: { type: "string", maxLength: 40 },
            maxItems: 20,
            description: "Updated interest list.",
          },
          goal: {
            type: "string",
            minLength: 1,
            maxLength: 240,
            description: "Updated goal statement.",
          },
          weeklyHours: {
            type: "number",
            minimum: 1,
            maximum: 80,
            description: "Free hours per week.",
          },
        },
      },
      execute: (args) => App.page.updateProfile(args),
    };
  }

  static upsertOpportunityAction() {
    return {
      name: "upsert_opportunity",
      description:
        "Call it only when the visitor asks to save or add an opportunity (such as one discovered from Deadline Desk or Bounty Desk) onto the Opportunity Compass board. Re-ranks the board.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["title", "deadline", "estimatedHours"],
        properties: {
          id: {
            type: "string",
            maxLength: 60,
            description: "Optional existing opportunity id to update.",
          },
          title: {
            type: "string",
            minLength: 1,
            maxLength: 120,
            description: "Opportunity title.",
          },
          category: {
            type: "string",
            maxLength: 40,
            description: "Category such as AI Hackathon or Dev Bounty.",
          },
          source: {
            type: "string",
            maxLength: 40,
            description: "Originating board such as Deadline Desk or Bounty Desk.",
          },
          url: {
            type: "string",
            maxLength: 300,
            description: "Official page URL.",
          },
          deadline: {
            type: "string",
            format: "date",
            description: "Deadline in YYYY-MM-DD.",
          },
          estimatedHours: {
            type: "number",
            minimum: 1,
            maximum: 500,
            description: "Estimated total effort hours.",
          },
          requiredSkills: {
            type: "array",
            items: { type: "string", maxLength: 40 },
            maxItems: 20,
            description: "Required skills.",
          },
          tags: {
            type: "array",
            items: { type: "string", maxLength: 40 },
            maxItems: 20,
            description: "Topic tags.",
          },
          prize: {
            type: "string",
            maxLength: 80,
            description: "Optional prize or bounty reward.",
          },
          notes: {
            type: "string",
            maxLength: 240,
            description: "Short notes.",
          },
          shortlist: {
            type: "boolean",
            description: "Set true to add directly to the shortlist.",
          },
        },
      },
      execute: (args) => App.page.upsertOpportunity(args),
    };
  }

  static manageShortlistAction() {
    return {
      name: "manage_shortlist",
      description:
        "Call it only when the visitor asks to add or remove an opportunity in the shortlist using an id from website_get_compass_state. Updates the weekly preparation schedule.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["opportunityId", "action"],
        properties: {
          opportunityId: {
            type: "string",
            minLength: 1,
            maxLength: 80,
            description: "Opportunity id from website_get_compass_state.",
          },
          action: {
            type: "string",
            enum: ["add", "remove"],
            description: "Whether to add or remove the opportunity.",
          },
        },
      },
      execute: (args) => App.page.manageShortlist(args),
    };
  }

  static commitActionPlanAction() {
    return {
      name: "commit_action_plan",
      description:
        "Lock and snapshot the current shortlist and week-by-week preparation schedule. In the turn you call it, first call website_get_compass_state and wait for its result: this needs the current version, and results from earlier turns are not kept. The browser asks the visitor to confirm before locking.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["planTitle", "expectedVersion"],
        properties: {
          planTitle: {
            type: "string",
            minLength: 1,
            maxLength: 100,
            description: "Short name for this committed plan.",
          },
          notes: {
            type: "string",
            maxLength: 200,
            description: "Optional commitment notes.",
          },
          expectedVersion: {
            type: "integer",
            minimum: 1,
            description: "Current state version from website_get_compass_state in this turn.",
          },
        },
      },
      execute: (args) => App.page.commitActionPlan(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
