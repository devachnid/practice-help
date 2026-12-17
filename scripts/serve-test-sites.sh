#!/usr/bin/env bash
# Builds the site twice (with the _fixtures test pages) and serves both:
#   dist/        on :4321  default build
#   dist-drafts/ on :4322  SHOW_DRAFTS=1 OUT_DIR=dist-drafts build (OUT_DIR is only set here)
# The builds run one after the other because they share Astro's cache.
set -euo pipefail
export FIXTURES=1
npm run build
SHOW_DRAFTS=1 OUT_DIR=dist-drafts npm run build
trap 'kill 0' EXIT
npx astro preview --port 4321 --ignore-lock &
SHOW_DRAFTS=1 OUT_DIR=dist-drafts npx astro preview --port 4322 --ignore-lock &
wait
