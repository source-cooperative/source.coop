"""Check the public data behind the walkthrough, and update its saved snapshot.

  python3 -B scripts/explainer/refresh.py             read-only checks, changes nothing
  python3 -B scripts/explainer/refresh.py --write     update public/-/explainer/snapshot.js

--write updates each part on its own and keeps the previous values of a part that fails:
  usage     28-day totals of all public products. Uses today's figure from the local server's cache
            (.explainer-usage.json) and only reads the whole catalog when there is none.
  cards     the FTW and Tessera usage cards
  metadata  titles, connections, file sizes and cloud addresses of the example products
--only usage,cards limits it to some parts. --cached takes the cached usage whatever its date.

A bundled preview whose original changed is a warning to review it. It never blocks an update.
Exit code: 0 done (warnings included), 1 when a requested part could not be updated.
"""
import argparse
import json
import subprocess
import sys
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

import analytics

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
SNAPSHOT = ROOT / "public/-/explainer/snapshot.js"
CACHE = ROOT / ".explainer-usage.json"
PARIS = ZoneInfo("Europe/Paris")
PARTS = ("usage", "cards", "metadata")
PREFIX = "window.EXPLAINER_DATA = "


def inventory(*args):
    return json.loads(subprocess.check_output(["node", HERE / "inventory.mjs", *args]))


def review_previews(specs, rows, baseline):
    """Compare each original with the version its bundled extract was made from."""
    found = []
    for spec, row in zip(specs, rows, strict=True):
        name = f'{spec["name"]} ({"/".join(spec["file"][:2])})'
        if "error" in row:
            found.append(f'{name}: {row["error"]}')
            continue
        changed = [f"{key} {value} -> {row['data'][key]}"
                   for key, value in baseline.get(spec["sample"], {}).items() if row["data"][key] != value]
        if changed:
            found.append(f'{name}: {", ".join(changed)}')
    return found


def check_usage(data):
    days = [datetime.fromisoformat(data[key]).date() for key in ("start", "end")]
    if days[1] - days[0] != timedelta(days=27) or data["products"] < 1:
        raise ValueError("Not a 28-day figure")
    for total, daily in (("bytes", "dailyBytes"), ("requests", "dailyRequests"), ("downloads", "dailyDownloads")):
        if len(data[daily]) != 28 or min(data[daily]) < 0 or sum(data[daily]) != data[total]:
            raise ValueError(f"Daily {total} do not match the total")
    return {key: value for key, value in data.items() if key != "byProduct"}


def usage(any_date):
    def day(moment):
        return moment.astimezone(PARIS).date()

    try:
        cached = check_usage(json.loads(CACHE.read_text()))
    except (OSError, ValueError, KeyError) as error:
        print(f"No usable cached figure: {error}", file=sys.stderr)
        cached = None
    if cached and (any_date or day(datetime.fromisoformat(cached["checked"])) == day(datetime.now(PARIS))):
        return cached
    if any_date:
        raise ValueError("no cached figure")
    print("Reading every public product page. This takes about ten minutes.")
    return check_usage(analytics.collect(progress=lambda i, n: print(f"  {i} of {n}", flush=True)))


def cards():
    today = datetime.now(analytics.UTC).date()
    return {key: analytics.usage_card(analytics.get(product), today, detailed=True)
            for key, product in (("ftw", "ftw/global-data-2e"), ("tessera", "tessera/tessera"))}


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--write", action="store_true", help="update snapshot.js")
    parser.add_argument("--only", default=",".join(PARTS), help="parts to write, separated by commas")
    parser.add_argument("--cached", action="store_true", help="use the cached usage figure, never read the catalog")
    args = parser.parse_args()
    parts = args.only.split(",")
    if set(parts) - set(PARTS):
        parser.error("--only takes " + ", ".join(PARTS))

    failed, snapshot = [], json.loads(SNAPSHOT.read_text().removeprefix(PREFIX).rstrip().removesuffix(";"))

    # Usage first, so nothing below can hold it back.
    if args.write and "usage" in parts:
        try:
            snapshot["platform"] = usage(args.cached)
        except Exception as error:
            failed.append(f"usage: {error}")
    if args.write and "cards" in parts:
        try:
            snapshot.update(cards())
        except Exception as error:
            failed.append(f"cards: {error}")

    if not args.write or "metadata" in parts:
        try:
            config, result = inventory("--list"), inventory()
            names = [p["product"] for p in config["presets"]]
            bad = [f'{name}: {row["error"]}' for name, row in
                   zip(names + [i["product"] for i in config["inputs"]], result["products"] + result["clouds"], strict=True)
                   if "error" in row]
            if bad:
                failed.append("metadata: " + "; ".join(bad))
            elif args.write:
                snapshot["clouds"] = [row["data"] for row in result["clouds"]]
                snapshot["products"] = {n: row["data"] for n, row in zip(names, result["products"], strict=True)}
            review = review_previews(config["previews"], result["files"],
                                     json.loads((HERE / "previews.lock.json").read_text()))
            print(f'Checked {len(names)} products, {len(result["clouds"])} cloud objects and {len(result["files"])} previews.')
            for item in review:
                print("REVIEW PREVIEW  " + item)
            if review:
                print("Compare these with the extracts in media/samples, then update scripts/explainer/previews.lock.json.")
        except Exception as error:
            failed.append(f"metadata: {error}")

    if args.write:
        temp = SNAPSHOT.with_suffix(".tmp")
        temp.write_text(PREFIX + json.dumps(snapshot, indent=2, ensure_ascii=False) + ";\n")
        temp.replace(SNAPSHOT)
        kept = [f.split(":")[0] for f in failed]
        print("Updated: " + (", ".join(p for p in parts if p not in kept) or "nothing"))
    for item in failed:
        print("FAILED  " + item, file=sys.stderr)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
