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

`KV_REST_API_URL` / `KV_REST_API_TOKEN` (the names some Marketplace setups use) are accepted too.
If neither pair is set, local dev uses an **in-memory store**. On Vercel the API refuses to start a game without a database (every request returns *"Database not configured"*), because per-instance memory used to sign every device out mid-game whenever Vercel started a new instance.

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

- One JSON object under Redis key `game`; every write goes through `mutate(fn)` (`lib/store.ts`): `SET game:lock NX PX 8000`, read, apply, bump `version`, then a Lua script writes the game and releases the lock **only if the lock is still ours** (otherwise the whole mutation retries, so a slow request can never overwrite newer data).
- All content (questions, answers, spots, codes, digits) is in `lib/content.ts` (`import "server-only"`). `GET /api/state` returns a role-filtered view, so teams only receive what they have earned.
- Clients poll `/api/state` every 1 s (5 s when the tab is hidden), with a 10 s request timeout. Checker polls also write `checker:lastSeen`.
- Tokens are stored per role (host / checker / team) in `sessionStorage` (per tab) and `localStorage` (fallback), so a host and checker tab in one browser, or several team windows, never overwrite each other. A refreshed tab goes straight back; a reopened tab gets a **Resume** button.
- Entering 9999 / 4444 on another device **adds** a host / checker session; it never signs out the existing ones.
- A device only signs out when the server answers `401` with `code: "bad_token"` at least 4 times over 6+ seconds (e.g. after **Reset** removes the teams). Network errors, Wi-Fi portals, 5xx and missing game data (`503`) only show *Reconnecting…*; after 20 s that banner links to the sign-in screen.
- Joining is idempotent per device (`joinKey`), so a join whose response was lost can be retried without "Name already taken".

## Virtual lock and win animation

There is no physical box. A team that clears all 4 cases sees 7 3 9 5 and reports to the checker device. The checker taps **🔓 UNLOCK**, picks the team, and types the combination. A wrong combination just shows "WRONG COMBINATION". A correct one ends the game and plays a ~15 s win film on the host screen (all four case files, the vault opening, then the winning team). The host's manual **Declare Winner** plays the same film. Audio needs one click or keypress on the host page after loading it (Start Game counts).

## Wheel of Fortune twists

After a team clears stages 1, 2 or 3 (not 4) it must come to the checker, which **spins the wheel** (animated on the host screen) before the next clue can be released. The server picks the result first, so every screen lands on the same slice; rotation is derived from server timestamps, so a refreshed screen resumes mid-spin. Host control bar: **🎡 Wheel ON/OFF** (off = the original flow, exactly as before) and **📜 Twist log** (log, sabotage counts, Force PASS).

| What | Where |
| --- | --- |
| Odds, weights, which stages spin, sabotage cap, lockouts | `lib/wheelConfig.ts` |
| The 14 twists (text, timers, pass criteria, answer keys) and all puzzle data (cipher words, riddles, timeline events, lie sets, sketch objects) | `lib/twists.ts` |
| Draw, spin, sabotage and pass/fail logic | `lib/wheel.ts` (tests: `tests/wheel.test.ts`) |

**Editing the weights:** open `lib/wheelConfig.ts`. `SABOTAGE_CHANCE = 0.2` is the fixed SABOTAGE! share (the red slice is drawn 20% = 72 degrees). `TWIST_WEIGHTS` are *relative* weights for the other 80%: all `1` means 5.71% each; set one to `2` and it is twice as likely (its slice grows on the wheel too). A team never draws the same twist twice, and SABOTAGE always stays at its fixed share. Answer keys and pass criteria are only ever sent to the checker device.

Test-only hook: set the env var `CWCF_TEST_FORCE_SLICE` (e.g. `CIPHER_LOCK` or `sabotage`) to force every draw. Never set it on Vercel.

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
- [ ] Finish all 4 stages on one team, then on the checker tap UNLOCK → pick team → wrong code shows "WRONG COMBINATION" → 7395 plays the win film with sound on the projector
- [ ] Declare Winner also plays the win film
- [ ] Wheel: clear stage 1 on a team → checker shows SPIN THE WHEEL (CLUE GIVEN is blocked) → spin shows on the projector → PASS → clue released
- [ ] Wheel: force a SABOTAGE (or just play) → pick a victim → projector banner + victim device siren → victim spins at the checker → PASS unlocks them
- [ ] Wheel OFF in the host bar → the old flow works with no spins
- [ ] `/print`: print every page (Chrome → More settings → **Background graphics ON**), check colours and card size
- [ ] **Reset** the game and turn **Test mode OFF** before class
