# Practice Help: design

Date: 17 December 2026. Status: draft for approval.

Decisions confirmed by the user on 17 December: Starlight in this repo (option A); an
open site; one release, not phased; pages are approved before staff can see them, by the
practice manager or the user; rules still under review are described as built, with an
"under review" note; production runs the latest `main` of both apps.

## Why

Ashgrove Medical Group staff use two linked apps every day: **Practice HR**
(`devachnid/practice-hr`, hr.ashgrovemedicalgroup.app) and **AMG Shift Central**
(`devachnid/shift-central`, shiftcentral.ashgrovemedicalgroup.app). Shift Central
signs people in through Practice HR, reads its people and contracts from there, and
holds leave, the rota and sickness. Practice HR's own leave pages hand over to it.

The documentation that exists today fails its readers:

- It is long and wordy, and reads as if a machine wrote it.
- It lives on GitHub, which staff have never used.
- It has no pictures.
- It is split by app, while staff experience one system.
- Shift Central has only a field-by-field admin reference. There is nothing for
  ordinary staff.

This project replaces it with one open help site for both apps: short,
task-led pages with screenshots and clips, organised by who is reading, plus plain
explanations of how the rules work.

**Success looks like this.** A receptionist can request leave from the guide on
their phone without asking anyone. A line manager can see *why* a balance or a
sick pay figure is what it is and explain it to their team member. The practice
manager can point a new HR administrator at one address.

## Readers

| Reader | What they are in the apps | What they mostly need |
|---|---|---|
| Employee | Shift Central *staff member*; Practice HR employee | Tasks: my shifts, request leave, claim an open shift, my record, sign a policy, my training, put the app on my phone |
| Line manager | Practice HR *line manager*. In Shift Central only a *team manager* (a grant per team, e.g. lead nurse) or an *all-teams manager* decides leave and edits the rota | Tasks, plus why the numbers are what they are: deciding leave, recording sickness, triggers, the team's checks and training |
| HR manager | Practice HR *HR admin* (Admin status) | Setting people up, contracts and leave terms, starters and leavers, checks, registrations, training, policies, payroll changes. Needs the full model |
| Practice manager | HR admin **and** Shift Central all-teams manager (*Admin of shift-central*) | Everything above, plus how the two apps fit together, the rota, allowances, the payroll report, permissions |

