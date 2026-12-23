"""Validate the public 28-day usage cards for the walkthrough snapshot."""
import concurrent.futures
import json
import re
import subprocess
import time
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode

UTC = timezone.utc
METRICS = ("requests", "bytes", "fullDownloads")
DAILY = (("bytes", "dailyBytes"), ("requests", "dailyRequests"), ("downloads", "dailyDownloads"))


def get(path):
    result = subprocess.run(
        ["curl", "-q", "-sS", "--compressed", "--max-time", "24", "-w", "\n%{http_code}",
         "https://source.coop/" + path],
        check=True, capture_output=True, timeout=30
    )
    body, _, code = result.stdout.rpartition(b"\n")
    if code != b"200":
        raise RuntimeError(f"Source returned HTTP {code.decode()}")
    return body.decode("utf-8")


def products(read):
    ids, seen, cursor = set(), set(), ""
    while cursor not in seen:
        seen.add(cursor)
        params = {"limit": 100}
        if cursor:
            params["cursor"] = cursor
        page = json.loads(read("api/v1/products?" + urlencode(params)))
        for row in page["items"]:
            if row["visibility"] != "public" or row.get("disabled"):
                continue
            key = row["account_id"] + "/" + row["product_id"]
            if not re.fullmatch(r"[a-zA-Z0-9_-][a-zA-Z0-9._-]*/[a-zA-Z0-9_-][a-zA-Z0-9._-]*", key):
                raise ValueError("Invalid product ID")
            ids.add(key)
        cursor = page["next_cursor"]
        if not cursor and ids:
            return sorted(ids)
    raise ValueError("Incomplete catalog")


def usage_card(html, end, detailed=False):
    """The public card is embedded in the streamed product page as escaped JSON."""
    page = html.replace('\\"', '"')
    for match in re.finditer(r'\{"days":\[\{"date":', page):
        try:
            card, _ = json.JSONDecoder().raw_decode(page[match.start():])
            days = card["days"]
            if len(days) != 28:
                continue
            for i, day in enumerate(days):
                if day["date"][:10] != (end - timedelta(days=27-i)).isoformat():
                    raise ValueError("Usage window has not rolled over")
                if any(type(day[m]) is not int or day[m] < 0 for m in METRICS):
                    raise ValueError("Invalid daily count")
                if day["fullDownloads"] > day["requests"]:
                    raise ValueError("Downloads exceed requests")
            counts = tuple(sum(d[m] for d in days) for m in METRICS)
            if counts != tuple(card["totals"][m] for m in METRICS):
                raise ValueError("Usage card totals do not match")
            if detailed:
                for point in [*days, card["totals"]]:
                    if type(point.get("countries")) is not int or point["countries"] < 0:
                        raise ValueError("Invalid country count")
                return dict(totals=dict(requests=counts[0], bytes=counts[1], downloads=counts[2],
                                        countries=card["totals"]["countries"]),
                            days=[[d["date"][:10], d["requests"], d["fullDownloads"], d["bytes"], d["countries"]] for d in days])
            return counts, days
        except (json.JSONDecodeError, KeyError, TypeError):
            continue
    raise ValueError("No verifiable public analytics card")


def collect(read=get, now=lambda: datetime.now(UTC), interval=0.85, progress=None):
    end = now().date()
    ids = products(read)
    # Keep the queue bounded. Stop on rate limits or other incomplete results.
    def one(key):
        started = time.monotonic()
        try:
            result = usage_card(read(key), end)
        except Exception as error:
            raise ValueError(f"{key} — {error}") from error
        time.sleep(max(0, interval - (time.monotonic() - started)))
        return result

    requests = size = downloads = 0
    daily = {name: [0] * 28 for name in METRICS}
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        for i in range(0, len(ids), 2):
            if progress and i % 20 == 0:
                progress(i, len(ids))
            batch = ids[i:i+2]
            for key, ((r, b, d), days) in zip(batch, pool.map(one, batch)):
                requests += r
                size += b
                downloads += d
                for index, day in enumerate(days):
                    for name in METRICS:
                        daily[name][index] += day[name]
    checked = now()
    if checked.date() != end:
        raise ValueError("Date changed while reading product cards")
    return dict(start=(end - timedelta(days=27)).isoformat(), end=end.isoformat(),
                checked=checked.isoformat(), products=len(ids), requests=requests,
                bytes=size, downloads=downloads, dailyBytes=daily["bytes"],
                dailyRequests=daily["requests"], dailyDownloads=daily["fullDownloads"])


def checked_day(data):
    return datetime.fromisoformat(data["checked"]).astimezone(UTC).date()


def check_usage(data):
    start, end = (datetime.fromisoformat(data[key]).date() for key in ("start", "end"))
    if end - start != timedelta(days=27) or data["products"] < 1:
        raise ValueError("Not a 28-day figure")
    for total, daily in DAILY:
        if len(data[daily]) != 28 or min(data[daily]) < 0 or sum(data[daily]) != data[total]:
            raise ValueError(f"Daily {total} do not match the total")
    return start, end


def completed_usage(data, previous):
    """Public cards include today. Carry forward just the missing date from a verified older window."""
    start, end = check_usage(data)
    today = checked_day(data)
    result = {k: v for k, v in data.items() if k not in ("byProduct", "completed")}
    if end == today - timedelta(days=1):
        return result
    if end != today:
        raise ValueError("Unexpected usage dates")
    first = start - timedelta(days=1)
    old_start, old_end = check_usage(previous)
    if not old_start <= first <= old_end or first >= checked_day(previous):
        raise ValueError(f"No completed usage for {first}")
    index = (first - old_start).days
    result.update(start=first.isoformat(), end=(today - timedelta(days=1)).isoformat())
    for total, daily in DAILY:
        result[daily] = [previous[daily][index], *data[daily][:-1]]
        result[total] = sum(result[daily])
    return result
