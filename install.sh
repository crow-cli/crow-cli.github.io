#!/usr/bin/env bash
# crow-cli installer. Installs uv if missing, then crow-cli. That's it.
set -euo pipefail

if ! command -v uv &>/dev/null; then
  curl -LsSf https://astral.sh/uv/install.sh | sh
  export PATH="$HOME/.local/bin:$PATH"
fi

uv tool install crow-cli
export PATH="$HOME/.local/bin:$PATH"

printf '\nNext:\n'
printf '  crow-cli init             # provider, model, API keys, services\n'
printf '  crow-cli install crow     # optional: the crow IDE and crow-agent TUI\n\n'
