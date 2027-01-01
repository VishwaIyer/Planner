# Connect Notion to the planner

The planner reads one private Notion page, [2027 Planner](https://app.notion.com/p/4485152ff96f81e3bd5bcf608daae134), and never writes to it. It takes about five minutes.

## 1. Make a read-only key

1. Open https://app.notion.com/developers/connections, in the workspace that holds the 2027 Planner page.
2. Choose **New connection**. Name it `Planner`. Under **Authentication method**, pick **API token**. Choose **Create connection**.
3. Open the **Configuration** tab. Leave **Read content** on, and turn the update, insert and user information options off.

## 2. Let it see only this page

1. Open the **Content access** tab and choose **Edit access**.
2. Pick **2027 Planner** and nothing else. The four databases sit inside it.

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
- **Research Papers**, **Tech Projects** and **Course Notes** show the three pages you edited last.
- Don't rename the columns or the `Kind` options; the planner looks for those exact names.
- New rows appear within about 10 minutes, or straight away with **Check connection**.
