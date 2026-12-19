import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from scripts import ecb, market


class EcbTests(unittest.TestCase):
    def test_currency_direction_and_schema(self):
        row = '<Cube time="2026-12-18"><Cube currency="CNY" rate="7.1757"/><Cube currency="USD" rate="1.0704"/></Cube>'
        self.assertEqual(ecb.rates("<root>" + row + "</root>"), {"2026-12-18": 6.70375561})
        for bad in [row + row, row.replace("1.0704", "0"), row.replace("7.1757", "NaN"),
                    row.replace("1.0704", "9"), row.replace("12-18", "02-31")]:
            with self.assertRaises(ValueError):
                ecb.rates("<root>" + bad + "</root>")

    def test_publication_mismatch_preserves_data(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(market, "DATA", Path(folder)):
            path = Path(folder, "ecb.json")
            path.write_text('{"rates":[]}')
            with patch.object(ecb.update, "download", return_value=b"<x/>"), self.assertRaises(ValueError):
                ecb.main()
            self.assertEqual(path.read_text(), '{"rates":[]}')

    def test_collection_metadata_only_changes_for_changed_series(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(market, "DATA", Path(folder)):
            path = Path(folder, "research.json")
            data = {"prices": {"SILVER": [["2026-12-01", 40]]}, "cpi": {"USD": [["2026-10-01", 120]]}}
            path.write_text(json.dumps(data))
            data["cpi"]["USD"].append(["2026-11-01", 121])
            market.save("research", data)
            first = path.read_bytes()
            self.assertEqual(list(json.loads(first)["collected"]), ["cpi.USD"])
            market.save("research", data)
            self.assertEqual(path.read_bytes(), first)
