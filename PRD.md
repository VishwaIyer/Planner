# Build brief: my 2027 second brain

You are the lead product designer and senior full-stack engineer on this project. Build a private web app that runs my whole 2027: planning, learning, training, content, clients, money, job search and AI agents in one place.

Before writing any code:

1. Save this whole brief as `PRD.md` in the project root. Re-read it at the start of every phase.
2. Read every file in `/roadmaps-inbox` and `/guides-inbox`. List what you found.
3. Write an implementation plan covering the data model, routes, components and risks.
4. Ask me about anything that is contradictory or missing. Then STOP and wait for my approval.

Build one phase at a time (section 9). Stop at the end of each phase, show me screenshots at 390px and 1440px, and wait for my go-ahead.

Use these installed skills when they apply: `frontend-design` before designing any screen, Emil Kowalski's design engineering skill for motion, `impeccable` to audit each finished phase, Vercel's React skills for code review, Context7 for current library docs, Playwright for browser tests. If a skill is missing, tell me and carry on.

---

## 1. Who I am and what 2027 is for

I'm Vishwa. I'm a former backend engineer (Java, Spring Boot, DevOps) doing an MSc in AI and Data Science at UCC in Cork, Ireland.

**My 2027 goals, in priority order. Make the order editable in Settings.**

| # | Goal | Evidence that it is working |
|---|---|---|
| 1 | Land a six-figure (EUR 100k+) AI job in Ireland | Applications, conversations, interviews, portfolio proof |
| 2 | AI consulting for Irish businesses | Leads, calls, paying clients |
| 3 | Content creation in tech and lifestyle, plus my personal brand | Published pieces, consistency |
| 4 | Video editing as a skill and a service | Edits finished, client work |
| 5 | Chess improvement | Rating, training hours, mistakes fixed |
| 6 | Hybrid athlete fitness | Sessions completed, key benchmarks |

**Fixed points to seed:** programming contest on 14 March 2027 (Java), UCC chess AI hackathon in February 2027 (date to be confirmed), MSc ends September 2027.

**My real capacity:** 6 focused hours on weekdays, 8 on Saturday and Sunday. The app must never plan more than this.

---

## 2. The idea that makes this different

Most planners are storage. This one has a point of view: **every day is a scene, and the year is one continuous film.**

- **The Horizon.** One thin line of orange light runs across the Today screen. A glow travels along it through the day as real time passes. Focused work makes the line brighter. It is the app's single signature element, so everything around it stays quiet.
- **Today opens on one sentence**, in large type, written from real data. Example: "Friday. Six hours, three things that matter." Generate it from templates, not AI.
- **The midnight cut.** If the app is open at midnight, the screen fades to black, shows the new day number out of 365, and fades up on the new plan. Skippable, and never longer than 3 seconds.
- **The Reel.** The whole year on one screen as 365 thin vertical frames. Each frame's brightness is how much of that day's plan got done. Hover or tap to see the day. Past days are lit, future days are dark, and fixed points are marked.
- **Everything connects.** Finishing work in one area creates material for another. See section 5.

---

## 3. Visual direction: quiet cinematic

Dark, minimal, large type, lots of empty space, subtle glow. Think film title cards, not a SaaS dashboard.

**Starting colours**

| Token | Value | Use |
|---|---|---|
| ink | `#2E1C0E` | Background (warm brown, not near-black) |
| surface | `#3D2814` | Panels |
| raised | `#4B321D` | Menus, dialogs |
| text | `#F3ECE4` | Primary text |
| muted | `#CDBFAE` | Secondary text |
| ember | `#FF7A1A` | The one accent |
| ember-dim | `#8F4514` | Quiet accent states |

**Rules**

- Ember means "now" or "needs you". Never use it as decoration.
- Glow appears only on the Horizon, the active timer and today's frame in the Reel.
- Use one variable type family with a width axis, such as Archivo: wide and light for titles, normal for text, tabular figures for numbers.
- Separate things with space and type size first, then hairlines. Don't put every item in a rounded card.
- Not allowed: purple or blue gradients, glassmorphism, emoji as icons, grids of identical stat cards, tiny uppercase labels above every heading, fake data.
- Exception, approved by Vishwa: the home screen defaults to a live card dashboard headed "Veni Vidi Vici", with a dark artwork background and drifting embers. Its rules are in `AGENTS.md`. The two original Today layouts remain in Settings, and every other page keeps this quiet style.
- Motion explains a change of state. 150 to 250ms for interface, up to 600ms for scene changes. Respect `prefers-reduced-motion`.
- Text contrast must pass WCAG AA. Everything works by keyboard. Touch targets are at least 44px.
- Every empty state says what goes there and offers one action.

