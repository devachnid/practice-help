# Practice Help

Help for staff using the practice's two apps, Practice HR and AMG Shift Central. It is a static [Astro Starlight](https://starlight.astro.build/) site for `help.ashgrovemedicalgroup.app`. It is open to read and carries `noindex, nofollow`.

## Run it

Needs Node 26 (see `.nvmrc`).

```
npm ci
npm run dev        # http://localhost:4321
npm run build      # build to dist/
npm run test:site  # Playwright against the built site (run build first)
```

Set `PW_CHROMIUM_PATH` to use a Chromium you already have, or run `npx playwright install chromium`.

## Captures

The screenshots and clips come from both apps running on this machine with fictional demo data, with the clock fixed at Wednesday 3 March 2027, 10:00 (London).

Needs:

- Python 3.13 and `git` (the apps are cloned and run in `capture/.work/`, which is git-ignored).
- ffmpeg, for the clips.
- Chromium: `npx playwright install chromium`, or set `CAPTURE_CHROMIUM=<path>` to one you already have.

```
npm run capture:setup            # clone the pinned app commits, install, seed, snapshot
npm run capture:setup -- --repin # move the pins in capture/apps.json to each app's latest main
npm run apps:start               # Practice HR on :8322, Shift Central on :8323
npm run apps:stop
npm run login -- employee sc     # prints a session cookie, to walk the apps by hand
npm run capture                  # run the capture scenarios
```

`capture:setup` is safe to run again: it rebuilds both databases from scratch. A capture run refuses to start if an app checkout is not at the commit `capture/apps.json` pins. Run `capture:setup` (or `--repin`, then commit the new pins) to fix that. Personas are `employee`, `parttime`, `linemanager`, `allteams`, `hr`, `pm` and `partner` (Priya Nair, a demo GP who is a plain staff member; the site has no partner role); the second argument to `login` is `hr` or `sc`.

## Writing

- [STYLE.md](STYLE.md): how pages are written.
- [Design spec](docs/superpowers/specs/2026-12-17-help-site-design.md): what the site is for and how it is organised.
- The sidebar is built from the folders by `integrations/sidebar.mjs`. A how-to folder is labelled with the `area` its pages share; a new folder also goes in `HOW_TO_ORDER` in `integrations/how-to-order.mjs`, which orders the role pages' task lists too. Sections with nothing approved are left out of the live site.
- The home page cards and the role pages' task and reading lists are built from each page's `kind` and `roles`, and list approved pages only.

## Deploy

Two Vercel projects are built from this repo's `main` branch. Both use `vercel.json` (Astro, `npm run build`, output `dist`).

| Vercel project | Address | Environment variable | Shows |
| --- | --- | --- | --- |
| `practice-help` | `help.ashgrovemedicalgroup.app` | none | Reviewed pages only. This is production. |
| `practice-help-review` | its `*.vercel.app` address | `SHOW_DRAFTS=1` | Reviewed pages and drafts, with a draft banner. This is the review site. |

Rules for both projects:

- Leave the build command and output directory as `vercel.json` sets them. Do not set `FIXTURES` or `OUT_DIR`. Both projects build into `dist/`, drafts or not. `dist-drafts/` is only for the local site tests, which set `OUT_DIR` themselves.
- Do not set `SHOW_DRAFTS` on `practice-help`. Without it, draft pages are not built, so they cannot be published by mistake.
- Set `SHOW_DRAFTS=1` on `practice-help-review` for Production and Preview.

Headers (in `vercel.json`): `noindex, nofollow`, `nosniff`, a strict referrer policy, no camera, microphone or location, HSTS and `frame-ancestors 'none'`. The page-level Content Security Policy is built by Astro (`security.csp`) and allows scripts only from this site or by exact hash.

### DNS (Cloudflare)

1. In the `practice-help` Vercel project, open Settings, Domains and add `help.ashgrovemedicalgroup.app`.
2. In Cloudflare, add a CNAME record: name `help`, target the value Vercel shows (usually `cname.vercel-dns.com`).
3. Set the proxy status to **DNS only** (grey cloud), as the `carenav` record is.
4. Wait for Vercel to show the domain as valid, then open the address to check.

The review site needs no DNS record. Its address: _to be added once the project exists_.

## Review

Pages start as drafts (`draft: true`). They are not on the production site until someone approves them.

**Reading the review site.** Open the review site address. Every page is there, and drafts show a banner saying so. Check the page against the app, then tell the author what to change.

**Recording approval.** Only the practice manager or the project owner approves a page. In the page's front matter:

1. Delete the line `draft: true`.
2. Add `reviewed: <date>, <name>`, for example `reviewed: 2027-03-10, A. Manager`.
3. Commit to `main`. Production rebuilds and the page appears.

Pages that explain Q-01, Q-02, Q-03 or Q-13 keep their "under review" note until the open question is settled.