**Partners are not a separate reader group** (the user's decision, 17 December 2026). For these apps
a GP partner is an employee like anyone else. Some partners lead HR or the practice's management and
are made all-teams managers; the line manager and practice manager pages explain that anyone can be
made one.

That a Practice HR line manager is not automatically a Shift Central approver is
a known point of confusion. The "How it fits together" page must state it plainly.

## Goals

1. One site covering both apps, at **help.ashgrovemedicalgroup.app**, open to
   anyone, readable on a phone.
2. **Start by role.** The home page asks "I am a…" and each role page is a short,
   curated list of links into shared pages. Content is written once.
3. **How-to guides**: one task per page, numbered steps, a screenshot where the
   screen changes, a short silent clip where the motion matters (dragging on the
   grid, a right-click menu, a multi-step dialog).
4. **How it fits together**: what each app owns, what flows between them and how
   often, who can do what, and why some fields cannot be edited where you are
   looking. One diagram carries most of it.
5. **How the rules work**: plain explanations, each built around a worked example
   with real numbers and a picture (a timeline or a table). First release:
   - leave counted in hours, and what a day costs
   - pro-rating for starters and leavers
   - a change of hours part-way through the year
   - a service step (tier) reached part-way through the year
   - bank holidays, including for part-timers and people who don't work Mondays
   - carry-over and TOIL
   - sickness instances and triggers over a rolling six months, joined-on spells
     and long sickness
   - sick pay: full pay, half pay, SSP only; the rolling 12 months; a scheme step
     reached during a sickness; days dropping back out
   - sickness during annual leave
   - how the balance on the leave statement is built
6. **Pictures that stay current.** A script runs both apps on the shared fictional
   demo cast and captures every screenshot and clip. A screen change is fixed by
   re-running the script, not by re-shooting by hand.
7. **Accessibility**: WCAG 2.1 AA, alt text on every image, captions on clips (they
   are silent, so a text line beneath them describes the action), keyboard
   navigable, and readable at 200% zoom.

## Non-goals (first release)

- Server administration, deployment, environment variables, the read APIs. These
  stay in each repo's README and `docs/admin/`, which remain the technical
  reference.
- The GP Rota app and the care navigation simulator, beyond a mention where GP
  sessions appear on the Shift Central grid.
- Narrated video, translations, a feedback widget, or an interactive leave
  calculator.
- In-app "Help" links, and a link on the practice-apps front door. These are
  follow-ups in other repos, listed at the end.
- Leave held in Practice HR. The practice holds leave in Shift Central, so the
  site documents that set-up only.

## Anti-goals (a failure even if it works)

- **Verbose, padded prose.** A how-to that runs past one phone screen of text
  before its first step has failed.
- Any real person's name, email or data in a picture. Captures use the fictional
  demo cast only.
- Explanations that disagree with what the apps do. Each rules page cites the
  requirement example IDs it reflects (e.g. LV-08a, SICK-01) and the app commits
  it was checked against.
- Admin jargon on staff pages (model names, `/admin/`, field codes).
- A site only a developer can update without understanding it. The README must
  make adding a page and re-running the captures routine.

## Constraints

- **Open site, no sign-in.** The user confirmed there is nothing to hide.
  Pages carry `noindex` to match the front door (*builder's call, recorded here*).
- **Brand.** The front door's look: Atkinson Hyperlegible Next (self-hosted, OFL),
  navy `#013856` and the logo's teal, green and blue, with the AA-safe variants
  from `practice-apps/public/styles.css`. Shift Central's logo files are in
  `shift-central/docs/brand/`.
- **UK English**, and the exact on-screen wording of every button and menu, in
  bold.
- **Hosting.** Vercel, like the front door. DNS for `help` at Cloudflare, DNS only
  (grey cloud). Response headers set in `vercel.json`.
- **Push straight to `main`** of `devachnid/practice-help`. No pull requests for
  this repo while it is new (user's instruction).
- **One release.** Build the capture pipeline first, then all the content, and
  publish it as a whole. There is no separate early slice for Shift Central's
  1 January 2027 launch (user's decision).

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | **Astro Starlight** static site in a new repo, deployed on Vercel. Media generated by a Playwright script against demo data | Built-in search, step blocks, callouts, tabs, mobile and accessible by default. Pictures can be regenerated. No subscription. Editing means changing text files in a repo |
| B | Hosted help centre (GitBook or similar) with Scribe/Tango step capture | Non-technical editing. But per-seat cost, captures from live data needing blurring, and pictures that go stale one by one |
| C | Help pages inside each app | One click from each screen. But two apps to keep in step, help behind sign-in, and an app deploy for every doc change |

The user chose A, in a new repo rather than inside `practice-apps`, which
deliberately has no build step.

## Design

### Site structure

```
/                        Start here: "I am a…" cards (4 roles) + search
/roles/<role>/           Per role: what you'll use, top tasks, deeper reading
/getting-started/        Signing in (practice account, passkeys, forgotten password),
                         finding your way round each app, putting Shift Central on a phone
/how-to/<area>/<task>/   One task per page, grouped by area:
                         leave · rota and shifts · sickness · my record and policies ·
                         training and checks · managing people · starters and leavers ·
                         payroll and reports · access and permissions
/how-it-works/           How it fits together (the two apps, the diagram, the sync,
                         roles and permissions, "why can't I edit this here?")
/rules/<topic>/          How the rules work (goal 5's list)
/glossary/               Allowance, instance, trigger, pot, TOIL, session, service step…
/who-to-ask/             Who fixes what (HR vs Shift Central vs practice manager)
```

Each how-to page shows **"For: Employee · Line manager"** chips at the top, and each
role page filters to its own.

### First-release how-to list

Most frequent first, then the complex ones. The builder may merge or split pages
where a task proves smaller or bigger than expected.

- **Everyone**: sign in; add a passkey; see my shifts this week (phone and
  desktop); request leave (whole day, half day, by the hour); cancel or change a
  request; read my leave statement; claim an open shift; read messages and
  notices; turn on phone notifications; see my HR record; read and sign a policy;
  upload evidence or a training certificate.
- **Line or team manager**: approve or decline leave; book leave for someone;
  record sickness (and the join-on warning); convert holiday to sickness; see
  who's in today and the year planner; check someone's balance; act on a trigger
  email; type, drag and copy shifts on the grid; use a template; mark overtime;
  notify staff of changes; post an open shift and decide claims; message the
  team; see the team's checks and training; verify an upload; record a training
  session; tick off To do jobs.
- **HR manager**: add a new employee (record, employment, position, contract
  with leave terms, working pattern) and see what happens next in Shift Central;
  set up a starter before day one; change hours, pattern or line manager; enter
  a sick pay scheme; record a leaver and work the leaver checklist; record a
  check; ask for evidence; record a professional registration and handle a
  failed lookup; set who needs which course; issue a policy version; correct a
  mistake.
- **Practice manager**: check and confirm worked-out allowances; add an hours
  change by hand; add bank holidays (and book one for everyone); set blackouts;
  make an adjustment; grant team-manager permissions; the Health card and Sync
  now; run and send the monthly payroll report and correct a sent month; the
  sickness and leave summaries; the year-end and leaver flags.
- **Partners**: no separate list. They use the employee tasks, and the manager tasks if they are made team or all-teams managers (see Readers).

### Page anatomy

**How-to** (target: under 300 words of prose):

1. Title as an action ("Request leave").
2. Role chips; one sentence on when you'd do this.
3. *Before you start* (only if there is something): what has to be true first.
4. Numbered steps (Starlight `<Steps>`), one action each, with a screenshot after any
   step that changes the screen. Annotated with a highlight box on the control.
5. *What happens next*: who is emailed, where it shows, what changes in the other app.
6. *If something goes wrong*: the exact on-screen messages and what to do.
7. Links: the rule that explains the numbers; related tasks.

**Rules page:**

1. *In short*: two or three sentences.
2. *A worked example*: one named fictional person, real numbers, shown as a
   timeline or a table image. A short animation is used where a figure changes
   over time (e.g. full pay running out and coming back).
3. *Variations*: the edge cases as short Q&A ("What if their hours change in
   June?").
4. *Where you'll see this*: screenshots of the statement, summary or report line.
5. Source footnote: requirement example IDs and app commits checked against.

**How it fits together**: one diagram (HR owns the person, contract and terms →
the 15-minute sync → Shift Central owns rota, leave, sickness and payroll report;
sign-in flows through HR), then short sections answering the questions people
actually ask.

### Writing style

A `STYLE.md` in the repo, short:

- Second person and active voice. Sentences of 20 words or fewer as a rule.
- No preamble and no "it is important to note".
- Exact UI labels in bold. UK spelling. Numbers as digits. Times as "9:00".
- One idea per paragraph, and paragraphs of three lines at most.
- Every how-to is tested by following it against the demo apps.

### Media pipeline

`capture/` in this repo, driven by one command (`npm run capture`):

1. **Apps.** Check out `practice-hr` and `shift-central` at pinned commits
   (recorded in `capture/apps.json`), each in its own virtualenv and SQLite
   database under a git-ignored work folder.
2. **Data.** Practice HR: `migrate`, then
   `seed_demo --email-base <placeholder>@example.org --yes-this-is-staging`.
   Shift Central: `migrate`, `hr_sync` from the local Practice HR, then its
   `seed_demo`. Snapshot both databases so each scenario starts clean.
3. **A fixed "today".** Pin the date the seeds and the apps see, so re-runs give
   the same pictures when nothing has changed. *How is the builder's call*
   (e.g. libfaketime, or a settings hook only in the capture environment). If it
   proves impractical, accept date drift and say so in the README.
4. **Signing in as a persona.** Each scenario names a cast member per role. The
   script signs in directly with a session it creates, so captures do not depend
   on the OIDC hand-off, which needs https between the apps. The sign-in screens
   themselves are captured once, separately. *Mechanism is the builder's call.*
   It must use only a capture-only path and change nothing in either app's
   production code. If an app change is unavoidable, stop and raise it.
5. **Scenarios.** One Playwright file per page or group, producing named assets.
   - Screenshots are PNG captured at deviceScaleFactor 2 and converted to WebP,
     with desktop at 1280 wide and phone views on an iPhone-sized device.
   - Highlight boxes are drawn by an injected overlay, never by editing images.
   - Clips are recorded with Playwright video, trimmed and converted with ffmpeg
     to MP4 (H.264) plus a poster frame. They are silent, loop, autoplay muted, have
     controls, and are at most about 40 seconds. Each step is outlined with a caption
     and held long enough to follow (the owner found 15-second clips too fast).
6. **Output** goes to `src/assets/captures/<area>/<name>.(webp|mp4)`, committed.
   The site build never runs the apps.
7. **Rules diagrams** (timelines, flows) are hand-made SVG or Mermaid in the
   repo, not captures, so they can show any scenario. Animated ones use CSS
   only, respecting `prefers-reduced-motion`.

Capturing runs locally (here, or on a developer machine), not on Vercel. A
GitHub Action that runs it on demand is a later option.

### Site build and hosting

- Astro + Starlight on **Node 26** (the current LTS line, supported to April 2029), pinned with
  `"engines": { "node": "26.x" }` in `package.json` and an `.nvmrc`, so Vercel, CI and local
  builds use the same major version. Local tools install Node 26 rather than use whatever is
  on the machine. Pagefind search (built in). Custom theme CSS for the
  brand. The logo is in the header.
- Vercel project `practice-help` connected to the repo, deploying from `main`.
  `vercel.json` headers: a CSP (self only; Starlight needs its own script, so
  `script-src 'self'`), `X-Robots-Tag: noindex, nofollow`, and the standard
  security headers matching the front door.
- **Domain**: `help.ashgrovemedicalgroup.app` (Cloudflare DNS → Vercel, DNS only).
  The user adds the DNS record and connects the Vercel project. The builder
  gives exact steps, and does it through the Vercel tools only if the user asks.

### Approval before publishing

Every page starts as a draft and is not on the public site until it is approved,
by the **practice manager or the user**.

- A page carries `draft: true` in its frontmatter until it is approved. Starlight
  leaves draft pages out of the production build.
- Reviewers read drafts on a preview build that includes them. That is a Vercel
  preview deployment, or an equivalent the builder chooses. It is not indexed and
  is not linked from the live site. The reviewer must not need git, so the
  builder gives the user one link per review batch.
- Approving means removing `draft: true` and adding `reviewed: <date>, <who>` to
  the frontmatter. The user or Claude does this on the reviewer's say-so.
- Content goes for review in batches by area. Rules pages are always reviewed,
  even if a how-to batch is waved through.
- The home page, role pages and navigation only link to published pages, so a
  draft never leaves a dead link.

### Rules still under review

Four rules are open questions with the practice's HR or legal adviser
(`shift-central/docs/requirements/12-decisions-and-open-questions.md`):

- Q-01: rounding down to 0.5 h
- Q-02: carry-over after sickness or family leave
- Q-03: sickness during annual leave, and leave during long absence
- Q-13: a GP's bank holiday figure that is not a whole number of sessions

The rules pages describe what the apps do today. Where a page touches one of
these, it shows a short, neutral "This rule is under review" note (a Starlight
aside) naming what is being checked, without legal commentary. When an answer
lands, the note is removed or the page is updated.

### Keeping it right

- Each rules page cites requirement IDs and the pinned app commits.
- `capture/apps.json` pins the commits: the latest `main` of each app when captured, which is what production runs. Bumping them and re-running the capture
  shows every changed picture in the diff.
- A link checker and Starlight's build run in CI (GitHub Actions) on every push.

## What's left to the builder

Page wording; exact grouping and slugs; which steps get a screenshot and which a
clip; the persona for each role; the capture sign-in and fixed-date mechanisms
(within the limits above); diagram design; CI details.

## Follow-ups (outside this repo; each needs the user's go-ahead)

- A **Help** card or link on the practice-apps front door.
- A **Help** link in each app's menu, pointing at the right section.
- A line at the top of `practice-hr/docs/guides/*.md` and
  `shift-central/docs/admin/README.md` pointing staff to the new site.
