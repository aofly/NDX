import json
import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest.mock import MagicMock, patch
from urllib.error import HTTPError

from scripts import update


class UpdateTests(unittest.TestCase):
    @patch('scripts.update.fetch')
    def test_official_h10_units_date_and_holiday(self, fetch):
        fetch.return_value = ('Rates in Chinese yuan per U.S. dollar'
                              '<tr><th id="r1"> 1-JAN-24 </th><td headers="r1"> ND </td></tr>'
                              '<tr><th id="r2"> 2-JAN-24 </th><td headers="r2"> 7.1 </td></tr>')
        self.assertEqual(update.board_cny(), {'2024-01-02': 7.1})
        fetch.return_value += '<tr><td>changed</td></tr>'
        with self.assertRaises(ValueError):
            update.board_cny()
        fetch.return_value = 'Rates in Japanese yen per U.S. dollar'
        with self.assertRaises(ValueError):
            update.board_cny()

    def test_reject_malformed_rows_before_merge(self):
        good = ('2020-01-02', 100)
        for row in [good, ('2020-01-01', 80), ('2020-01-04', 90), ('2999-01-01', 100),
                    ('2020-01-03', -1), ('2020-01-03', 0), ('2020-01-03', float('nan')),
                    ('2020-01-03', float('inf')), ('2020-01-03', True)]:
            with self.subTest(row=row), self.assertRaises(ValueError):
                update.series([good, row])

    @patch('scripts.update.fetch')
    def test_skip_missing_and_partial_close(self, fetch):
        fetch.return_value = ('observation_date,SP500\n2020-01-01,.\n2020-01-02,\n'
                              f'2020-01-03,100\n{update.TODAY},120')
        self.assertEqual(update.fred('SP500'), {'2020-01-03': 100})

    @patch('scripts.update.fetch', return_value='<html>error</html>')
    def test_reject_html(self, fetch):
        with self.assertRaises(ValueError):
            update.fred('SP500')

    @patch('scripts.update.fetch')
    def test_h10_matches_by_series_and_date(self, fetch):
        dates = [f'2024-01-{d:02}' for d in (1, 2, 3, 4, 5, 8, 9, 10, 11, 12)]
        rates = {d: 7.15 for d in dates[1:]}
        report = 'Series Description,Other,Chinese Yuan\n"Time Period","OTHER","RXI_N.B.CH"\n'
        report += '\n'.join(f'{d},123,{rates.get(d, "ND")}' for d in dates)
        fetch.return_value = report
        update.verify_cny({'1981-01-02': 1.52, **rates})
        for invalid in [report.replace('RXI_N.B.CH', 'OTHER'), report.rsplit('\n', 1)[0],
                        report.replace(dates[0], dates[1]),
                        report.replace('7.15', '7.16', 1), report.replace('7.15', 'ND', 1),
                        report[:-4] + 'ND', '<html>error</html>']:
            with self.subTest(report=invalid), self.assertRaises(ValueError):
                fetch.return_value = invalid
                update.verify_cny(rates)

    @patch('scripts.update.time.sleep')
    @patch('scripts.update.urlopen')
    def test_retry_with_rate_limit_and_backoff(self, opener, sleep):
        response = MagicMock()
        response.__enter__.return_value.read.return_value = b'ok'
        opener.side_effect = [HTTPError('https://example.org', 429, 'busy', {'Retry-After': '9'}, None),
                              TimeoutError(), response]
        self.assertEqual(update.fetch('https://example.org'), 'ok')
        self.assertEqual([c.args[0] for c in sleep.call_args_list], [9, 8])

    @patch('scripts.update.time.sleep')
    @patch('scripts.update.urlopen', side_effect=TimeoutError())
    def test_retry_limit(self, opener, sleep):
        with self.assertRaises(TimeoutError):
            update.fetch('https://example.org')
        self.assertEqual(opener.call_count, 4)


class SnapshotTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.file = Path(temp.name) / 'prices.json'
        self.old = {'2024-01-02': 100, '2024-01-11': 100, '2024-01-12': 101}
        self.new = {**self.old, '2024-01-15': 102}
        self.file.write_text(json.dumps({'updatedAt': '2024-01-13T00:00:00Z',
                             'prices': {k: list(self.old.items()) for k in update.FEEDS}}))
        self.before = self.file.read_bytes()
        self.enterContext(patch.multiple(update, SNAP=self.file, TODAY=date(2024, 1, 16), END='2024-01-15',
                                         FEEDS={k: (v[0], 3, 2, 7, v[-1]) for k, v in update.FEEDS.items()}))

    def run_feeds(self, main_feed, gold_feed):
        with patch.object(update, 'fred', return_value=main_feed), patch.object(update, 'gold', return_value=gold_feed):
            update.main()

    @patch('scripts.update.verify_cny')
    def test_all_four_change_together_then_no_op(self, verify):
        self.run_feeds(self.new, self.new)
        after = self.file.read_bytes()
        snapshot = json.loads(after)
        self.assertNotEqual(snapshot['updatedAt'], '2024-01-13T00:00:00Z')
        self.assertEqual(list(snapshot['prices']), list(update.FEEDS))
        for rows in snapshot['prices'].values():
            self.assertEqual(dict(rows), self.new)
        self.run_feeds(self.new, self.new)
        self.assertEqual(after, self.file.read_bytes())
        verify.assert_called_once_with(self.new)

    @patch('scripts.update.verify_cny', side_effect=ValueError('H.10 mismatch'))
    def test_failed_fx_check_keeps_all_four_series(self, verify):
        with self.assertRaisesRegex(ValueError, 'H.10 mismatch'):
            self.run_feeds(self.new, self.new)
        self.assertEqual(self.before, self.file.read_bytes())

    def test_partial_failure_never_replaces_good_file(self):
        for bad in [{}, {'2024-01-02': 100}, {**self.new, '2024-01-15': 130},
                    {**self.new, '2024-01-02': 100.01}, {**self.new, '2024-01-12': 99},
                    {'2024-01-12': 101, '2024-01-15': 102}, {'2024-01-01': 100, '2024-01-02': 100}]:
            with self.subTest(feed=bad), self.assertRaises(ValueError):
                self.run_feeds(self.new, bad)
            self.assertEqual(self.before, self.file.read_bytes())

    def test_index_gap_keeps_existing_snapshot(self):
        extra = {**self.new, '2024-01-10': 100}
        with patch.object(update, 'fred', side_effect=[extra, self.new, self.old]), \
             patch.object(update, 'gold', return_value=self.new), \
             self.assertRaisesRegex(ValueError, 'Index session mismatch'):
            update.main()
        self.assertEqual(self.before, self.file.read_bytes())

    def test_incomplete_incoming_series(self):
        with self.assertRaises(ValueError):
            update.merge('NDX', self.old, {'2024-01-02': 100, '2024-01-11': 100})
        with self.assertRaises(ValueError):
            update.merge('CNY', self.old, {**self.new, '2024-01-15': 107})

    def test_previous_is_not_mutated_by_small_recent_revision(self):
        revised = {**self.new, '2024-01-12': 101.01}
        self.assertEqual(update.merge('SPX', self.old, revised), revised)
        self.assertEqual(self.old['2024-01-12'], 101)

    def test_gold_wrong_range(self):
        with patch.object(update, 'fetch', return_value='{"chartData":{"lbma_pm_usd":[[0,100]]}}'):
            with self.assertRaisesRegex(ValueError, 'Wrong WGC date range'):
                update.gold(self.old)

    @patch('scripts.update.gold', side_effect=AssertionError('restricted feed'))
    @patch('scripts.update.verify_cny')
    @patch('scripts.update.board_cny')
    def test_fx_only_confirms_once_and_then_does_not_commit(self, board, verify, gold):
        board.return_value = self.old
        update.main(fx_only=True)
        first = self.file.read_bytes()
        confirmed = json.loads(first)
        self.assertEqual(confirmed['prices'], json.loads(self.before)['prices'])
        self.assertEqual(confirmed['updatedAt'], json.loads(self.before)['updatedAt'])
        self.assertEqual(confirmed['h10Through'], '2024-01-12')
        board.assert_called_once_with()
        verify.assert_called_once_with(self.old)
        update.main(fx_only=True)
        self.assertEqual(first, self.file.read_bytes())
        board.return_value = self.new
        update.main(fx_only=True)
        updated = json.loads(self.file.read_bytes())
        for key in ('NDX', 'SPX', 'GOLD'):
            self.assertEqual(confirmed['prices'][key], updated['prices'][key])
        self.assertEqual(updated['h10Through'], '2024-01-15')
        self.assertEqual(dict(updated['prices']['CNY']), self.new)

    @patch('scripts.update.verify_cny', side_effect=ValueError('release mismatch'))
    @patch('scripts.update.board_cny')
    def test_fx_only_rejects_mismatch_even_when_unchanged(self, board, verify):
        board.return_value = self.old
        with self.assertRaisesRegex(ValueError, 'release mismatch'):
            update.main(fx_only=True)
        self.assertEqual(self.file.read_bytes(), self.before)
