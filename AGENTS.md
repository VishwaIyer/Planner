# AGENTS.md — Ember 27 Working Rules & Context

Read `docs/SPEC.md` before planning or changing any feature. Every rule below is mandatory across all sessions and phases.

## 1. Phase Workflow (Strict)
1. Build strictly one phase at a time in the order defined in `docs/SPEC.md` (Phases 1 through 7).
2. Ask clarifying questions about anything ambiguous **before** planning a phase.
3. Plan the phase and wait for explicit user approval before writing application code for that phase.
4. Implement the approved phase with strict TypeScript and automated tests (write scheduler/pure-logic tests first).
5. Test the running app in a real browser at both **`390x844`** (phone) and **`1440x900`** (laptop), capture and present screenshots, **then stop** and wait for the user before moving to the next phase.
6. **Never deploy** (e.g. Firebase Hosting / Firestore rules deployment) without the user's explicit `"yes"`.

## 2. Data Integrity & Honesty (Zero Fake Data)
- **Never show fake data**: Do not populate views with mock tasks, placeholder courses, fake roadmaps, dummy resource links, or fabricated progress stats. Unbuilt phases or empty databases must render honest empty states.
- **Roadmap fidelity**: When converting files from `roadmaps/raw/`, **never delete, shorten, summarize, or invent roadmap content or links**.
  - Extract hidden tabs, collapsed accordions/sections, and JS-rendered content.
  - Preserve original order and exact wording.
  - Split tasks longer than 120 minutes; if duration is missing, estimate it and explicitly mark `estimated: true`.
  - Assign deterministic/permanent task IDs so re-importing an updated file preserves completion progress.
  - Present a source-vs-JSON comparison table (phases, topics, tasks, links) explaining every difference, and ask the user for start date, deadline, priority (1–5), weekly hours, study days, and already-completed work.

## 3. Visual, Motion & Accessibility Rules ("A Forge at Night")
- **Palette**:
  - Background: `#0A0807`
  - Primary text: `#F4EDE6`
  - Muted text: `#A89A8E`
  - Ember orange: `#FF6B1A`
  - Light ember: `#FFB067`
- **Strict Visual Prohibitions**:
  - **No purple** anywhere in UI, shadows, glows, or charts.
  - **No gradient text** (`background-clip: text` is forbidden).
  - **No neon outline on every card** — use fine hairline borders (`1px` subtle warm neutral lines) and **only one warm glow** behind the central clock.
  - **No 3D libraries** (no Three.js / WebGL 3D) — use SVG and Canvas 2D only.
- **Typography**:
  - `Saira` (`@fontsource-variable/saira`, tabular numerals) for the clock and numbers.
  - `Hanken Grotesk` (`@fontsource-variable/hanken-grotesk`) for all prose, labels, and controls.
  - Bundle fonts locally so typography works 100% offline.
- **Motion & Accessibility**:
  - Animate using **`transform` and `opacity` only** (plus lightweight Canvas 2D / SVG state updates).
  - Honor `prefers-reduced-motion: reduce` everywhere.
  - Full keyboard control for every interactive widget (including the 365-day Year Ring scrubber, centre return-to-today trigger, navigation tabs, and modal/skip actions).
  - Maintain at least **4.5:1 text contrast** across all readable text (`#F4EDE6` and `#A89A8E` against backgrounds).

## 4. Time, Dates & Architecture Invariants
- Store all calendar dates strictly as local **`YYYY-MM-DD`** strings using local calendar getters (`getFullYear`, `getMonth`, `getDate`). Never derive local dates via `Date.prototype.toISOString().slice(0, 10)`.
- Scheduler code must be **pure and deterministic** with tests written first, covering the 2026→2027 year boundary, Irish DST transitions (`2027-03-28` and `2027-10-31`), and moving timezones from Dubai (`Asia/Dubai`) to Dublin (`Europe/Dublin`).
- Offline-first storage: IndexedDB first; later synced with Firebase Auth (Google) + Firestore offline persistence + Firebase Hosting on the free Spark plan (**no Cloud Functions**).

## 5. Confirmed Phase 1 Decisions & Environment Notes
- **Clock Display**: 24-hour `HH:MM:SS` with `Saira` tabular numerals.
- **Pre-2027 Ring Behavior**: Before 2027 begins (e.g. `2026-12-31`), the live clock displays the real date while all 365 marks await 2027; scrubbing previews any 2027 day and tapping the centre returns to `today`.
- **New Year Sequence**: 10-second dim lead-in (`23:59:50` → `00:00:00`), followed by an 8-second celebration at `00:00:00` (clock flare, ember burst, 365-mark sweep, 1 January ignition), skippable anytime and replayable from `Settings -> Replay New Year`.
- **Navigation Shell**: Minimal top bar on laptop/desktop (`>= 768px`) and bottom tab bar on phone (`< 768px`).
- **Windows PowerShell Note**: On this Windows machine, PowerShell `.ps1` shims are blocked by ExecutionPolicy; invoke `pnpm.cmd` and `npx.cmd` instead of `pnpm` / `npx` in PowerShell sessions.
