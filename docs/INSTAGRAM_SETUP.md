# Connect Instagram to the planner

The planner reads followers and your three latest posts from each account. It can't post, message or change anything. Allow about 20 minutes for all three.

Meta renames its menus now and then, so a label may differ slightly from what's written here.

## 1. Make each account Business or Creator

Instagram only shares data from professional accounts. It's free. In the Instagram app, for each account:

**Settings → Account type and tools → Switch to professional account**. Creator suits your own two; Business suits BrewNova. A professional account can't be private.

## 2. Make one Meta app

1. Open https://developers.facebook.com/apps and choose **Create app**. Name it `Planner`. If it asks for a type, pick **Business**.
2. Add the **Instagram** product, then open **API setup with Instagram login**.

You don't need App Review, because you only read accounts you own.

## 3. Make a token for each account

1. In that same page, under generating access tokens, add your first Instagram account.
2. Choose **Generate token** beside it, sign in to that account, and copy the token.
3. Repeat for the other two. Check which account you're signed in to each time.

## 4. Put the tokens in the planner

Add these lines to `.env.local`, each with its token after the `=`:

```
INSTAGRAM_TOKEN_MAIN=
INSTAGRAM_TOKEN_CHESS=
INSTAGRAM_TOKEN_BREWNOVA=
```

`MAIN` is the tech, AI and lifestyle account. You can add one now and the others later. Save, restart the planner, then open **Settings → Connections** and choose **Check connection** beside Instagram. Check that each line shows the right @name.

Don't paste a token into a chat or a screenshot.

## Keeping it connected

A token lasts 60 days. The planner renews each one about once a week while you use it, and keeps the newest copy in `.instagram-tokens.local`, which git ignores. If you don't open the planner for 60 days, make new tokens.

## If it doesn't connect

| Message | What to do |
|---|---|
| Not connected yet | The token isn't in `.env.local`, or the planner wasn't restarted |
| Instagram didn't accept the token | Make a new one in step 3 and replace the old line |
| Couldn't reach Instagram just now | Check your internet and that the account is Business or Creator, then try again |

## LinkedIn

LinkedIn stays a link. Reading your own posts needs a permission LinkedIn [isn't accepting requests for](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/community-management-overview?view=li-lms-2026-11).
