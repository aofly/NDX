"""Validate each incoming feed before replacing one complete, versioned snapshot."""
import csv
import json
import math
import os
import re
import time
from datetime import date, datetime, timedelta, timezone
from http.client import IncompleteRead
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.error import HTTPError
from urllib.request import Request, urlopen

SNAP = Path(__file__).resolve().parents[1] / 'data' / 'prices.json'
TODAY = datetime.now(timezone.utc).date()
END = (TODAY - timedelta(days=1)).isoformat()
CLOSED = {'1998-07-03', '2001-01-01', '2019-04-19'}
# FRED code, minimum stored count, minimum incoming count, maximum age, new-day move.
# Gold's variable-length annual response is checked separately.
FEEDS = {
    'NDX': ('NASDAQ100', 10000, 9800, 7, .20),
    'SPX': ('SP500', 24000, 2350, 7, .16),
    'GOLD': (None, 14000, 1, 9, .15),
    'CNY': ('DEXCHUS', 11000, 10800, 16, .05),
}


def download(url, headers=None):
    request = Request(url, headers={'User-Agent': 'Mozilla/5.0 (compatible; YuanGuanResearch/2.0)', **(headers or {})})
    for attempt, delay in enumerate((2, 8, 30, None), 1):
        try:
            with urlopen(request, timeout=25) as response:
                text = response.read()
                if not text.strip():
                    raise OSError('Empty response')
                return text
        except (OSError, IncompleteRead) as exc:
            if delay is None:
                raise
            if isinstance(exc, HTTPError):
                if exc.code not in (408, 429, 500, 502, 503, 504):
                    raise
                retry = exc.headers.get('Retry-After') if exc.headers else None
                if retry:
                    if not retry.isdigit() or int(retry) > 60:
                        raise  # Leave long rate limits to the next scheduled run.
                    delay = max(delay, int(retry))
            print(f'Attempt {attempt} failed for {request.host}, retry in {delay}s: {exc}', flush=True)
            time.sleep(delay)


def fetch(url):
    return download(url).decode('utf-8-sig')


def series(rows):
    """Reject duplicate or reordered records before converting to a dictionary."""
    out = {}
    last = ''
    for d, p in rows:
        day = date.fromisoformat(d)
        if d != day.isoformat() or d <= last or day.weekday() >= 5 or d > END:
            raise ValueError(f'Invalid or out-of-order observation {d}')
        if type(p) not in (int, float) or not math.isfinite(p) or p <= 0:
            raise ValueError(f'Invalid price on {d}')
        out[d] = p
        last = d
    return out


def fred(code):
    rows = csv.reader(fetch(f'https://fred.stlouisfed.org/graph/fredgraph.csv?id={code}').splitlines())
    if next(rows, None) != ['observation_date', code]:
        raise ValueError(f'Unexpected FRED schema for {code}')
    # Exclude the current UTC day rather than accepting a partial session.
    return series((d, float(p)) for d, p in rows if d != TODAY.isoformat() and p not in ('', '.'))


def board_cny():
    """The Board's history starts in 2000. The older FRED archive stays untouched."""
    page = fetch('https://www.federalreserve.gov/releases/h10/hist/dat00_ch.htm')
    if 'Rates in Chinese yuan per U.S. dollar' not in page:
        raise ValueError('Unexpected H.10 currency or units')
    rows = re.findall(r'<th [^>]*>\s*(\d+-[A-Z]+-\d+)\s*</th>\s*<td [^>]*>\s*([^\s<]+)\s*</td>', page)
    if len(rows) != page.count('<tr>'):
        raise ValueError('Unrecognized H.10 history format')
    return series((datetime.strptime(d, '%d-%b-%y').date().isoformat(), float(p))
                  for d, p in rows if p != 'ND')


