# Installation

The agent installs from PyPI through [uv](https://docs.astral.sh/uv/). The clients
(the IDE, the TUI) build from source in their own repo, and `crow-cli install crow`
drives that build for you.

## Requirements

The agent:

- [uv](https://docs.astral.sh/uv/) and Python 3.13+
- Docker, for the SearXNG service that backs web search
- An API key for an OpenAI-compatible provider (OpenRouter, OpenAI, your own
  endpoint, …)

The clients, if you want to build them:

- Rust (`rustup` + `cargo`) for the `crow-agent` TUI
- node 24.x (see `packages/crow-gui/vscodium/.nvmrc`), `npm`, `bun`, `jq`, `curl`,
  `unzip`, the libx11/libxkbfile/libsecret headers, and `fakeroot` + `dpkg-dev` for
  the `.deb` — all of it for the IDE, which is a from-source VS Code

| Platform | Notes |
|----------|-------|
| Linux    | glibc 2.35+ (Ubuntu 22.04+, Debian 12+). The IDE build and installer are Linux-only today. |
| macOS    | 13+ (Ventura), Intel and Apple Silicon — the agent and TUI run; the IDE build is Linux-only. |
| Windows  | 10+ (64-bit); WSL2 recommended. |

## Install the agent

```bash
uv tool install crow-cli --python 3.13
```

…or from a clone, which you want anyway if you mean to build the clients:

```bash
git clone https://github.com/crow-cli/crow-cli.git ~/.agents/crow/src/crow-cli
uv tool install ~/.agents/crow/src/crow-cli --python 3.13
```

## Initialize

```bash
crow-cli init
```

`init` is a wizard: it walks you through provider and model selection and writes:

| Path | What it is |
|------|------------|
| `~/.agents/crow/config.yaml` | providers, models, `mcpServers`, `agent_servers`, `db_uri` |
| `~/.agents/crow/.env` | secrets, referenced from the config as `${VAR}` (chmod 600) |
| `~/.agents/crow/compose.yaml` + `searxng/settings.yml` | the services init offers: SearXNG, PostgreSQL, RustFS |
| `~/.agents/crow/prompts/` | `system_prompt.jinja2` — edit it, it is yours |
| `~/.agents/crow/src/` | checkouts init clones and `uv sync`s: `crow-cli`, `crow` (the clients), and `crow-cli.github.io` (this site). `--no-source` skips them |
| `~/.agents/skills/crow-cli` | the crow-cli skill, installed globally on purpose: it is the BIOS, so an agent can repair a broken spawn |

Then fill in at least one provider and model — see [Configuration](configuration.md).

## Start the backing services

`init` writes the compose file but does not start it:

```bash
cd ~/.agents/crow && docker compose up -d   # starts SearXNG
```

SearXNG backs `web_search`. PostgreSQL and RustFS are optional — see
[Services](services.md).

## Build the IDE

```bash
crow-cli install crow
```

This builds the IDE `.deb` from the clients checkout (`~/.agents/crow/src/crow`,
cloned first if missing), installs it with `dpkg`, and builds the `crow-agent` TUI.
The first build takes a while; it checks for the build deps before starting, not
after. A deb that is already built is installed without rebuilding (`--rebuild`
forces the pipeline). See [Clients](clients.md) for what you get and how to run it.

## Run it

The IDE and browser are *diallers* — they do not start the agent. Leave one instance
running in a terminal:

```bash
crow-cli acp2 --http        # ws://127.0.0.1:2771/acp
```

Then open whichever front door you want:

```bash
crow                        # the desktop IDE
crow serve-web              # the same IDE in a browser (prints a tokenised URL)
crow agent                  # the crow-agent TUI — spawns its own agent
```

## Point any ACP client at it

The agent server entry is just a command. For a source checkout:

```jsonc
"agent_servers": {
  "crow-cli": {
    "type": "custom",
    "command": "uv",
    "args": ["--project", "~/.agents/crow/src/crow-cli", "run", "crow-cli", "acp"]
  }
}
```

`crow-cli init` writes an entry like this for you. A bare `crow-cli run` drives the
top entry; `crow-cli agents` prints what will run. Any ACP client works the same
way — declare the agent and the tool supply it gets at `session/new`. See
[Clients](clients.md).

## The install script

```bash
curl -fsSL crow-ai.dev/install.sh | bash
```

installs uv, the packaged `crow-cli`, and the crow IDE in one go. It works; the
steps above are the same thing done by hand, which you want if you mean to build
the clients or keep the monorepo around (it is the docs, the skills, and the memory
tooling).
