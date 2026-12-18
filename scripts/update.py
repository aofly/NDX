"""Fetch observations, validate all assets, then atomically replace the snapshot."""
import csv
import json
import math
import os
import time
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

DATA = Path(__file__).resolve().parents[1] / 'data'
TODAY = datetime.now(timezone.utc).date()
# Never publish a partial trading session.
END = (TODAY - timedelta(days=1)).isoformat()
SNAP = DATA / 'prices.json'
CLOSED = {'1998-07-03', '2001-01-01', '2019-04-19'}


def fetch(url):
    for delay in (1, 5, 15, None):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (compatible; NDXResearch/1.0)'})
            with urllib.request.urlopen(req, timeout=40) as resp:
                return resp.read().decode('utf-8-sig')
        except OSError:
            if delay is None:
                raise
            time.sleep(delay)


def fred(code):
    rows = csv.reader(fetch(f'https://fred.stlouisfed.org/graph/fredgraph.csv?id={code}').splitlines())
    if next(rows) != ['observation_date', code]:
        raise ValueError('Unexpected FRED schema')
    return {d: float(v) for d, v in rows if d <= END and v not in ('', '.')}


def archive(code):
    symbol = {'NDX': '%5ENDX', 'SPX': '%5EGSPC'}[code]
    end = int(datetime.now(timezone.utc).timestamp())
    url = f'https://query1.finance.yahoo.com/v8/finance/chart/{symbol}?period1=-1420070400&period2={end}&interval=1d'
    data = json.loads(fetch(url))['chart']['result'][0]
    if data['meta']['symbol'] != symbol.replace('%5E', '^'):
        raise ValueError('Wrong index')
    out = {}
    for t, p in zip(data['timestamp'], data['indicators']['quote'][0]['close'], strict=True):
        d = datetime.fromtimestamp(t, ZoneInfo('America/New_York')).date().isoformat()
        if p is not None and d <= END:
            out[d] = round(p, 3 if code == 'NDX' else 2)
    return out


def gold(previous):
    out = previous.copy()
    start = int(max(previous, default='1970')[:4])
    # In early January some feeds have no observation yet for the new year.
    for year in range(start, TODAY.year + 1):
        if f'{year}-01-01' > END:
            continue
        stop = min(END, f'{year}-12-31')
        url = f'https://fsapi.gold.org/api/goldprice/v13/chart/main?startDate={year}-01-01&endDate={stop}'
        rows = json.loads(fetch(url))['chartData']['lbma_pm_usd']
        if not rows and stop < f'{year}-01-06':
            continue
        count = 0
        for t, value in rows:
            day = datetime.fromtimestamp(t / 1000, timezone.utc).date()
            if day.year != year or day.isoformat() > stop:
                raise ValueError('Wrong WGC date range')
            if value is not None:
                out[day.isoformat()] = value
                count += 1
        if (date.fromisoformat(stop) - date(year, 1, 1)).days * .6 > count:
            raise ValueError(f'Incomplete gold series {year}')
        if year < TODAY.year:
            time.sleep(.5)
    return out


def validate(key, rows, previous):
    ordered = sorted(rows.items())
    if len(ordered) < {'NDX': 10000, 'SPX': 24000, 'GOLD': 14000, 'CNY': 11000}[key]:
        raise ValueError(f'{key} short snapshot')
    last = date.fromisoformat(ordered[-1][0])
    if (TODAY - last).days > (16 if key == 'CNY' else 9) or not set(previous) <= rows.keys():
        raise ValueError(f'{key} stale or truncated')
    prev_day, prev = date.fromisoformat(ordered[0][0]), ordered[0][1]
    for d, p in ordered:
        day = date.fromisoformat(d)
        # 1994 exchange-rate unification was a genuine break.
        if (not math.isfinite(p) or p <= 0 or d > END or (day-prev_day).days > 16
                or (abs(p/prev-1) > .30 and (key, d) != ('CNY', '1994-01-03'))
                or (d in previous and abs(p/previous[d]-1) > .03)):
            raise ValueError(f'Inspect {key} {d} {p}')
        prev_day, prev = day, p
    print(key, len(rows), ordered[0], ordered[-1])
    return ordered


def main():
    old = {k: dict(v) for k, v in json.loads(SNAP.read_text()).items()} if SNAP.exists() else {}
    data = {}
    for key, code in [('NDX', 'NASDAQ100'), ('SPX', 'SP500'), ('GOLD', None), ('CNY', 'DEXCHUS')]:
        previous = old.get(key, {})
        if key == 'GOLD':
            rows = gold(previous)
        else:
            fresh = fred(code)
            rows = previous.copy()
            if key in ('NDX', 'SPX') and not previous:
                rows = archive(key)
                common = sorted(rows.keys() & fresh.keys())
                gaps = [abs(rows[d]/fresh[d]-1) for d in common]
                print(f'{key} matched {len(common)}, max relative difference {max(gaps):.4%}')
                if len(common) < 2000 or max(gaps) > .03:
                    raise ValueError('Index archives do not match')
            if not fresh or (TODAY - date.fromisoformat(max(fresh))).days > (16 if key == 'CNY' else 9):
                raise ValueError(f'Stale FRED feed {code}')
            if len(fresh) < {'NDX': 9800, 'SPX': 2350, 'CNY': 10800}[key]:
                raise ValueError(f'Short FRED feed {code}')
            rows.update(fresh)
            if key == 'NDX':
                for holiday in CLOSED:
                    rows.pop(holiday, None)
        data[key] = validate(key, rows, previous)
    # One observation per line keeps Git history small.
    tmp = SNAP.with_suffix('.tmp')
    tmp.write_text('{\n' + ',\n'.join(f'"{k}":[\n' + ',\n'.join(json.dumps(r, separators=(',', ':')) for r in v)
                                        + '\n]' for k, v in data.items()) + '\n}\n')
    os.replace(tmp, SNAP)


if __name__ == '__main__':
    main()