---

## 4. Sidebar and tabs

Collapsible sidebar on desktop. On phones, a bottom bar with Today, Tasks, Capture, Agents and More.

### Plan
**Today** (home). The sentence, the Horizon, the day's plan in time blocks, a capacity bar (planned against available hours), and a focus timer that logs actual time to the task.

**Weekly planner (home).** Monday to Sunday, with today marked. I move tasks here from Tasks whenever I need them, drag them or use Move to change the day, and can plan other weeks; a full day asks what to take off.

**Tasks.** One list holding every course, its sections and every concept in them as tasks, plus anything I add. Courses open to show their sections; search looks through all of it. Add task makes a new one, in my own list or a course. "Weekly planner" on a task moves it to today.
- Board view with columns: To do, Today, Doing, Done, for my own tasks and the course tasks I've moved to today. Drag and drop, with a keyboard alternative.
- List view with filters by goal, progress, effort, energy and due date.
- Task fields: title, goal, course and section, estimate, energy (deep or light), due date, status, subtasks, notes, links, rollover count, assigned agent.
- Add a task in one line: `Edit reel for client 45m #video fri` fills in the fields.

**The Reel.** The year view from section 2, plus month and quarter goals.

**Weekly review.** Sunday evening, about 10 minutes, one question per screen: what got done, what slipped, planned against actual hours, which goal was neglected, the three priorities for next week. Includes the life score (section 5).

### Learn
**Guides.** A library showing name, topic, tags, last opened and a Drive link. Fast search.

**Research papers.** Add by arXiv ID, DOI or URL and fetch the title, authors and abstract through a server route. Stages: To read, Skimming, Reading, Understood, Implemented. Each paper gets a five-line note: problem, idea, evidence, weakness, how I could use it. Bring notes back for recall after 3, 14 and 45 days.

**Tech links.** Saved links with tags, a reason for saving, and read state. Paste a URL and fetch its title and icon. A "one for today" pick resurfaces forgotten links.

### Body
**Gym.** My training plan: this week's session with sets, how-to, swaps and the kg I used; the running build; tests; and a guide. Mark done fills the Training log. Lighter weeks show their real sets, and a week can be repeated. The plan is loaded from `library/training-plan.json`, which stays on this laptop because the repository is public. I can still add my own sessions (strength, run, intervals, conditioning, mobility, rest). Do not invent a programme.

**Food.** The plan's meals by day with ticks and totals against its target, a shopping list with ticks and prices, and cooking notes. Meals follow the calendar even when a training week is repeated. I can add my own meals.

**Habits.** Habits only, with streaks. Gym, Food and Habits each have their own home card.

**Training log.** The log: sessions completed, lifts (sets, reps, load), runs (distance, time, pace), sleep and how I feel out of 5, with trends over time. Flag it when hard leg work and hard running land on back-to-back days.

### Create
**Content studio.** Pipeline: Idea, Script, Shoot, Edit, Scheduled, Published. Pillars: tech and lifestyle. Fields: hook, format, platforms, script, shot list, Drive link, publish date, result. Calendar view. "Make cuts" turns one long piece into child tasks for short versions.

**Clients.** A light CRM for AI consulting and for video editing and brand content. Pipeline: Lead, Contacted, Call booked, Proposal, Active, Done. Next action and date are required on every open lead. Track projects, weekly fees, and paid or unpaid.

**Career.** Applications pipeline, contacts with last-contact dates and follow-up reminders, target companies, interview notes. Add a **proof map**: skills the roles ask for in one column, my evidence (project, certificate, post) in the other, with gaps clearly shown.

