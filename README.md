# Practice Help

Plain-language help for staff using the practice's two linked apps, **AMG Shift Central** (rota, shifts, leave and sickness) and **Practice HR** (people, records, checks, training and policies). It is a static [Astro Starlight](https://starlight.astro.build/) site at <https://help.ashgrovemedicalgroup.app>. It is open to read, with no sign-in, and every page and response carries `noindex, nofollow`.

Every page starts as a draft. Drafts are shown only on the review site until the practice manager or the site owner approves them (see [Review and approval](#review-and-approval)).

- [STYLE.md](STYLE.md): how pages are written.
- [Design spec](docs/superpowers/specs/2026-12-17-help-site-design.md): what the site is for and how it is organised.

## Run it

Needs Node 26 (see `.nvmrc`).

```
npm ci
npm run dev                  # http://localhost:4321, approved pages only
SHOW_DRAFTS=1 npm run dev    # the same with drafts, as on the review site
npm run lint:content         # the content rules (see below)
npm run test:unit            # vitest
npm run build                # build to dist/ (approved pages only)
SHOW_DRAFTS=1 npm run build  # build to dist/ with drafts
npm run test:site            # Playwright against two fresh builds (it builds them itself)
```

`test:site` runs `scripts/serve-test-sites.sh`, which builds the site twice with the `_fixtures` test pages (`dist/` without drafts on :4321, `dist-drafts/` with drafts on :4322) and serves both. `OUT_DIR` is set only there; every other build goes to `dist/`.

Playwright needs Chromium: run `npx playwright install chromium`, or set `PW_CHROMIUM_PATH` to one you already have. The site tests and the captures both use it.

## Writing a page

Pages live in `src/content/docs/`:

| Folder | What goes there |
| --- | --- |
| `getting-started/` | Signing in and finding your way. |
| `how-it-works/` | Concepts: the two apps, roles and permissions, emails. |
| `how-to/<area>/` | One task per page, as numbered steps. |
| `rules/` | How the apps work out leave, sick pay and triggers, each with a worked example. |
| `roles/`, `index.mdx` | Navigation pages. Their links are generated, never hand-written (see below). |
| `glossary.mdx`, `who-to-ask.mdx` | Reference pages. |
| `_fixtures/` | Test pages, built only with `FIXTURES=1` (the site tests). |

Read [STYLE.md](STYLE.md) first. It covers voice, labels in **bold**, the banned phrases and the shape of a how-to page and a rules page.

### Frontmatter

```yaml
---
title: Request leave                 # an action, for a how-to page
description: One sentence, shown in search and on cards.
kind: task                           # task | rule | concept | page
roles: [employee, line-manager]      # employee, line-manager, hr-manager, practice-manager
area: Leave                          # how-to pages: the sidebar label their folder shares
sidebar:
  order: 1                           # position within its folder
sources:                             # what every fact was checked against
  - shift-central/docs/admin/leave.md#requesting-leave-staff
  - shift-central/leave/views/request.py
draft: true                          # every new page; removed on approval
# reviewed: 2027-03-10, A. Manager   # added on approval
---
```

- `kind`: `task` for how-to pages (required there), `rule` for rules pages, `concept` for how-it-works pages, `page` for everything else.
- `roles` decides which role pages list the page (and the role chips under its title). A task page needs at least one role.
- `sources` are paths in the app repos (`shift-central/…`, `practice-hr/…`) or requirement and question IDs (`LV-14`, `Q-01`). The `<Sources />` component lists them at the foot of the page with the pinned app commits. Where the docs and the code disagree, the code wins.
- `draft` and `reviewed`: see [Review and approval](#review-and-approval).

### Components

Import them from `src/components/` (copy the import lines from a page in the same folder).

| Component | Use |
| --- | --- |
| `<Shot src="leave/request-leave-1" alt="…" caption="…" phone />` | A screenshot from `src/assets/captures/`. `alt` is required. `phone` shows it at phone width. |
| `<Clip src="…" caption="…" />` | A short MP4 with its poster. `caption` is required. |
| `<UnderReview topic="Q-01">…</UnderReview>` | The "This rule is under review" note. Required on any page whose `sources` include Q-01, Q-02, Q-03 or Q-13. |
| `<Sources />` | The sources list at the foot of the page. |
| `<Timeline … caption="…" />` | A worked-example timeline (lanes of dated segments). |
| `<Diagram name="two-apps" />` | A hand-made SVG from `src/assets/diagrams/`. |
| `Steps`, `Tabs`, `TabItem`, `Aside` | Starlight's own, from `@astrojs/starlight/components`. |

A `<Shot>` or `<Clip>` that names a missing file fails the build and `lint:content`, naming the file.

### What the checks enforce

`npm run lint:content` fails on: a how-to page without `kind: task` and a role; a rules page without sources; Q-01, Q-02, Q-03 or Q-13 in sources without `<UnderReview>`; a missing capture; a `<Shot>` without `alt` or a `<Clip>` without `caption`; a banned phrase; or more than 400 words of prose on a how-to page (it warns over 300).

The build fails on any broken internal link, including a link from an approved page to a draft (drafts are not built for production). So link from an approved page only to approved pages.

### Navigation

- The sidebar is built from the folders by `integrations/sidebar.mjs`. A how-to folder is labelled with the `area` its pages share. A new how-to folder also goes in `HOW_TO_ORDER` in `integrations/how-to-order.mjs`, which orders the role pages' task lists too. Sections with nothing approved are left out of the live site.
- The home page cards and the role pages' task and reading lists are built from each page's `kind` and `roles` by the components in `src/components/` (`TaskList`, `ReadingList`, `RoleCards`, `SectionCards`). They list built pages only, so a draft never leaves a dead link.

## Captures

Every screenshot and clip is made by a script, from both apps running on this machine with the fictional demo cast. Nothing is taken from the live apps.

- **Pinned apps.** `capture/apps.json` pins one commit of each app. `capture:setup` clones them into `capture/.work/` (git-ignored), makes a Python virtualenv for each, seeds both with the apps' own demo seed (`seed_demo`, emails `staff+first.last@example.org`), syncs Shift Central from Practice HR, tidies the seed text and stamps the seeded message at exactly 10:00 (`capture/tidy.ts`), and snapshots both databases. Every scenario starts from that snapshot.
- **Frozen time.** Both apps and the browser run at Wednesday 3 March 2027, 10:00 (London), through `capture/timeshim/sitecustomize.py` (time-machine) and Playwright's clock.
- **No outside network.** The apps are started with a proxy that does not exist (`captureEnv` in `capture/apps.ts`), so nothing leaves the machine. The two apps still reach each other on 127.0.0.1.
- **Demo cast only.** The personas in `capture/personas.ts` are fictional people: `employee` (Sophie Brennan), `parttime` (Liam Doyle), `linemanager` (Fiona Marsh), `allteams` (Rosa Delgado), `hr` (Jo Whitaker), `pm` (Morgan Ellis), `partner` (Priya Nair, a GP with ordinary staff access), `nurse` (Grace Tanaka), `latedesk` (Aisha Rahman) and `starter` (Bethan Lloyd, made during a scenario).
- **Output.** Scenarios are in `capture/scenarios/<area>.capture.ts`. `shot()` writes `src/assets/captures/<area>/<name>.webp`; `clip()` writes `<name>.mp4` and `<name>.poster.webp`. These files are committed. Each test signs in afresh (sessions last 10 minutes), makes the state it needs through the apps' own screens and never depends on another test.

Needs Python 3.13, `git`, ffmpeg (for clips) and Chromium (see [Run it](#run-it)).

```
npm run capture:setup                 # clone the pinned commits, install, seed, snapshot (about a minute)
npm run capture                       # every scenario (about 10 minutes)
npm run capture -- --grep "request-leave"   # only the tests whose names match
npm run apps:start                    # Practice HR on :8322, Shift Central on :8323, at the frozen time
npm run login -- employee sc          # a session cookie for a persona (hr or sc), to walk the apps by hand
npm run apps:stop
```

`capture:setup` is safe to run again: it rebuilds both databases from scratch. `npm run capture` refuses to start if an app checkout is not at the pinned commit, naming both commits; run `capture:setup` to fix that.

A re-run should change no capture unless an app screen changed. Two known exceptions are noise: clips and their posters never come out byte-identical (the video encoder is not deterministic), and in Shift Central the text in a date field (the payroll and report filters) can sit a pixel or two higher or lower from run to run. After a run, open every changed image (`git status`), and restore any with no real change, for example `git checkout -- 'src/assets/captures/*.mp4' 'src/assets/captures/*.poster.webp'`.

### After an app release (repin)

1. `npm run capture:setup -- --repin`. This moves each pin in `capture/apps.json` to the app's latest `main` and rebuilds.
2. `npm run capture`.
3. `git status` and `git diff --stat src/assets/captures`. Open each changed image. Where a screen changed, check the page's steps, labels and alt text still match it, and update the page.
4. Commit `capture/apps.json`, the changed captures and any page changes together. The `<Sources />` lists show the new commits.

## Review and approval

There are two sites, built from the same `main` branch:

- **Live site**: <https://help.ashgrovemedicalgroup.app>. Approved pages only. This is what staff use.
- **Review site**: <https://practice-help-review.vercel.app/>. Every page, approved and draft. Drafts carry a banner: "Draft: not yet approved. Do not rely on this page." Reviewers read here; they do not need git.

To review a page, open it on the review site, check it against the app and tell the author what to change.

Either the practice manager or the site owner approves a page. To approve it, in the page's frontmatter:

1. Delete the line `draft: true`.
2. Add `reviewed: <date>, <name>`, for example `reviewed: 2027-03-10, A. Manager`.
3. Commit to `main` and push. The live site rebuilds and the page appears there, in the sidebar and on the role pages.

Before approving a page, approve any page it links to, or the live build fails on the broken link (CI and Vercel both stop, and the live site keeps its last good version).

Rules that are with the practice's HR or legal adviser (Q-01, Q-02, Q-03 and Q-13 in `shift-central/docs/requirements/12-decisions-and-open-questions.md`) are described as the apps work today, with an `<UnderReview>` note citing the question. Approving the page does not remove the note. When the question is settled, update the page and remove the note.

## Deploy

Two Vercel projects on the `devachnid` team deploy automatically on every push to `main`. Both use `vercel.json` (Astro, `npm run build`, output `dist`).

| Vercel project | Address | Environment variable | For |
| --- | --- | --- | --- |
| `practice-help` | <https://help.ashgrovemedicalgroup.app> | none | Production: approved pages only. |
| `practice-help-review` | <https://practice-help-review.vercel.app/> | `SHOW_DRAFTS=1` | Approvers: every page, drafts with a banner. |

Rules for both projects:

- Leave the build command and output directory as `vercel.json` sets them. Do not set `FIXTURES` or `OUT_DIR`. Both projects build into `dist/` (`chooseOutDir()` in `integrations/out-dir.mjs`), drafts or not.
- Never set `SHOW_DRAFTS` on `practice-help`. Without it, draft pages are not built, so they cannot be published by mistake.
- Keep `SHOW_DRAFTS=1` on `practice-help-review` for Production and Preview.

Headers (in `vercel.json`, both projects): `X-Robots-Tag: noindex, nofollow`, `nosniff`, a strict referrer policy, no camera, microphone or location, HSTS and `frame-ancestors 'none'`. The page-level Content Security Policy is built by Astro (`security.csp`) and allows scripts only from this site or by exact hash.

DNS: `help.ashgrovemedicalgroup.app` is a CNAME at Cloudflare to the value Vercel gives for the `practice-help` project, with the proxy off (**DNS only**). The review site needs no DNS record.

## CI

GitHub Actions runs `.github/workflows/site.yml` on every push to `main`. On Ubuntu with the Node version from `.nvmrc`, it runs:

1. `npm ci`
2. `npm run lint:content`
3. `npm run test:unit`
4. `npm run build`
5. `npx playwright install --with-deps chromium`
6. `npm run test:site`

CI does not run the captures (they need the app repos and Python) and does not deploy: Vercel builds both sites itself on the same push. A failing CI run does not stop Vercel, but a broken link does, because it fails the build Vercel runs too.
