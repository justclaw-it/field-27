---
title: Stripe
summary: Take card and bank payments through your own Stripe account.
---

Field-27 takes card and bank payments through your own Stripe account, so the money goes straight to you. Connecting takes one key, which Stripe makes for you. The same key lets you refund payments and, if you turn it on, charge clients' saved cards automatically.

## Connect Stripe

1. Open **Apps → Stripe**, choose **Install**, then **Get a key from Stripe**. Sign in to Stripe if asked.
2. Stripe opens a new key with what Field-27 needs already set. Most of the list stays at **None**. That is expected.
3. Scroll to the bottom of Stripe's page, choose **Create key**, and enter the code Stripe sends you.
4. Copy the key Stripe shows and paste it into Field-27.
5. Type your Field-27 password and choose **Connect**.

Field-27 checks the key and adds the webhook it needs to your Stripe account. Stripe then shows as installed.

## Getting paid

Sending an invoice also creates it in Stripe. Field-27 still emails or texts the client. The **Pay** button in the Client Hub opens Stripe's page for that invoice, and a client cannot pay it twice. Bank payments show as on their way until they clear.

## Things that trip people up

- Connecting, replacing or removing the key always asks for your password. Every owner is notified.
- An older key may not be able to save cards, charge them or refund. The Stripe page then says **Update your key**. Choose **Get a new key** and repeat the steps.
- Stripe keeps its fee when you refund.
- For autopay, see **Settings → Payments**.