### Money
**Budget.** A calm monthly view that answers one question first: "How much can I still spend this month?"
- **Monthly plan:** income, fixed costs, flexible categories and savings, each showing planned, spent and left. Copy last month's plan in one tap.
- **Fast entry:** `12.50 lunch` in quick capture or the command bar logs an expense, guesses the category from my past entries and lets me correct it.
- **Income:** a client payment marked paid in Clients appears here automatically, without being counted twice.
- **Subscriptions:** cost, renewal date, last used, and a reminder 5 days before renewal. Show the yearly cost of each.
- **Goals and repayments:** target, paid or saved so far, and the projected finish date at the current pace.
- **CSV import** from a bank statement: map columns, preview, skip duplicates. No bank login and no bank connection.
- **Currencies:** EUR is the base, with INR as a second currency. Store the original amount and the exchange rate used. Rates can be typed in by hand.
- **Month close:** three numbers (in, out, kept), the biggest change from last month, and one decision for next month. Add it to the first weekly review of each month.
- Store money as integer minor units, never floating point. Start empty: do not invent figures. Never store account or card numbers. Include a "hide amounts" toggle.

### Play
**Chess.** Every chess course and its tasks, which live here and not in Tasks. A chess task can still be moved to the Weekly planner. Rating history, training log and mistake deck were removed on 1 January 2027 at Vishwa's request. Seed these links:
- Chess library: https://drive.google.com/drive/folders/13FmpT4-hU01XpRRUGgrmnKmHzCLiFHyM
- Chess.com: https://www.chess.com/home (replaced the Chess curriculum folder on 2 January 2027)

### Command
**Agents.** See section 6.

**Settings.** Goals and their order, capacity per weekday, planner weights, agents, usernames, export and import.

---

## 5. The logic that makes it feel intelligent

All of this is plain, tested TypeScript. No AI calls.

**Auto-planner.** Each evening, and on request, propose the next day:
1. Start with that day's capacity and subtract fixed commitments.
2. Score every available task on goal priority, due-date urgency, how neglected its goal is this week, course order and rollover count.
3. Fill to 85% of capacity and leave the rest as slack.
4. No more than two deep blocks in a row. Mix at least two goals on a normal day.
5. Mark three tasks as "the three that matter".
6. **It is only a proposal.** I approve, drag, swap or remove. Nothing is final until I approve it.
7. Every proposed task can show why it was picked, in one plain sentence.

**Rollover with a limit.** Missed tasks roll to the next plan and the count goes up. On the third rollover the task is blocked until I choose: do it first tomorrow, shrink it to 25 minutes, or drop it with a reason.

**Honest estimates.** Compare estimated with actual time per goal. After 5 completed tasks, suggest a correction such as "Video edits take you 1.6 times your estimate."

**Life score.** Per goal, weekly: hours done against hours intended, and days since last touched. Show it as a simple balance chart, and always name the one goal that needs attention. Never shame me. State the fact and suggest one next step.

**Connections**
- Finishing a course task offers "Turn this into content", which creates an idea in Content studio with the context filled in.
- Finishing a project or certificate offers "Add to proof map".
- A paper marked Implemented offers both.
- Winning a client offers a case study idea.
- Every item shows its backlinks.

**Command bar** (`Ctrl/Cmd + K`). Search everything, jump anywhere, add anything, start a timer, run an agent recipe.

**Quick capture.** A floating button on phones. Installable as a PWA with a Web Share Target, so I can share a link or video from any Android app straight into an Inbox. The Inbox sorts items into tasks, links, papers or ideas with one tap.

---

## 6. Agents tab: a control room with no API keys

I use Claude, Muse and Gemini Pro through their normal apps. Do **not** add paid API calls. Put sending behind an `AgentTransport` interface so live chat could be added later.

**Agent registry.** Name, strengths, URL, colour and notes, all editable. Seed it with:
- Claude: scripting, copywriting, coding, planning. `https://claude.ai/new`
- Gemini Pro: market and competitor research, Google tools. `https://gemini.google.com/app`
- Muse: studying competitors' Reels and videos. Leave the URL blank and ask me for it.

**Recipes.** Reusable prompts with variables, such as `{{today}}`, `{{task}}`, `{{course_task}}`, `{{paper_note}}`, `{{client}}`. Each recipe has a recommended agent. Seed 12 useful ones across learning, content, clients, career and chess.

