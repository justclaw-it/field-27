# A throwaway Field-27 demo in one container

Everything a visitor needs to try Field-27, in one image: the database, Auth, the Data API, Storage,
the app, and a made-up company (Acme Paving, from `scripts/seed-demo.mjs`) already loaded. Each
visitor gets their own container, changes whatever they like, and the container is deleted after.

It's a prototype for demos. Don't run a business on it: the database is set not to protect its data.

```bash
docker build -f demo/sandbox/Dockerfile -t field27-demo .
docker run --rm -p 127.0.0.1:8080:8080 field27-demo     # then open http://localhost:8080
```

Opening it signs the visitor in as the owner. A bar at the bottom of each page has:

- **Switch role** (`/demo`): owner, office, crew lead, crew member or subcontractor.
- **Outbox** (`/demo/outbox`): every email and text the demo would have sent. Their links work, so a
  visitor can send a quote and then open it as the client.
- **Source**: this repository, as the license asks.

## How it's kept from reaching anyone

- No email, text, payment or AI keys are set, and usage reports are off.
- Email and texts go to the outbox, through the app's development inbox setting (`MAILPIT_URL`).
- Calls to Stripe, Twilio, Resend and the other services that the app's `LOOKALYKE_URL` setting
  covers go to an address in the container that turns them down.
- A few lookups (addresses, weather) and a mailbox a visitor connects aren't covered by either
  setting. **Run it with outbound internet off**, which the app copes with. To try that:
  `docker network create --internal closed`, then `docker run --network closed ...`.

The app needs no changes for this. It runs with `NODE_ENV=demo`, because a production build ignores
both settings.

## Running it for visitors

- **Put a gateway in front.** The front door signs in whoever reaches it. Pass visitors to port 8080
  only, over plain HTTP. Nothing uses WebSockets.
- **Set the address when building**: `--build-arg DEMO_URL=https://demo.example.com`. Emailed links
  use it.
- **Keep the image private.** Its passwords and signing key are made during the build, so every
  container from one image shares them. Nothing else should use them.
- **Build it again every few days.** The sample schedule is dated around the day it was built.
- It's ready when `/demo/ready` answers 200.
- Uploads are limited to 10 MB each.

## Building it somewhere else

Only the last build step makes passwords, so a host can run that step itself and no image with
passwords in it has to be published. This writes everything else to one file:

```bash
docker build -f demo/sandbox/Dockerfile --target parts --output type=tar,dest=parts.tar .
```

On the host, start from the Postgres image named in the Dockerfile and unpack `parts.tar` at `/`. Then
run the Dockerfile's last steps, from `mkdir` on.

Behind a proxy with its own certificate, add `--secret id=ca,src=<bundle.crt>`.

## Measured

January 1, 2027, on a 4-CPU x86-64 Linux machine with Docker, outbound internet off.

| | |
| :-- | :-- |
| Ready after starting, 2 CPUs | 1.2 to 1.6 s (5 starts) |
| Ready after starting, 1 CPU | 2.3 s (1 start) |
| Memory, just started | about 310 MB, file cache included |
| Memory, peak after opening 12 screens | about 500 MB, in a 1 GB container |
| Image | 3.1 GB on disk, 620 MB to download |
| Building it from nothing | about 2.5 minutes |