def verify_cny(prices):
    """Compare the latest FX quotes with the Board's ten-day H.10 daily rates package."""
    url = ('https://www.federalreserve.gov/datadownload/Output.aspx?rel=H10'
           '&series=60f32914ab61dfab590e0e470153e3ae&lastobs=10&from=&to='
           '&filetype=csv&label=include&layout=seriescolumn&type=package')
    rows = csv.reader(fetch(url).splitlines())
    header = next((row for row in rows if row[:1] == ['Time Period']), [])
    if header.count('RXI_N.B.CH') != 1:
        raise ValueError('Unexpected H.10 currency columns')
    column = header.index('RXI_N.B.CH')
    daily = list(rows)
    if len(daily) != 10 or any(len(row) != len(header) for row in daily):
        raise ValueError('Incomplete H.10 daily rates')
    # Validate dates even for holidays marked ND, which carry no quote.
    dates = [date.fromisoformat(row[0]) for row in daily]
    if dates != sorted(set(dates)) or any(d.weekday() >= 5 or d >= TODAY for d in dates):
        raise ValueError('Invalid H.10 daily dates')
    rates = series((row[0], float(row[column])) for row in daily if row[column] != 'ND')
    if not rates or max(rates) != max(prices):
        raise ValueError('H.10 package and history release dates differ')
    start = daily[0][0]
    if rates != {d: p for d, p in prices.items() if d >= start}:
        raise ValueError('H.10 package and history observations differ')
    print(f'Confirmed {len(rates)} recent rates against Federal Reserve H.10')


def gold(previous):
    # Include a reference week at the turn of the year, even before the first PM fixing.
    start = (date.fromisoformat(max(previous)) - timedelta(days=7)).year
    result = {}
    for year in range(start, int(END[:4]) + 1):
        stop = min(END, f'{year}-12-31')
        url = f'https://fsapi.gold.org/api/goldprice/v13/chart/main?startDate={year}-01-01&endDate={stop}'
        rows = json.loads(fetch(url))['chartData']['lbma_pm_usd']
        points = series((datetime.fromtimestamp(t / 1000, timezone.utc).date().isoformat(), value)
                        for t, value in rows if value is not None)
        if any(not f'{year}-01-01' <= d <= stop for d in points):
            raise ValueError('Wrong WGC date range')
        # A short January window can start with a bank holiday and weekend.
        elapsed = (date.fromisoformat(stop) - date(year, 1, 1)).days
        if elapsed >= 14 and len(points) < elapsed * .6:
            raise ValueError(f'Incomplete gold series {year}')
        result.update(points)
    return result


def merge(key, previous, fresh, *, board=False):
    _, minimum, incoming, age, move = FEEDS[key]
    if board and key == 'CNY':
        incoming = min(incoming, 6500)
    if len(previous) < minimum or len(fresh) < incoming:
        raise ValueError(f'{key} short history or response')
    latest = max(previous)
    if (TODAY - date.fromisoformat(max(fresh))).days > age:
        raise ValueError(f'{key} stale feed')
    # The SPX archive can lead the rolling FRED window by one observation.
    end = max(fresh)
    lag = sum(d > end for d in previous)
    if lag > (1 if key == 'SPX' else 0):
        raise ValueError(f'{key} feed went backwards')
    if key == 'NDX':
        fresh = {d: p for d, p in fresh.items() if d not in CLOSED}
    common = sorted(previous.keys() & fresh.keys())
    if not common or (date.fromisoformat(latest) - date.fromisoformat(common[-1])).days > 7:
        raise ValueError(f'{key} missing overlap')
    # Do not rewrite older history or silently absorb mass corrections.
    protected = (date.fromisoformat(latest) - timedelta(days=7)).isoformat()
    if any(protected <= d <= end and d not in fresh for d in previous):
        raise ValueError(f'{key} missing recent observations')
    revisions = [d for d in common if previous[d] != fresh[d]]
    if len(revisions) > 5:
        raise ValueError(f'{key} unexpected bulk revision of {len(revisions)} observations')
    merged = previous.copy()
    for d in revisions:
        if d < protected or abs(fresh[d] / previous[d] - 1) > .005:
            raise ValueError(f'{key} review historical revision on {d}')
        print(f'{key} revision {d}: {previous[d]} -> {fresh[d]}')
        merged[d] = fresh[d]
    for d, p in fresh.items():
        if d > latest or (d >= protected and d not in previous):
            merged[d] = p
    ordered = sorted(merged.items())
    for (a, x), (b, y) in zip(ordered, ordered[1:]):
        gap = (date.fromisoformat(b) - date.fromisoformat(a)).days
        if gap > 16 or (b > latest and gap > 8):
            raise ValueError(f'{key} missing interval {a} to {b}')
        if (a not in previous or b not in previous) and abs(y / x - 1) > move:
            raise ValueError(f'{key} review exceptional move on {b}')
    print(f'{key} {len(ordered)} observations, last {ordered[-1][0]}')
    return dict(ordered)