**The round trip.** This is the important part:
1. I choose a recipe and an item. The app builds a complete prompt with the right context and shows me exactly what will be shared.
2. One tap copies it and opens the agent.
3. The prompt asks the agent to finish with a fenced JSON block in a schema the app defines.
4. Budget data is never added to a prompt unless I tick it for that one prompt.
5. I paste the reply back. The app validates it and shows a preview, then creates the tasks, content ideas or notes I accept.

**Mission board.** Work given to agents, in columns: Ready, Sent, Reply in, Reviewed. It shows which agent has what and how long it has been waiting.

---

## 7. Getting my roadmaps in

> Done. Since 1 January 2027 roadmaps are courses in Tasks, and the separate Roadmaps page is gone. The originals open from Guides and from each course.

My roadmaps and guides are on my laptop as HTML, PDF, Word and Markdown files. I will copy them into `/roadmaps-inbox` and `/guides-inbox`, and also upload them to Google Drive.

- **You** (the coding agent) read those files and turn each roadmap into structured JSON: roadmap, phases, steps, estimate, dependencies, links. Save to `/seed` and validate with Zod.
- Keep my wording. Do not invent steps. If an estimate is missing, add one and mark it `estimated: true`.
- Show me a table of name, phases, steps and total hours before importing.
- Compare the total hours with my yearly capacity and tell me plainly if it doesn't fit.
- Importing the same file again updates it without duplicating tasks or losing progress.
- Add `/roadmaps-inbox`, `/guides-inbox` and `/seed` to `.gitignore`.

**Drive links.** Start with a paste-a-link field. In a later phase add Google Picker with the narrow `drive.file` scope. Do not ask for access to my whole Drive.

---

## 8. Technical requirements

- Next.js App Router, strict TypeScript, Tailwind, accessible headless components. Check current stable versions with Context7.
- Used on one laptop, with no cloud: every change is saved to `Planner data/planner.json` in the user folder, with daily backups and Restore in Settings. A desktop icon starts it.
- Later, if I want it on my phone: Firebase Authentication with Google sign-in and Cloud Firestore with offline persistence.
- **Private to me.** Security rules allow only my user ID. Test that a different account and a signed-out visitor are both refused. Set `noindex`.
- No secrets in client code or in git. Supply `.env.example`.
- Stay on free tiers. Tell me before using anything that needs a paid plan. Files stay in Drive, so don't add file storage.
- Store times in UTC and show them in `Europe/Dublin`. Handle clock changes. Weeks start on Monday.
- Export everything to JSON and Markdown, and restore from the JSON.
- Server routes that fetch URLs must block private network addresses and limit size and time.
- Unit tests for the planner, rollover, recall schedule, quick-add parser and all budget calculations. Playwright tests for the main journeys.

---

## 9. Phases

**Phase 0: Plan.** Brief saved, inbox read, plan written, questions asked. STOP.

**Phase 1: Look and shell.** Tokens, type, sidebar, mobile bar, and the Today screen with the Horizon using clearly labelled sample data. Show me **two different Today layouts** and let me choose. STOP.

**Phase 2: Core.** Sign-in, sync, security rules, Tasks, quick add, focus timer. STOP.

**Phase 3: Brain.** Course import into Tasks, Guides, auto-planner, rollover, capacity. STOP.

**Phase 4: Agents and capture.** Registry, recipes, round trip, mission board, command bar, PWA and share target. STOP.

**Phase 5: Work.** Content studio, Clients, Career with proof map, Budget, connections. STOP.

**Phase 6: Growth.** Research papers, Tech links, Chess, Gym, Training log. STOP.

**Phase 7: The film.** The Reel, weekly review, life score, midnight cut, full design and accessibility audit, deployment. STOP.

**A phase is finished only when:** tests pass, there are no console errors, it works at 390px and 1440px and by keyboard alone, it survives a refresh and going offline, and you have looked at the screenshots yourself and fixed what looks generic.

---

## 10. How to work with me

- I'm an engineer. Be direct, skip the hype, and tell me when an idea of mine is bad.
- Never claim something works unless you ran it. Show the evidence.
- If you must choose between more features and a better Today screen, choose the Today screen.
- Commit after each working step with a clear message.
- Finish each phase with three short lists: what works, what doesn't yet, what you need from me.

**Start with Phase 0 now.**
