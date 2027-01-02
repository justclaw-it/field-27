---
title: Webhooks
summary: Be told at an address of yours when something happens in Field-27.
---

A webhook tells an address of yours when something happens in Field-27: a client is added, a quote is approved, an invoice is paid. Point one at a Zapier Catch Hook, a Make or n8n webhook, or your own server. It gets a signed message within about a minute of each event it wants. To ask for records instead, use the [API](/help/connections/api).

## Add a webhook

Owners, and admins whose role can connect apps, add endpoints under **Settings → API and webhooks**.

1. Under **Webhooks**, choose **Add webhook**.
2. Paste the **Address** your tool gave you. It must start with https://.
3. Add a **Note** so the team knows what it is for.
4. Under **Events to send**, tick the events it wants.
5. Enter your Field-27 password and choose **Add webhook**.

The endpoint's signing secret is shown once. Copy it into your tool or server so it can check each message. Then send a test event.

## Things that trip people up

- You see the signing secret only once.
- Use a separate endpoint for each tool.
