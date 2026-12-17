# Field-27

Field service software by [Two7 Design](https://two7.design): requests, quotes, scheduling, crews in
the field, invoicing and a client portal.

**Field-27 is a modified version of [Crewtavo](https://github.com/jviars/crewtavo) by Joshua Viars.
It is not an official Crewtavo release**, and the Crewtavo author does not support it. For the
original software, its website and its documentation, go to the Crewtavo project.

## What's different from Crewtavo

Modified by Two7 Design, starting 2026-12-17:

- the name, logo and icons shown in the app, and the wording in its messages and database functions
- support contacts and app links, which go to Two7 Design
- upstream's release, mirroring and sponsor files are removed, along with its README and
  contributing guide

Every change is in this repository's commit history, on top of Crewtavo's own. The files under
`docs/` and `deploy/` are Crewtavo's and still use its name.

## Run it

You need Docker and Node 22.13 or newer.

```bash
npm ci
npm run instance
```

See [deploy/README.md](deploy/README.md) and [docs/deploy.md](docs/deploy.md) for settings, updates
and backups. Connect other tools with the [API](docs/api.md) and [webhooks](docs/webhooks.md).

## Rebranding after an upstream merge

`sh scripts/run_field27.sh` applies the Field-27 changes again.

## Help

Email [help@two7.design](mailto:help@two7.design).

## License

Copyright (C) 2026 Joshua Viars. Changes copyright (C) 2026 Two7 Design.

GNU Affero General Public License, version 3 only, with the additional terms in [NOTICE](NOTICE).
See [LICENSE](LICENSE). No warranty. "Crewtavo" and its logo belong to their owner and are used here
only to say what this software is based on.
