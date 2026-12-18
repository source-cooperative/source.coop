"""Check public metadata. With --write, replace the walkthrough snapshot after validation."""
import argparse
import json
from pathlib import Path
import subprocess
from datetime import datetime

import analytics

HERE = Path(__file__).resolve().parent
SNAPSHOT = HERE.parents[1] / "public/-/explainer/snapshot.js"


def inventory(*args):
    return json.loads(subprocess.check_output(["node", HERE / "inventory.mjs", *args]))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="Also collect usage for all public products.")
    args = parser.parse_args()
    config, result = inventory("--list"), inventory()
    baseline = json.loads((HERE / "previews.lock.json").read_text())
    for rows in result.values():
        for row in rows:
            if "error" in row:
                raise ValueError(row["error"])
    for spec, row in zip(config["previews"], result["files"], strict=True):
        expected = baseline.get(spec["sample"], {})
        if any(row["data"][key] != value for key, value in expected.items()):
            raise ValueError("Review the bundled preview for " + spec["name"])
    products = {p["product"]: row["data"] for p, row in zip(config["presets"], result["products"], strict=True)}
    clouds = [row["data"] for row in result["clouds"]]
    print(f'Checked {len(products)} products, {len(clouds)} cloud objects and {len(result["files"])} previews.')
    if not args.write:
        return
    platform = analytics.collect()
    today = datetime.now(analytics.UTC).date()
    if platform["end"] != today.isoformat():
        raise ValueError("UTC date changed during collection")
    snapshot = {"platform": platform}
    for key, product in [("ftw", "ftw/global-data-2e"), ("tessera", "tessera/tessera")]:
        snapshot[key] = analytics.usage_card(analytics.get(product), today, detailed=True)
    snapshot.update(clouds=clouds, products=products)
    temp = SNAPSHOT.with_suffix(".tmp")
    temp.write_text("window.EXPLAINER_DATA = " + json.dumps(snapshot, indent=2, ensure_ascii=False) + ";\n")
    temp.replace(SNAPSHOT)


if __name__ == "__main__":
    main()
