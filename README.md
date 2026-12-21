# Harbour

A browser-based scam-call shield and rehearsal space for families.

Harbour screens calls, explains scam tactics in plain language, warns the
person on the call, sends a simulated alert to a trusted contact, and turns
every call into practice in the **Scam Arena**. After the Arena call, an
optional AI coach drafts a plain-language family debrief.

## Quick start

```powershell
npm install
npm run dev:harbour       # http://localhost:5174
npm run dev:landing       # http://localhost:5175
npm run dev:harbour-desk  # http://localhost:5173 (secondary demo)
npm test
npm run typecheck
npm run build
npm start                 # serves Harbour + /api/reply at http://127.0.0.1:8787
```

Everything works with no API key and no network. Voice needs Chrome or Edge on
`localhost`; typed input and the preset buttons work in any browser.

## What makes it different

- The call engine is deterministic: risk scoring, booking state, alerts, and
  summaries never depend on a remote model.
- The demo runs fully locally in the browser.
- Harbour ships light by default, with a one-click dark theme that persists.
- The Scam Arena is a safe rehearsal space: fictional calls, simulated SMS, no real phone access.
- After the Arena call, an AI coach drafts a plain-language family debrief. The draft is optional and reviewable: accept the AI wording or keep the deterministic rules wording.

## AI coach and safety boundaries

- The deterministic engine owns risk scores, signals, alerts, bookings, and summaries. The LLM only rewrites text.
- The Arena coach uses `mode: "coach"` on `/api/reply`; the deterministic debrief is the source of truth and is the fallback.
- The AI draft is shown with a human choice: **Use AI debrief** or **Keep rules wording**. If the proxy is unavailable, the rules debrief is shown with a **Retry AI debrief** button.
- Arena attacker lines are scripted variants, not LLM-generated.
- Harbour uses simulated calls and simulated SMS; it does not connect to real phone lines or send real messages.

## Production

`npm run build` followed by `npm start` serves the built Harbour app and `/api/reply` from one Node process. `PORT` defaults to `8787`; set `HOST=0.0.0.0` on a host.

- **Render:** `render.yaml` defines a free web service; set `LLM_API_KEY` and `LLM_FALLBACK_API_KEY` in the dashboard.
- **Vercel:** import the repo; `vercel.json` builds Harbour and deploys `api/reply.mjs` as a Node function. Set the same provider env vars in Project Settings. The 9 s browser timeout stays under the function limit.

`server/.env` is gitignored; never commit provider keys.

## Repository layout

```
apps/harbour/       scam shield + Scam Arena
apps/harbour-desk/  secondary business receptionist demo
apps/landing/       Harbour landing page
packages/engine/    deterministic call logic, sessions, tests
packages/ui/        shared UI, light/dark theme, and voice hooks
server/             optional local LLM proxy
```

Harbour opens the Guardian console by default. Add `?mode=arena` to open the
Scam Arena directly. Submission screenshots live in `submission/screenshots/`.

## Shared engine

Harbour runs on the deterministic call engine in `packages/engine`. The repo
also includes **Harbour Desk**, a secondary business-receptionist demo built on
the same engine. Harbour Desk is not part of the Slay submission.
