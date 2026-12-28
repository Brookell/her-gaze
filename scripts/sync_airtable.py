#!/usr/bin/env python3
"""Export the Airtable "Films" table to movies.js, which the website reads.

The token is read from the AIRTABLE_TOKEN environment variable so that it never
ends up in the repository. A read-only token (data.records:read) is enough.

    AIRTABLE_TOKEN=... python3 scripts/sync_airtable.py
"""
import json
import os
import ssl
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

BASE_ID = "appRgmbdpnRc7ZtdT"
TABLE = "Films"
ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / "movies.js"


def tls_context():
    # Python from python.org ships without root certificates on macOS, so fall
    # back to the ones the system provides.
    context = ssl.create_default_context()
    system_certs = Path("/etc/ssl/cert.pem")
    if not context.cert_store_stats()["x509_ca"] and system_certs.is_file():
        context.load_verify_locations(system_certs)
    return context


def fetch_records(token):
    context = tls_context()
    records, offset = [], None
    while True:
        params = {"sort[0][field]": "Release Year", "sort[0][direction]": "desc"}
        if offset:
            params["offset"] = offset
        url = f"https://api.airtable.com/v0/{BASE_ID}/{TABLE}?{urllib.parse.urlencode(params)}"
        request = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}"})
        with urllib.request.urlopen(request, timeout=30, context=context) as response:
            page = json.load(response)
        records += page["records"]
        offset = page.get("offset")
        if not offset:
            return records


def to_movie(record):
    fields = record["fields"]
    themes = fields.get("Themes") or []
    if isinstance(themes, str):
        themes = [t.strip() for t in themes.split(",") if t.strip()]
    return {
        "id": fields.get("Movie ID") or record["id"],
        "title": fields.get("Movie Title") or "Untitled",
        "title_cn": fields.get("Title CN") or "",
        "img": fields.get("Image URL") or "",
        "year": fields.get("Release Year") or "",
        "dir": fields.get("Director") or "",
        "desc": fields.get("Description") or "",
        "themes": themes,
        "isRecommended": fields.get("isRecommended") in (True, "true"),
    }


def main():
    token = os.environ.get("AIRTABLE_TOKEN")
    if not token:
        sys.exit("Set AIRTABLE_TOKEN first (see the top of this file).")
    try:
        movies = [to_movie(r) for r in fetch_records(token)]
    except urllib.error.HTTPError as error:
        sys.exit(f"Airtable refused the request: HTTP {error.code}. movies.js was not changed.")
    except urllib.error.URLError as error:
        sys.exit(f"Could not reach Airtable: {error.reason}. movies.js was not changed.")
    if not movies:
        sys.exit("Airtable returned no films. movies.js was not changed.")

    for movie in movies:
        img = movie["img"]
        if not img.startswith("http") and not (ROOT / img).is_file():
            print(f"warning: {movie['title']}: poster not found: {img or '(empty)'}")

    data = json.dumps(movies, ensure_ascii=False, indent=4)
    OUTPUT.write_text(f"window.HER_GAZE_MOVIES = {data};\n", encoding="utf-8")
    print(f"Wrote {len(movies)} films to {OUTPUT.name}")


if __name__ == "__main__":
    main()
