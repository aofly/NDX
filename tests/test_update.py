import unittest
from datetime import date, timedelta
from unittest.mock import patch
from scripts import update


class UpdateTests(unittest.TestCase):
    def test_invalid_price(self):
        rows = {(date.fromisoformat(update.END) - timedelta(days=i)).isoformat(): 100
                for i in range(10001)}
        for price in [0, -1, float('nan'), 131]:
            rows[update.END] = price
            with self.assertRaises(ValueError):
                update.validate('NDX', rows, {})

    def test_missing_previous_rows(self):
        rows = {(date.fromisoformat(update.END) - timedelta(days=i)).isoformat(): 100
                for i in range(10001)}
        with self.assertRaises(ValueError):
            update.validate('NDX', rows, {'1940-01-01': 51})

    @patch('scripts.update.fetch')
    def test_skip_missing_close(self, fetch):
        fetch.return_value = 'observation_date,SP500\n2020-01-01,.\n2020-01-02,\n2020-01-03,100\n2999-01-01,120'
        self.assertEqual(update.fred('SP500'), {'2020-01-03': 100})

    @patch('scripts.update.fetch', return_value='<html>error</html>')
    def test_reject_html(self, fetch):
        with self.assertRaises(ValueError):
            update.fred('SP500')
