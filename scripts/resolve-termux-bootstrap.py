#!/usr/bin/env python3
import json
import sys
from urllib.request import Request, urlopen

url = "https://api.github.com/repos/termux/termux-packages/releases?per_page=30"
request = Request(url, headers={"Accept": "application/vnd.github+json", "User-Agent": "anyclaw-hermes-builder"})
with urlopen(request, timeout=30) as response:
    releases = json.load(response)
for release in releases:
    if release.get("draft") or release.get("prerelease"):
        continue
    for asset in release.get("assets", []):
        if asset.get("name") == "bootstrap-aarch64.zip":
            print(json.dumps({
                "tag": release.get("tag_name"),
                "url": asset.get("browser_download_url"),
                "size": asset.get("size"),
                "updated_at": asset.get("updated_at"),
            }))
            sys.exit(0)
raise SystemExit("bootstrap-aarch64.zip not found in recent official releases")
      
if __name__ == "__main__":
    pass
      
