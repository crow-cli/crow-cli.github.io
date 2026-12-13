"""Fetch/search your atproto posts. Usage: python atproto.py search <term>

Identity comes from .env next to this skill (see .env.example).
"""
import asyncio, json, sys
from pathlib import Path
import httpx

def load_env():
    p = Path(__file__).resolve().parent.parent / ".env"
    if not p.exists():
        sys.exit(f"missing {p} — copy .env.example to .env and fill in ATPROTO_DID / ATPROTO_PDS")
    env = dict(l.split("=", 1) for l in p.read_text().splitlines()
               if "=" in l and not l.strip().startswith("#"))
    return env["ATPROTO_DID"], env["ATPROTO_PDS"]

DID, PDS = load_env()

async def list_records(collection="app.bsky.feed.post"):
    records, cursor = [], None
    async with httpx.AsyncClient(timeout=30) as client:
        while True:
            params = {"repo": DID, "collection": collection, "limit": 100}
            if cursor: params["cursor"] = cursor
            j = (await client.get(f"{PDS}/xrpc/com.atproto.repo.listRecords", params=params)).json()
            records += j["records"]
            cursor = j.get("cursor")
            if not cursor: break
    return records

async def main():
    cmd, term = sys.argv[1], sys.argv[2].lower()
    posts = await list_records()
    hits = [p for p in posts if term in json.dumps(p["value"]).lower()]
    print(f"{len(posts)} posts, {len(hits)} hits for {term!r}")
    for p in hits:
        v = p["value"]
        print("==", p["uri"], v.get("createdAt"))
        print(v.get("text", ""))
        ext = v.get("embed", {}).get("external") or v.get("embed", {}).get("media", {}).get("external")
        if ext: print("LINK:", ext.get("uri"), "|", ext.get("title", ""))
        print()

if __name__ == "__main__":
    asyncio.run(main())
