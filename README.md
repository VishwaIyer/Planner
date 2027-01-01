# 2027 Second Brain

Private planning, learning, training, content, clients, career, money, chess, and AI agent control room for Vishwa's 2027.

## Local Setup & Run

```bash
pnpm install
pnpm typecheck
pnpm test:run
pnpm dev
```

Open `http://localhost:3000` while developing.

### Everyday use

Double-click **Planner** on the desktop. It starts the planner if needed and opens `http://localhost:3027`. After a code change, the next click builds the new version first. To put the icon back, run `scripts/make-shortcut.ps1`.

### Where the data is

- `Planner data\planner.json` in your user folder, saved after every change. Every browser on the laptop opens the same file. Set `PLANNER_DATA_DIR` to use another folder, or `off` for none.
- `Planner data\backups` holds one copy per day used (the last 30) and a copy from just before each restore. Restore them in Settings.
- Each browser also keeps its own copy, so nothing is lost if the file can't be reached for a while.
- The deployed copy has no access to any of this and keeps its data in the browser only.

### Optional Playwright E2E

```bash
pnpm test:e2e
```

## Optional Cross-Device Sync (Firebase, not built yet)

1. Copy `.env.example` to `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
2. Fill in your Firebase Web SDK keys (`NEXT_PUBLIC_FIREBASE_*`) and your single-user Firebase Auth UID (`ALLOWED_OWNER_UID`).
3. Lock Cloud Firestore to your UID only in `firestore.rules`:
   ```firestore
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /users/{uid}/{document=**} {
         allow read, write: if request.auth != null && request.auth.uid == "<YOUR_FIREBASE_UID>";
       }
     }
   }
   ```
   Verify with the Firestore Rules emulator that both signed-out visitors and any other Google account are denied.

## Key Principles

- **Time:** Stored in UTC ISO-8601; displayed and computed in `Europe/Dublin` with Monday-start weeks.
- **Money:** Stored strictly as integer minor units (cents/paise). Budget and Workout Routine start genuinely empty.
- **Agents:** Zero paid AI API calls. Claude, Gemini Pro, and Muse run via `CopyAndOpenTransport` with a fenced-JSON reply validator and a hard budget redaction gate.
- **Privacy & Safety:** `noindex` on every route; SSRF checks on `/api/metadata/paper` and `/api/metadata/link`; full JSON backup/restore and Markdown export in Settings.