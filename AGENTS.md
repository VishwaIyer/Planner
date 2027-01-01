# AGENTS.md — 2027 Second Brain Working Rules

Read `PRD.md` at the start of every phase. The earlier Ember 27 specification is archived at `docs/ARCHIVE_EMBER27_SPEC.md`.

## 1. Workflow & Phases
- Build strictly one phase at a time (Phases 0–7 in `PRD.md`).
- Stop at the end of each phase, capture and inspect screenshots at **390x844** and **1440x900**, and wait for explicit approval before continuing.
- Finish each phase with three short lists: **what works**, **what doesn't yet**, **what you need from me**.
- Commit after each working step with a clear message.
- Never claim something works without running it and showing evidence.
- Never deploy without explicit approval.

## 2. Visual Direction: Quiet Cinematic
- Tokens: `ink #2E1C0E`, `surface #3D2814`, `raised #4B321D`, `text #F3ECE4`, `muted #CDBFAE`, `ember #FF7A1A`, `ember-dim #8F4514`.
- Every page is warm brown, lit from the top (`warm-page`, `warm-side`). Vishwa asked for this; do not return to near-black. Artwork stays on the home screen only.
- **Ember means "now" or "needs you"** — never decoration.
- **Glow** appears **only** on: the Horizon, the active timer, and today's frame in the Reel.
- Single variable font family with width axis: **Archivo** (wide & light for titles, normal for text, `tabular-nums` for numbers).
- Separate with space and type size first, then hairlines (`1px`). Do not put every item in a rounded card.
- Forbidden: purple or blue gradients, glassmorphism, emoji as icons, grids of identical stat cards, tiny uppercase labels above every heading, fake data (clearly labelled sample data is permitted in Phase 1 only).
- Motion: 150–250ms for UI, up to 600ms for scene changes; `transform` & `opacity` only; respect `prefers-reduced-motion`.
- Accessibility: WCAG AA contrast, full keyboard control, ≥44px touch targets.
- Every empty state states what goes there and offers one action.

### Dashboard exception (home screen only)
Vishwa approved a live card dashboard as the default Today layout. It applies to `/` with `todayLayout: 'dashboard'`; every other page keeps the rules above.
- Cards, a bright artwork background (Shiva, Krishna, Karna; golden sunrise by default) and drifting embers are allowed here.
- Keep it lively: the picture opens bright, with the figures visible above the cards. Vishwa asked for this; do not darken it.
- Deep focus sits first in the top row. Its session lives in `src/lib/focus/deepFocus.ts`, so it keeps running across pages and refreshes. The clock is at the start of the day line.
- Panels are warm smoke and near-opaque. No `backdrop-filter`. Shared styles are the `dash-*` classes in `globals.css`.
- The background brightens from first light to full sun as today's tasks and habits are finished. The day ring says what is ahead instead of showing 0%.
- The sunrise picture itself is alive (`LivingScene.tsx`): cloth, clouds, mist, river and waterfalls move, birds cross, Krishna's melody drifts, and a finished task or habit sends Karna's arrow into the sun. Never replace the picture to add an effect.
- The background pauses when the tab is hidden and stays still under reduced motion.
- Text placed directly on the artwork must still meet AA at the brightest point of the image.
- Cards show real data or an empty state. Never sample data.

## 3. Architecture & Technical Rules
- **Next.js App Router**, strict TypeScript, Tailwind CSS v4, accessible headless primitives (`@radix-ui/*`), `lucide-react` icons, Zod validation, Vitest, Playwright.
- **Hosting:** Vercel Hobby (free) for Next.js + Firebase Auth (Google) & Cloud Firestore (Spark free) with offline persistence.
- **Private to Vishwa:** `noindex` on every page; Firestore rules allow only Vishwa's UID; API routes verify Firebase ID token via `firebase-admin`.
- **Time:** Store UTC ISO-8601; display & compute calendar days in `Europe/Dublin`; weeks start on Monday.
- **Money:** Store integer minor units only (never floats); `EUR` base + `INR` with stored original amount and FX rate.
- **SSRF safety:** Server routes fetching URLs must block private/loopback/link-local/metadata IPs, limit size & timeout, and verify auth.
- **No AI API calls:** Claude, Gemini Pro, and Muse run through `AgentTransport` (copy-and-open in v1). Budget data is never included in a prompt unless explicitly ticked for that one prompt.
- **Zero secrets in client code or git.** Provide `.env.example`.
