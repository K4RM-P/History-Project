# Cold War Case Files

Real-time classroom escape room (Next.js App Router + TypeScript + Tailwind + Framer Motion).
4 teams solve 4 case files on Canadian political scandals (1945–1982). Each case yields one digit of the lock **7395**.

| Code | Role |
| --- | --- |
| `1234` | Team (join with a unique name; slots Red/Blue/Green/Yellow in join order) |
| `9999` | Host (projector: leaderboard + controls) |
| `4444` | Checker (game master: reviews, "Clue given", overrides) |

## Environment variables

| Name | Purpose |
| --- | --- |
| `UPSTASH_REDIS_REST_URL` | Upstash Redis REST URL (set automatically by the Vercel Marketplace integration) |
| `UPSTASH_REDIS_REST_TOKEN` | Upstash Redis REST token (same) |

If they are missing the app uses an **in-memory store**. That is fine for local tests but **will not work on Vercel** (each serverless call may hit a different instance).
Some Marketplace setups name them `KV_REST_API_URL` / `KV_REST_API_TOKEN` instead. If so, add the two names above in Vercel → Settings → Environment Variables with the same values.

## Vercel + Upstash setup

1. vercel.com → **Add New… → Project** → import this GitHub repo (framework auto-detects as Next.js) → **Deploy**.
2. Project → **Storage** tab → **Create Database** (or **Marketplace**) → **Upstash → Redis** → pick the **Free** plan, region near you → connect it to this project (all environments).
3. Confirm Settings → Environment Variables now lists `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.
4. **Deployments → ⋯ → Redeploy** on the latest deployment so the new variables take effect.
5. Open the site URL. Enter `9999` (host) on the projector, `4444` on the checker device, `1234` on the team laptops.

## Local development

```bash
npm install
npm run dev      # http://localhost:3000 (in-memory store unless Upstash vars are set)
npm test         # vitest: normalization + state transitions + store lock
npm run lint
npm run build
```

## How it works

- One JSON object under Redis key `game`; every write goes through `mutate(fn)` (`lib/store.ts`): `SET game:lock NX PX 2000`, read, apply, bump `version`, write, release; 10 retries × 50 ms.
- All content (questions, answers, spots, codes, digits) is in `lib/content.ts` (`import "server-only"`). `GET /api/state` returns a role-filtered view, so teams only receive what they have earned.
- Clients poll `/api/state` every 1 s (5 s when the tab is hidden). Checker polls also write `checker:lastSeen`.
- A refreshed device reconnects with its token from `localStorage`. Entering 9999 / 4444 replaces the previous host / checker.

## Pre-game test checklist

- [ ] Deploy to Vercel with the Upstash env vars set; open it on the school Wi-Fi
- [ ] Host: `9999`, turn **Test mode ON**; checker: `4444` and tap "Tap to enable sound"
- [ ] Join 4 teams from 4 browser windows (`1234`); each shows its colour
- [ ] One team plays all 4 stages with correct answers and reaches 7 3 9 5
- [ ] One wrong answer → Checker sees both answers → Reject → 3 s lockout → retry → Accept
- [ ] Wrong code shows "Wrong code, try again"
- [ ] "Needs clue" appears on Checker; Clue given unlocks the next stage
- [ ] Projector shows "CASE CRACKED" without revealing the stage
- [ ] Pause freezes every team; Resume restores them
- [ ] Refresh each device mid-game; it comes back in the same state
- [ ] Skip stage and Reset stage overrides work
- [ ] Declare Winner shows the full-screen celebration
- [ ] `/print`: print every page (Chrome → More settings → **Background graphics ON**), check colours and card size
- [ ] **Reset** the game and turn **Test mode OFF** before class
