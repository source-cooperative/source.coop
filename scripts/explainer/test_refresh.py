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
    end = checked.date()
    return dict(start=(end - timedelta(days=27)).isoformat(), end=end.isoformat(), checked=checked.isoformat(),
                products=2, bytes=2800, requests=280, downloads=28, dailyBytes=[100] * 28,
                dailyRequests=[10] * 28, dailyDownloads=[1] * 28, byProduct={"a/b": [1, 1]})


class RefreshTests(unittest.TestCase):
    def setUp(self):
        folder = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.snapshot, self.cache = folder / "snapshot.js", folder / "usage.json"
        self.old = {"platform": "old", "ftw": "old", "tessera": "old", "clouds": "old", "products": "old"}
        self.snapshot.write_text(refresh.PREFIX + json.dumps(self.old) + ";\n")
        self.cache.write_text(json.dumps(figure(datetime.now(refresh.PARIS))))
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
        self.cache.write_text(json.dumps(figure(datetime.now(refresh.PARIS) - timedelta(days=3))))
        code, text, saved = self.run_main("--write", "--only", "usage")
        self.assertEqual((code, saved["platform"], self.collect.call_count), (1, "old", 1))
        self.assertEqual(self.run_main("--write", "--only", "usage", "--cached")[0], 0)

    def test_wrong_totals_are_refused(self):
        bad = figure(datetime.now(refresh.PARIS))
        bad["bytes"] += 1
        self.cache.write_text(json.dumps(bad))
        self.assertEqual(self.run_main("--write", "--cached", "--only", "usage")[2]["platform"], "old")


if __name__ == "__main__":
    unittest.main()
