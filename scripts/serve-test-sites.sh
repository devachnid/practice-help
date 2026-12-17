#!/usr/bin/env bash
# Builds the site twice (with the _fixtures test pages) and serves both:
#   dist/        on :4321  default build
#   dist-drafts/ on :4322  SHOW_DRAFTS=1 OUT_DIR=dist-drafts build (OUT_DIR is only set here)
# Each build gets its own Astro cache (see chooseCacheDir in integrations/out-dir.mjs);
# they run one after the other only to keep CPU and disk load down.
set -euo pipefail
export FIXTURES=1
npm run build
SHOW_DRAFTS=1 OUT_DIR=dist-drafts npm run build
trap 'kill 0' EXIT
npx astro preview --port 4321 --ignore-lock &
SHOW_DRAFTS=1 OUT_DIR=dist-drafts npx astro preview --port 4322 --ignore-lock &
wait
