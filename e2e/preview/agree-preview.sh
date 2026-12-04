#!/usr/bin/env bash
# AGREE-PREVIEW: one-command owner preview of the agreement flow (RB-21). Run it yourself in your own
# Terminal, from the built copy of the branch:
#   e2e/preview/agree-preview.sh --proofs testnet [--chiado] [--names Tali,Marko]
# It makes a brand-new preview folder under the system temp folder, points HOME and TMPDIR at it,
# clears the AI-app config variables, and starts the runner. Your real ~/.agentlink, Keychain and
# AI-app settings are never read or written. Ctrl+C stops everything.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
e2e="$(dirname "$here")"
stamp="$(date +%Y%m%d-%H%M%S)"
base="$(cd "${TMPDIR:-/tmp}" && pwd -P)"
# The browser Playwright installed (`playwright install chromium`) lives under the REAL home's cache;
# the preview home below has none. Point Playwright at it before HOME changes (only this one folder,
# read only; a path you set yourself wins).
if [ -z "${PLAYWRIGHT_BROWSERS_PATH:-}" ]; then
  if [ "$(uname -s)" = "Darwin" ]; then
    PLAYWRIGHT_BROWSERS_PATH="$HOME/Library/Caches/ms-playwright"
  else
    PLAYWRIGHT_BROWSERS_PATH="${XDG_CACHE_HOME:-$HOME/.cache}/ms-playwright"
  fi
fi
export PLAYWRIGHT_BROWSERS_PATH
folder="$(mktemp -d "$base/agentlink-preview-$stamp-XXXXXX")"
mkdir -p "$folder/home" "$folder/tmp"
unset XDG_CONFIG_HOME XDG_CACHE_HOME CLAUDE_CONFIG_DIR CODEX_HOME AGENTLINK_HOME
export HOME="$folder/home" TMPDIR="$folder/tmp"
export AGENTLINK_PREVIEW_ARGS="$*"
cd "$e2e"
echo "Preview folder: $folder (delete it when you are done)"
exec "$e2e/node_modules/.bin/vitest" run --config preview/vitest.config.ts
