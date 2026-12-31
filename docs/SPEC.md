Build "Ember 27", my personal 2027 planner web app. It turns my learning roadmaps into a day-by-day plan. One user (me), on laptop and phone, synced, working offline.

HOW TO WORK
- Build in the phases below. Plan one phase, wait for my approval, build it, test it in the browser at 390x844 and 1440x900, show screenshots, then stop.
- First, save this prompt as docs/SPEC.md and create an AGENTS.md with the key rules, so later conversations have the context.
- Ask me about anything unclear before planning. Never delete, shorten or invent roadmap content or links. Never show fake data. Never deploy without my yes.

STACK
Vite, React, strict TypeScript, Tailwind, Motion, Zod, Vitest, Playwright. SVG and Canvas 2D for visuals, no 3D library. IndexedDB first, then Firebase Auth (Google), Firestore with offline cache, and Hosting on the free Spark plan. No Cloud Functions.

LOOK
A forge at night: near-black #0A0807, text #F4EDE6, muted #A89A8E, ember orange #FF6B1A, light ember #FFB067. One warm glow behind the clock, a faint drifting ember field, fine lines. Saira for the clock and numbers, Hanken Grotesk for the rest. No purple, no gradient text, no neon outline on every card. Smooth motion using transform and opacity only, with reduced-motion support, full keyboard control and 4.5:1 text contrast.

SIGNATURE: THE YEAR RING
A ring of 365 marks, one per day of 2027, around a large live clock.
- Completed days burn orange, missed days stay dim grey, and today pulses.
- Dragging around the ring moves through the year, and that day's tasks update live. Tap the centre to return to today.
- Each active roadmap is a small body on its own orbit, positioned by percentage complete.
- Completing a task sends an ember from its checkbox to today's mark.

MIDNIGHT
When the local date changes, the finished day settles into the ring and the new day's tasks rise in. Also handle a tab that was asleep at midnight. On New Year, run an 8-second sequence: the interface dims from 23:59:50, the clock flares at 00:00, embers burst, 365 marks light up in a sweep, and 1 January ignites. It can be skipped, and Settings has a "Replay New Year" button.

ROADMAPS
My roadmaps are HTML, PDF, Word and Markdown files in roadmaps/raw/. Convert each one to validated JSON: roadmap > phases > topics > tasks > resources.
- Read hidden tabs, collapsed sections and content drawn by JavaScript.
- Keep the original order and wording. Split tasks over 120 minutes. If there is no duration, estimate it and mark it as estimated.
- Give every task a permanent ID, so importing an updated file keeps my progress.
- Show a table comparing phases, topics, tasks and links in the source and the JSON. Explain every difference.
- Ask me for the start date, deadline, priority (1 to 5), weekly hours, study days and what is already done.

SCHEDULER (pure, deterministic code; write the tests first)
- Study time: 6 hours a day Monday to Friday, 8 hours on Saturday and 8 hours on Sunday (46 hours a week). All editable, with custom hours for any date, including 0 for a day off.
- At most 3 roadmaps a day. Tasks stay in order and are never split. Never exceed a day's hours, except for tasks I pin.
- Roadmaps with deadlines go first, at the pace needed to finish 3 days early.
- Open-ended roadmaps share the remaining time by weekly target and priority. None goes more than 3 weeks without time unless deadline work fills the days.
- Missed work moves forward automatically. Show the effect calmly: "3 tasks moved. Cloud now finishes 9 June, 1 day later."
- Freeze today's plan when I first open it. Recalculate later days after every change. Add "Pull next" and "Rebuild today" buttons.
- Add a "Take a day off" button that sets a date to 0 hours, moves its tasks forward and shows the new finish dates before I confirm.
- Warn me when I'm overbooked, when a deadline will be missed, or when a roadmap gets no time.
- Store dates as local YYYY-MM-DD. Test the year boundary, the Irish clock changes (28 March and 31 October 2027) and a move from Dubai to Dublin time.

VIEWS
- Today: ring and clock, tasks with minutes and resource links, personal tasks on a time rail, water, movement and habits
- Roadmaps: progress, phases, editable settings, and projected finish. Preview the effect of a change before I save it.
- Trajectory: a 12-month timeline, milestones, yearly goals and progress per skill
- Resources: every link from every roadmap, searchable and filterable
- Settings: hours, date overrides, import, full export and restore
Seed two editable milestones: programming contest on 14 March 2027, and MSc ends in September 2027.

PHASES
1. App shell, clock, year ring, midnight and New Year sequence
2. Roadmap format, import, storage and scheduler
3. Today
4. Roadmaps, Resources and orbits
5. Trajectory and Settings
6. Sync, sign-in, installable phone app, and security rules that allow only my account. Then stop before deploying.
7. Check the running app against this spec and list every gap
