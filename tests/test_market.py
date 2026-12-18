import json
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

    def test_bls_updates_only_observed_months_and_keeps_other_series(self):
        def row(year, month, value):
            return {"year": str(year), "period": f"M{month:02d}", "value": str(value)}

        observations = [row(2024, month, 100 + month) for month in range(1, 13)]
        recent = [row(2025, 1, 113), row(2025, 2, "-"), row(2025, 3, 115)]
        report = json.dumps({
            "status": "REQUEST_SUCCEEDED",
            "Results": {"series": [{"seriesID": "CUUR0000SA0", "data": list(reversed(observations + recent))}]},
        })
        original = {
            "prices": {"SILVER": [["2025-01-02", 29.5]]},
            "cpi": {
                "USD": [[f"2024-{month:02d}-01", 100 + month] for month in range(1, 13)],
                "CNY": [["2024-12-01", 108]],
            },
        }
        with (
            tempfile.TemporaryDirectory() as directory,
            patch.object(market, "DATA", Path(directory)),
            patch.object(market.u, "END", "2025-04-18"),
            patch.object(market.u, "fetch", return_value=report),
        ):
            path = Path(directory, "research.json")
            path.write_text(json.dumps(original))
            market.us_cpi()
            updated = json.loads(path.read_text())
            self.assertEqual(updated["prices"], original["prices"])
            self.assertEqual(updated["cpi"]["CNY"], original["cpi"]["CNY"])
            self.assertEqual(updated["cpi"]["USD"], original["cpi"]["USD"] + [
                ["2025-01-01", 113], ["2025-03-01", 115],
            ])
            stamp = path.stat().st_mtime_ns
            market.us_cpi()
            self.assertEqual(path.stat().st_mtime_ns, stamp)

    def test_save_is_idempotent_and_nonfinite_values_are_refused(self):
        with tempfile.TemporaryDirectory() as directory, patch.object(market, "DATA", Path(directory)):
            path = Path(directory, "research.json")
            market.save("research", {"X": [1, 2]})
            before = path.stat().st_mtime_ns
            market.save("research", {"X": [1, 2]})
            self.assertEqual(before, path.stat().st_mtime_ns)
            with self.assertRaises(ValueError):
                market.save("research", {"X": [float("nan")]})
            self.assertEqual(path.read_text().strip(), '{"X":[1,2]}')
