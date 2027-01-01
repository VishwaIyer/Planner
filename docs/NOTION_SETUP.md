# Connect Notion to the planner

The planner reads four private Notion pages and never writes to them: [2027 Planner](https://app.notion.com/p/4482955682d381ce93ace269f0ee2645), [Personal Branding](https://app.notion.com/p/3f62955682d3801db412eaf4bf7d7e0b), [Chess Nova](https://app.notion.com/p/4042955682d3809e8192e492c686e463) and [BrewNova](https://app.notion.com/p/8022955682d38211bbc4813b0f38699b). It takes about five minutes.

## 1. Make a read-only key

1. Open https://app.notion.com/developers/connections, in the workspace that holds the 2027 Planner page (Vishwa Hariharan Iyer’s Space). A key from any other workspace can’t see these pages.
2. Choose **New connection**. Name it `Planner`. Under **Authentication method**, pick **API token**. Choose **Create connection**.
3. Open the **Configuration** tab. Leave **Read content** on, and turn the update, insert and user information options off.

## 2. Let it see only these pages

1. Open the **Content access** tab and choose **Edit access**.
2. Pick **2027 Planner**, **Personal Branding**, **Chess Nova** and **BrewNova**, and nothing else. The four databases sit inside 2027 Planner.

Anything inside those pages becomes readable by the key, including BrewNova's Client Work Board. The planner only shows the titles of what's directly inside Personal Branding, Chess Nova and BrewNova.

## 3. Put the key in the planner

1. In the project folder, create a file called `.env.local` if there isn't one. Git ignores it.
2. On the **Configuration** tab, copy the **API token** and add this line to the file, with your token after the `=`:

   ```
   NOTION_API_KEY=
   ```

3. Save, then restart `pnpm dev`.
4. In the planner, open **Settings → Connections** and choose **Check connection**. It should say "Connected."

Don't paste the key into a chat, a screenshot or `.env.example`. If it ever leaks, replace it on the **Configuration** tab.

## If it doesn't connect

| Message | What to do |
|---|---|
| Notion isn't connected yet | The key isn't in `.env.local`, or the server wasn't restarted |
| Notion didn't accept the key | Copy the token again, with no spaces or quotes |
| The key works, but it can't see your 2027 Planner page | Repeat step 2 |
| Connected, but the key can't see: … | That database was moved out of the page, or deleted |

## How the cards read it

- **Daily Gyan** feeds Morning Gyan and One concept a day. Each slot shows the newest row of its `Kind` dated today or earlier. An older row shows its date.
- **Personal Branding**, **Chess Nova** and **BrewNova** list the four pages or databases edited last inside them.
- **Research Papers**, **Tech Projects** and **Course Notes** show the three pages you edited last.
- Don't rename the columns or the `Kind` options; the planner looks for those exact names.
- New rows appear within about 10 minutes, or straight away with **Check connection**.
