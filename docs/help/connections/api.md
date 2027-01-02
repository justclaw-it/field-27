---
title: API and webhooks
summary: Connect your own tools, such as Zapier, Make or n8n, with API keys.
---

Field-27 has a small, versioned API for a business's own tools: Zapier, Make, n8n, a spreadsheet script or a program of your own. It lists, reads and adds clients, requests, quotes, jobs, visits, invoices and payments, using the business's own API keys. To be told when something happens instead of asking, use [webhooks](/help/connections/webhooks).

## Make a key

Owners, and admins whose role can connect apps, make keys under **Settings → API and webhooks**.

1. Under **API keys**, choose **New key**.
2. Give it a **Name** that says what it is for, such as "Zapier".
3. Under **What it can do**, pick **Read only**, **Choose what it can add** or **Full**.
4. Enter your Field-27 password and choose **Make key**.
5. Copy the key. Keep it private.

Give each tool its own key, so you can see when each was last used and revoke one without touching the others.

## Things that trip people up

- Pick the narrowest access the tool needs.
- Anyone who holds a key can do what it allows. Revoke a key you no longer use.
- The full reference is kept with the source code in the repository's docs folder.
