"""Write the pipeline's page list from Sources.xlsx as JSON, for load-sources.mts.

Usage: python -I scripts/pipeline/export_sources.py <Sources.xlsx> supabase/seed/private/sources.json

Only finished rows are used: "Row done?" is a formula with no saved result, so it is worked out here as the sheet does. Social networks are left out: they show a login page to a reader that isn't signed
in. The list is private, so write it only to the gitignored supabase/seed/private/ folder.
"""

import json
import sys
from urllib.parse import urlparse

import openpyxl

sys.stdout.reconfigure(encoding="utf-8")
KIND = {"Competition / olympiad": "competition", "Board result page": "board"}  # everything else may hold a scholarship
DONE = ("Name", "Type", "Official page URL", "What this page shows", "Official site?")
SOCIAL = ("facebook.com", "instagram.com", "linkedin.com", "x.com", "twitter.com")

ws = openpyxl.load_workbook(sys.argv[1])["Sources"]
rows = ws.iter_rows(values_only=True)
header = [str(h).strip() for h in next(rows)]
out, left_out = [], []
for values in rows:
    r = dict(zip(header, values))
    url = str(r.get("Official page URL") or "").strip()
    if not r.get("Name"):
        continue
    host = (urlparse(url).hostname or "").removeprefix("www.")
    if not url.startswith("http") or any(r.get(c) in (None, "") for c in DONE):
        left_out.append(f"{r['Name']}: not done")
    elif host.endswith(SOCIAL):
        left_out.append(f"{r['Name']}: {host} needs a login")
    else:
        out.append({"url": url, "name": str(r["Name"]).strip(), "kind": KIND.get(str(r["Type"]).strip(), "scholarship"),
                    "country": str(r["Country"]).strip() if r.get("Country") else None, "official": str(r.get("Official site?")).strip().lower() != "no"})

with open(sys.argv[2], "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, indent=1)
print(len(out), "pages;", len(left_out), "left out:", *left_out, sep="\n  ")
