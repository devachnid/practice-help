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

## Writing

- [STYLE.md](STYLE.md): how pages are written.
- [Design spec](docs/superpowers/specs/2026-12-17-help-site-design.md): what the site is for and how it is organised.
