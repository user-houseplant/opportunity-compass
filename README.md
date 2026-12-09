# Opportunity Compass

An Open Agentic Web coordinator website built to the [Worldwide Agentic Web MVP Specification (Profile 0.3)](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md).

Opportunity Compass helps visitors discover, score, and plan hackathons, contests, and developer bounties around their **skills, interests, goals, and weekly spare hours** — entirely in the browser.

## Features

- **Local Profile & Weekly Capacity Budget:** Enter skills, interests, goals, and free hours per week. All profile data stays in browser `localStorage` and is never leaked to peer sites.
- **Deterministic Matching & Prioritisation (`js/matcher.js`):** Zero-dependency ES module that scores opportunities across skill overlap, goal alignment, deadline feasibility, and weekly workload, producing clear verdicts (e.g., *"Excellent skill match, realistic workload"*, *"Great match, but the deadline is too close"*). Also usable as a standalone open-source building block by other agentic websites.
- **Personalised Action Plan:** Generates backward milestones (Scope → Build → Polish → Submit) and a week-by-week preparation schedule, plus a confirmation-gated **Commit Action Plan** snapshot and Markdown export.
- **Browser-Native Agent Network (`opportunity_compass.network.json`):** Runs in the browser via `runtime/`, supports Bring-Your-Own-Key (including Mozilla Otari at `https://api.otari.ai/api/v1` and OpenRouter), and renders CRUSE components.

## Linked Peer Sites

Opportunity Compass composes three live Open Agentic Web peers directly in the visitor's browser:

- **Deadline Desk:** `https://deadline-desk-agent.pages.dev/deadline_desk`
- **Spare Hours:** `https://spare-hours-agent.pages.dev/spare_hours`
- **Bounty Desk:** `https://jdz-green.github.io/bounty-desk/bounty_desk`

How peer linking works:
- Before contacting any peer origin, the runtime displays a **Consent Card** showing the destination host and the first 140 characters of the request. Selecting **Always allow** skips the card for that host until the page is reloaded.
- Requests are instructed never to include personal names, emails, phone numbers, or private profile tokens; visitors can inspect each request on the card before allowing it.
- Each approved peer network runs inside your browser using your selected LLM key and only the read-only actions shared by that peer's bridge (so actual token usage is higher than the request-only estimate shown on the card).
- **Callable by other sites:** Other agentic websites can call `<origin>/opportunity_compass`. Its bridge (`bridge/bridge-actions.js`) exposes only stateless read-only actions (`get_compass_state` public starter data and `evaluate_opportunity`) with `callerOrigins: ["*"]` and never accesses a visitor's personal `localStorage` profile or shortlist.

## Data & Privacy Notice

The embedded assistant sends your chat messages and this page's workspace state (from `website_*` read tools) directly to the LLM provider you configure in **⚙ AI model settings**. If you test with a personal API key locally, select **Delete setup** under **Advanced settings (optional)** and close the tab when finished (on `localhost`/`127.0.0.1`, the runtime mirrors settings in a host cookie across local ports).

## File Structure

- `index.html`, `styles.css`, `app.js` — Dashboard UI and `App.page` state controller
- `js/matcher.js` — Reusable pure ES module for opportunity scoring, feasibility checks, and weekly scheduling
- `site.js` — Mounts `runtime/` in `#agent-app`, handles Consent Card focus and the `commit_action_plan` confirmation dialog
- `site-actions.js` — Registers `website_*` actions (`get_compass_state`, `evaluate_opportunity`, `update_profile`, `upsert_opportunity`, `manage_shortlist`, `commit_action_plan`)
- `opportunity_compass.hocon` / `opportunity_compass.network.json` — Neuro SAN agent network definition
- `agent-manifest.json`, `links.json`, `agent-mcp.json`, `.well-known/nsdeploy*.json` — Public Open Agentic Web metadata
- `bridge/action-bridge.html`, `bridge/agent-manifest.json`, `bridge/bridge-actions.js` — Cross-origin action bridge
- `runtime/` — Reference Open Agentic Web browser runtime
- `tests/` — Unit tests (`matcher.test.mjs`) and full agentified runtime conformance suite (`agentified.test.mjs`)

## Running Locally & Testing

Serve with the CORS-enabled server from `cognizant-ai-labs/agentic-web` (needed for ES modules and cross-origin bridge checks):

```sh
node /path/to/agentic-web/skills/agentify-website/scripts/serve_site.mjs . --port 8080
```

Then open `http://127.0.0.1:8080/`.

Run all tests (Node 22+):

```sh
node --test "tests/*.test.mjs"
```

## Static Hosting Headers

When deploying to GitHub Pages, Cloudflare Pages, or Vercel over HTTPS, configure `Access-Control-Allow-Origin: *` on:
- `agent-manifest.json`
- `opportunity_compass.network.json`
- `links.json`
- `agent-mcp.json`
- `.well-known/nsdeploy.json` and `.well-known/nsdeploy-agent.json`
- `bridge/action-bridge.html`, `bridge/agent-manifest.json`, `bridge/bridge-actions.js`, and `runtime/action-bridge.js`
