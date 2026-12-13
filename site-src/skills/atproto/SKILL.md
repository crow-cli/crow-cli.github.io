---
name: atproto
description: Read (and optionally write) the user's AT Protocol / Bluesky account.
  Use when the user says "atproto", "bluesky", "bsky", "my posts", "my PDS",
  "search my posts/atproto", "check my feed", or wants prior ideas/links recovered
  from social posts. Identity (DID + PDS URL) lives in a local .env — see
  .env.example. Posts are an external memory of project ideas — search them
  before claiming an idea is new.
---

# AT Protocol — the user's account

## Identity — from .env, never hardcoded

This skill ships with `.env.example`. Copy it to `.env` in the skill root and
fill in the two variables (the local `.env` is gitignored and must never be
committed or published):

    ATPROTO_DID=did:plc:...          # com.atproto.identity.resolveHandle?handle=<handle>
    ATPROTO_PDS=https://pds....      # the user's personal data server

Load them in the kernel:

```python
from pathlib import Path
env = dict(l.split("=", 1) for l in
           Path("~/.agents/skills/atproto/.env").expanduser().read_text().splitlines()
           if "=" in l and not l.strip().startswith("#"))
DID, PDS = env["ATPROTO_DID"], env["ATPROTO_PDS"]
```

If `.env` is missing, ask the user for their handle/PDS — don't guess.

## Reading — no auth needed

All `com.atproto.*` read endpoints on the PDS are public. Use `httpx` directly
in the kernel (it is available). Do NOT use `web.fetch` for XRPC JSON — it
truncates bodies at ~5000 chars and you get JSONDecodeError.

```python
import httpx, json
client = httpx.AsyncClient(timeout=30)

# paginate ALL posts (100/page, follow cursor)
posts, cursor = [], None
while True:
    params = {"repo": DID, "collection": "app.bsky.feed.post", "limit": 100}
    if cursor: params["cursor"] = cursor
    j = (await client.get(f"{PDS}/xrpc/com.atproto.repo.listRecords", params=params)).json()
    posts += j["records"]
    cursor = j.get("cursor")
    if not cursor: break
```

Or run the bundled helper (use-uv project has httpx; it loads .env itself):

    uv --project ~/.agents/skills/use-uv run python \
      ~/.agents/skills/atproto/scripts/atproto.py search splat

## Search hints

- Search the WHOLE record JSON, not just `value.text` — link posts often have
  short text ("Nice", "Why I bought a drone") and the substance lives in
  `value.embed.external.uri/title/description` or quoted records.
  `hits = [p for p in posts if "splat" in json.dumps(p["value"]).lower()]`
- Facets hold mention DIDs and link URLs; `embed.record` quotes need a second
  `com.atproto.repo.getRecord` call (uri -> repo/collection/rkey).
- Other collections on the PDS: `app.bsky.feed.repost`, `app.bsky.feed.like`,
  `app.bsky.graph.follow`, `app.bsky.actor.profile`. Same listRecords pattern.
- Single record: `GET /xrpc/com.atproto.repo.getRecord?repo=<did>&collection=<nsid>&rkey=<rkey>`
- Resolve handles: `GET /xrpc/com.atproto.identity.resolveHandle?handle=<handle>`
- Hydrated views (profiles, feed with counts) need an appview, not the PDS:
  `https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=<did>` (public).
- Post timestamps: `value.createdAt`; rkeys are TIDs (sortable, time-ordered).

## Writing — needs auth, ask first

Never post without explicit instruction. Auth: `com.atproto.server.createSession`
with identifier + app password (user must supply; never store it in the skill).
Then `com.atproto.repo.createRecord` with bearer token. 300-char grapheme limit
on posts; links/images go through facets/embeds.

## Why this exists

The user's posts are a lab notebook: repo links, paper links, and half-formed
plans often appear there months before they land in a repo journal. When
recovering the origin of an idea, search the posts.
