---
title: Texting with Quo
summary: Text from the Quo number your clients already know.
---

If your business already uses **Quo** (once called OpenPhone) for its phone number, Field-27 can text from that number instead of a Twilio number.

- **From Field-27 to Quo**: reminders, on-my-way texts, quotes, invoices and texts from **Messages** go out from your Quo number and show in your Quo inbox.
- **From Quo to Field-27**: clients' replies come into **Messages**. Texts your team sends from the Quo app appear on the client's timeline.
- **Calls**: each call on your Quo number goes on the client's timeline, answered, missed or voicemail.

An owner, or an admin who can connect apps, connects it on the **Apps** page.

## Before you start

- A Quo workspace with a number, and an API key made by a workspace owner or admin.
- US texting registration for your number, done in Quo.
- Credits for texts sent through Quo's API.
- Call summaries need a Quo plan that includes them.

## Connect Quo

1. Open **Apps → Quo** and choose **Install**.
2. In Quo, open **Workspace Settings → API** and choose **Generate API key**.
3. Back in Field-27, paste it under **Quo API key** and choose **Check key**.
4. Pick the number to text from and choose **Connect**.
5. Under **Replies and calls**, choose **Send a test**.

## Things that trip people up

- Field-27 sets up a webhook in Quo for you. Do not add one yourself.
- Quo only sends replies to a public https address.
