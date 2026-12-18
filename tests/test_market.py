import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from scripts import market


class MarketTests(unittest.TestCase):
    def test_reject_bad_updates(self):
        old = [["2024-01-04", 100], ["2024-01-12", 99]]
        valid = dict(old + [["2024-01-15", 101]])
        for data in [
            dict(valid, **{"2024-01-04": 101}),
            dict(valid, **{"2024-01-15": -1}),
            dict(valid, **{"2024-01-15": 190}),
            {"2024-01-15": 101},
            dict(valid, **{"2024-01-17": 101}),
        ]:
            with self.subTest(data=data), self.assertRaises(ValueError):
                market.combine(old, data, "2024-01-16", 1)
        self.assertEqual(market.combine(old, valid, "2024-01-16", 1), old + [["2024-01-15", 101]])

    def test_empty_or_reordered_snapshot_never_replaces_members(self):
        for rows in [[], [["A", "A", "tech", 1, 100, 0.1, 10, None, "2024-01-02"]] * 101]:
            with (
                tempfile.TemporaryDirectory() as directory,
                patch.object(market, "DATA", Path(directory)),
                patch.object(market, "us_members", return_value={"NDX": {"members": rows}}),
            ):
                file = Path(directory, "members.json")
                file.write_text("{}")
                with self.assertRaises(ValueError):
                    market.members("us")
                self.assertEqual(file.read_text(), "{}")

    def test_save_is_idempotent_and_nonfinite_values_are_refused(self):
        with tempfile.TemporaryDirectory() as directory, patch.object(market, "DATA", Path(directory)):
            path = Path(directory, "latest.json")
            market.save("latest", {"X": [1, 2]})
            before = path.stat().st_mtime_ns
            market.save("latest", {"X": [1, 2]})
            self.assertEqual(before, path.stat().st_mtime_ns)
            with self.assertRaises(ValueError):
                market.save("latest", {"X": [float("nan")]})
            self.assertEqual(path.read_text().strip(), '{"X":[1,2]}')