def main(*, fx_only=False, skip_fx=False, only=None):
    snapshot = json.loads(SNAP.read_text())
    old = snapshot['prices']
    if set(old) != set(FEEDS):
        raise ValueError('Wrong asset set. Restore the verified snapshot from Git.')
    data = {}
    for key, (code, *_) in FEEDS.items():
        print(f'Checking {key}', flush=True)
        previous = series(old[key])
        if (only and key not in only) or (fx_only and key != 'CNY') or (skip_fx and key == 'CNY'):
            data[key] = previous
            continue
        if fx_only:
            fresh = board_cny()
            if {d for d in previous if d >= '2000-01-01'} - fresh.keys():
                raise ValueError('Incomplete H.10 history')
        else:
            fresh = fred(code) if code else gold(previous)
        data[key] = merge(key, previous, fresh, board=fx_only)
        if key == 'CNY' and (fx_only or data[key] != previous):
            verify_cny(data[key])
    # Both US indexes use the same sessions. One release can lag at the tail.
    ndx, spx = data['NDX'], data['SPX']
    first, last = max(min(ndx), min(spx)), min(max(ndx), max(spx))
    missing = sorted(d for d in ndx.keys() ^ spx.keys() if first <= d <= last)
    if missing:
        raise ValueError(f'Index session mismatch on {missing[0]}')
    h10 = snapshot.get('h10Through')
    if fx_only or data['CNY'] != dict(old['CNY']):
        h10 = max(data['CNY'])
    changed = any(data[key] != dict(old[key]) for key in FEEDS)
    if not changed and h10 == snapshot.get('h10Through'):
        print('No changes. Keeping the original snapshot and timestamp.')
        return
    # The time and all four series are committed in a single atomic replacement.
    stamp = datetime.now(timezone.utc).isoformat(timespec='seconds').replace('+00:00', 'Z')
    # Certification alone must not change the price snapshot time.
    if not changed:
        stamp = snapshot['updatedAt']
    verified = (',"h10Through":"' + h10 + '"') if h10 else ''
    times = snapshot.get("collected", {})
    for key, rows in data.items():
        if rows != dict(old[key]):
            times["prices." + key] = stamp
    if times:
        verified += ',"collected":' + json.dumps(times, separators=(',', ':'))
    with NamedTemporaryFile('w', dir=SNAP.parent, suffix='.tmp', delete=False) as tmp:
        tmp.write('{"updatedAt":"' + stamp + '"' + verified + ',"prices":{\n')
        for index, (key, rows) in enumerate(data.items()):
            if index:
                tmp.write(',\n')
            tmp.write(f'"{key}":[\n')
            tmp.write(',\n'.join(json.dumps(r, separators=(',', ':')) for r in rows.items()))
            tmp.write('\n]')
        tmp.write('\n}}\n')
    os.replace(tmp.name, SNAP)


if __name__ == '__main__':
    main()
