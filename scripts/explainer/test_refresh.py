"""Offline checks of the refresh. Run with python3 -B scripts/explainer/test_refresh.py."""
import contextlib
import io
import json
import sys
import tempfile
import unittest
from datetime import datetime, timedelta
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
import refresh

CONFIG = {
    "previews": [{"name": "Zarr", "sample": "weather", "file": ["a/b", "x.zarr", 1]}],
    "presets": [{"product": "a/b"}],
    "inputs": [{"product": "a/b", "path": "x"}],
}


def figure(checked):
    end = checked.astimezone(refresh.analytics.UTC).date() - timedelta(days=1)
    return dict(start=(end - timedelta(days=27)).isoformat(), end=end.isoformat(), checked=checked.isoformat(),
                products=2, bytes=2800, requests=280, downloads=28, dailyBytes=[100] * 28,
                dailyRequests=[10] * 28, dailyDownloads=[1] * 28, byProduct={"a/b": [1, 1]})


class SnapshotTests(unittest.TestCase):
    def test_bundled_days_are_complete_and_add_up(self):
        data = json.loads(refresh.SNAPSHOT.read_text().removeprefix(refresh.PREFIX).rstrip().removesuffix(";"))
        platform = data["platform"]
        _, end = refresh.analytics.check_usage(platform)
        self.assertEqual(end, refresh.analytics.checked_day(platform) - timedelta(days=1))


class RefreshTests(unittest.TestCase):
    def setUp(self):
        folder = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.snapshot, self.cache = folder / "snapshot.js", folder / "usage.json"
        self.old = {"platform": "old", "ftw": "old", "tessera": "old", "clouds": "old", "products": "old"}
        self.snapshot.write_text(refresh.PREFIX + json.dumps(self.old) + ";\n")
        self.cache.write_text(json.dumps(figure(datetime.now(refresh.analytics.UTC))))
        self.collect = mock.Mock(side_effect=AssertionError("the catalog was read"))
        self.result = {"products": [{"data": "new"}], "clouds": [{"data": "new"}],
                       "files": [{"data": {"path": "x.zarr", "product": "a/b", "etag": "changed", "size": 1}}]}
        for target, name, value in [
            (refresh, "SNAPSHOT", self.snapshot), (refresh, "CACHE", self.cache),
            (refresh, "cards", lambda: {"ftw": "new", "tessera": "new"}),
            (refresh, "inventory", lambda *args: CONFIG if args else self.result),
            (refresh.analytics, "collect", self.collect),
        ]:
            self.enterContext(mock.patch.object(target, name, value))

    def run_main(self, *args):
        out, err = io.StringIO(), io.StringIO()
        with mock.patch.object(sys, "argv", ["refresh.py", *args]), \
                contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            code = refresh.main()
        saved = json.loads(self.snapshot.read_text().removeprefix(refresh.PREFIX).rstrip().removesuffix(";"))
        return code, out.getvalue() + err.getvalue(), saved

    def test_changed_preview_is_only_a_warning(self):
        code, text, saved = self.run_main("--write")
        self.assertEqual(code, 0)
        self.assertIn("REVIEW PREVIEW  Zarr", text)
        self.assertEqual(saved["platform"]["bytes"], 2800)
        self.assertNotIn("byProduct", saved["platform"])
        self.assertEqual((saved["ftw"], saved["clouds"]), ("new", ["new"]))

    def test_failed_metadata_keeps_old_values_and_updates_usage(self):
        self.result["products"] = [{"error": "gone"}]
        code, text, saved = self.run_main("--write")
        self.assertEqual(code, 1)
        self.assertIn("a/b: gone", text)
        self.assertEqual((saved["products"], saved["platform"]["requests"]), ("old", 280))

    def test_check_changes_nothing(self):
        before = self.snapshot.read_bytes()
        self.assertEqual(self.run_main()[0], 0)
        self.assertEqual(self.snapshot.read_bytes(), before)

    def test_old_cache_is_used_only_on_request(self):
        self.cache.write_text(json.dumps(figure(datetime.now(refresh.analytics.UTC) - timedelta(days=3))))
        code, text, saved = self.run_main("--write", "--only", "usage")
        self.assertEqual((code, saved["platform"], self.collect.call_count), (1, "old", 1))
        self.assertEqual(self.run_main("--write", "--only", "usage", "--cached")[0], 0)

    def test_partial_day_replaced_by_exact_missing_date(self):
        now = datetime(2027, 1, 10, 0, 5, tzinfo=refresh.analytics.UTC)
        previous = figure(now - timedelta(days=3))
        previous["dailyBytes"][3] = 50
        previous["bytes"] -= 50
        raw = figure(now + timedelta(days=1))
        raw["checked"] = now.isoformat()
        raw["dailyBytes"][-1] = 900
        raw["bytes"] += 800
        raw["dailyRequests"][-1] = 20
        raw["requests"] += 10
        raw["dailyDownloads"][-1] = 2
        raw["downloads"] += 1
        self.cache.write_text(json.dumps(raw))
        self.snapshot.write_text(refresh.PREFIX + json.dumps({"platform": previous}) + ";")
        code, text, saved = self.run_main("--write", "--cached", "--only", "usage")
        self.assertEqual(code, 0, text)
        result = saved["platform"]
        self.assertEqual((result["start"], result["end"]), ("2026-12-13", "2027-01-09"))
        self.assertEqual(result["dailyBytes"], [50] + [100] * 27)
        self.assertEqual((result["bytes"], result["requests"], result["downloads"]), (2750, 280, 28))

    def test_missing_first_day_keeps_previous_figure(self):
        now = datetime.now(refresh.analytics.UTC)
        previous = figure(now - timedelta(days=29))
        raw = figure(now + timedelta(days=1))
        raw["checked"] = now.isoformat()
        self.cache.write_text(json.dumps(raw))
        self.snapshot.write_text(refresh.PREFIX + json.dumps({"platform": previous}) + ";")
        code, text, saved = self.run_main("--write", "--cached", "--only", "usage")
        self.assertEqual(code, 1)
        self.assertEqual(saved["platform"], previous)

    def test_wrong_totals_are_refused(self):
        bad = figure(datetime.now(refresh.analytics.UTC))
        bad["bytes"] += 1
        self.cache.write_text(json.dumps(bad))
        self.assertEqual(self.run_main("--write", "--cached", "--only", "usage")[2]["platform"], "old")


if __name__ == "__main__":
    unittest.main()
