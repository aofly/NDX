"""Daily history, index constituents and indicative quotes have different clocks."""

import csv
import json
import math
import os
import re
import subprocess
import sys
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from . import update as u

DATA = u.SNAP.parent
CN = {
    "CSI300": ("000300", "H00300", 300),
    "A500": ("000510", "000510CNY010", 500),
    "CSI500": ("000905", "H00905", 500),
    "STAR": ("000688", "000688CNY01", 50),
}
BASE = "https://oss-ch.csindex.com.cn/static/html/csindex/public/uploads/"
FRED = "https://fred.stlouisfed.org/graph/fredgraph.csv?id="
BEIJING = ZoneInfo("Asia/Shanghai")
NOW = datetime.now(BEIJING)
CLOSE = (NOW.date() - timedelta(days=int(NOW.hour < 17))).isoformat()


def iso(s):
    return date.fromisoformat(s).isoformat()


def save(name, data):
    path = DATA / (name + ".json")
    if path.exists() and json.loads(path.read_text()) == data:
        print(name, "unchanged")
        return
    tmp = path.with_suffix(".tmp")
    tmp.write_text(
        json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False).replace(
            "],[", "],\n["
        )
        + "\n"
    )
    os.replace(tmp, path)
    print(name, "validated and saved")


def combine(old, new, cutoff, minimum, max_age=9, max_move=0.25, protect=True):
    """Append or accept minor recent corrections. Never discard the existing history."""
    if list(new) != sorted(new) or len(new) < minimum or not new:
        raise ValueError("Incomplete series")
    last = max(new)
    if last > cutoff or (date.fromisoformat(cutoff) - date.fromisoformat(last)).days > max_age:
        raise ValueError(f"Out of date series ending {last}")
    merged = dict(old)
    end = max(merged, default="")
    guard = (date.fromisoformat(end) - timedelta(days=7)).isoformat() if end else ""
    if end and (last < end or end not in new or any(d >= guard and d not in new for d in merged)):
        raise ValueError(f"Missing overlap at {end}")
    for d, p in new.items():
        if (
            (max_age < 30 and date.fromisoformat(d).weekday() >= 5)
            or iso(d) != d
            or d > cutoff
            or not math.isfinite(p)
            or p <= 0
        ):
            raise ValueError(f"Invalid price {d} {p}")
        if d <= end and merged.get(d) != p:
            if protect and (d < guard or d not in merged or abs(p / merged[d] - 1) > 0.005):
                raise ValueError(f"Check archived value at {d}")
        merged[d] = p
    ordered = sorted(merged.items())
    for (a, p), (b, q) in zip(ordered, ordered[1:]):
        if (
            end
            and b > end
            and (
                abs(q / p - 1) > max_move
                or (date.fromisoformat(b) - date.fromisoformat(a)).days > (16 if max_age < 30 else 65)
            )
        ):
            raise ValueError(f"Check gap or move at {b}")
    return [list(r) for r in ordered]


def csi(code, start, pe=None):
    url = (
        "https://www.csindex.com.cn/csindex-home/perf/index-perf?indexCode="
        + code
        + "&startDate="
        + start.replace("-", "")
        + "&endDate="
        + CLOSE.replace("-", "")
    )
    out = {}
    for r in json.loads(u.fetch(url))["data"]:
        d = iso(r["tradeDate"])
        # CSI may carry the preceding close into the requested start date or a holiday.
        if (d <= start and start != "2004-12-31") or d == "2018-06-18":
            continue
        if code.startswith("000688") and d < "2019-12-31":
            continue
        if r["indexCode"] != code or d in out or date.fromisoformat(d).weekday() > 4:
            raise ValueError(f"Invalid CSI row {code} {d}")
        out[d] = r["close"]
        if pe is not None and r.get("peg") is not None:
            pe[d] = float(r["peg"])
    return out


def macro(code):
    rows = csv.reader(u.fetch(FRED + code).splitlines())
    if next(rows) != ["observation_date", code]:
        raise ValueError("CPI format changed")
    return {d: float(v) for d, v in rows if v not in ("", ".") and d <= u.END}


def research():
    old = json.loads((DATA / "research.json").read_text())
    data = {"prices": {}, "total": {}, "cpi": {}, "shiller": [], "pe": {}}
    for k, (code, tr, _) in CN.items():
        for group, ticker in [("prices", code), ("total", tr)]:
            prev = old[group][k]
            start = prev[-40][0]
            ratios = {}
            fresh = csi(ticker, start, ratios)
            if group == "prices":
                data["pe"][k] = combine(old["pe"][k], ratios, CLOSE, 20, 16, 0.40)
            data[group][k] = combine(prev, fresh, CLOSE, 25, 16)
        if [r[0] for r in data["prices"][k]] != [r[0] for r in data["total"][k]]:
            raise ValueError(f"{k} total return calendar differs")
    cal = {r[0] for r in data["prices"]["CSI300"]}
    for k in CN:
        if {d for d, p in data["prices"][k]} != {d for d in cal if d >= data["prices"][k][0][0]}:
            raise ValueError(k + " calendar mismatch")
    feed = u.fetch(
        "https://stock2.finance.sina.com.cn/futures/api/jsonp.php/var%20_SI=/GlobalFuturesService.getGlobalFuturesDailyKLine?symbol=XAG"
    )
    rows = json.loads(feed[feed.index("([") + 1 : feed.rindex("])") + 1])
    silver = u.series((r["date"], float(r["close"])) for r in rows if r["date"] <= u.END)
    data["prices"]["SILVER"] = combine(old["prices"]["SILVER"], silver, u.END, 4800)
    data["total"]["NDX"] = combine(old["total"]["NDX"], u.fred("NASDAQXNDX"), u.END, 6500)
    sp = old["total"]["SPX"]
    start = int(datetime.fromisoformat(sp[-40][0]).replace(tzinfo=timezone.utc).timestamp())
    end = int(datetime.now(timezone.utc).timestamp())
    res = json.loads(
        u.fetch(
            f"https://query1.finance.yahoo.com/v8/finance/chart/%5ESP500TR?period1={start}&period2={end}&interval=1d"
        )
    )["chart"]["result"][0]
    if res["meta"]["symbol"] != "^SP500TR" or res["meta"]["dataGranularity"] != "1d":
        raise ValueError("Unexpected SP500TR")
    quotes = zip(res["timestamp"], res["indicators"]["quote"][0]["close"], strict=True)
    rows = [
        (datetime.fromtimestamp(t, timezone.utc).date().isoformat(), round(p, 2)) for t, p in quotes if p
    ]
    data["total"]["SPX"] = combine(sp, u.series(r for r in rows if r[0] <= u.END), u.END, 25)
    for currency in ["USD", "CNY"]:
        prev = old["cpi"][currency]
        if currency == "USD":
            data["cpi"][currency] = combine(prev, macro("CPIAUCNS"), u.END, 1300, 95)
        else:
            # The archived OECD series stopped in April 2025. Chain the BIS CPI at that month.
            source = u.fetch("https://stats.bis.org/api/v1/data/WS_LONG_CPI/M.CN.628?format=csv")
            raw = {
                r["TIME_PERIOD"] + "-01": float(r["OBS_VALUE"])
                for r in csv.DictReader(source.splitlines())
                if r["REF_AREA"] == "CN" and r["UNIT_MEASURE"] == "628"
            }
            base = "2025-04-01"
            scale = dict(prev)[base] / raw[base]
            fresh = {d: round(p * scale, 8) for d, p in raw.items() if d > base}
            fresh = {base: dict(prev)[base], **fresh}
            data["cpi"][currency] = combine(prev, fresh, u.END, 12, 125)
    rows = list(csv.DictReader(u.fetch("https://datahub.io/core/s-and-p-500/r/data.csv").splitlines()))
    sh = {d: [p, div, eps, cape] for d, p, div, eps, cape in old["shiller"]}
    for row in rows:
        d = iso(row["Date"])
        if d < "1928-01-01" or d[:7] >= u.TODAY.isoformat()[:7]:
            continue
        if not old["shiller"] or d >= old["shiller"][-6][0]:
            values = [
                float(row[k]) if row[k] else None for k in ["SP500", "Dividend", "Earnings", "PE10"]
            ]
            if (
                not values[0]
                or not values[3]
                or any(v is not None and not math.isfinite(v) for v in values)
            ):
                raise ValueError("Invalid Shiller data")
            sh[d] = [v if v is not None else prev for v, prev in zip(values, sh.get(d, [None] * 4))]
    if len(rows) < 1000 or (u.TODAY - date.fromisoformat(max(sh))).days > 105:
        raise ValueError("Incomplete Shiller data")
    data["shiller"] = [[d, *v] for d, v in sorted(sh.items())]
    save("research", data)


def qt(codes):
    raw = u.download("https://qt.gtimg.cn/q=" + ",".join(codes)).decode("gb18030")
    return {line.split("=")[0][2:]: line.split("~") for line in raw.splitlines() if "~" in line}


def latest():
    tickers = dict(NDX="usNDX", SPX="usINX", **{k: "sh" + v[0] for k, v in CN.items()})
    quotes = qt(list(tickers.values()) + ["fxsUSDCNY", "fxsXAGUSD", "fxsXAUUSD"])
    out = {}
    for k, ticker in tickers.items():
        r = quotes[ticker]
        fmt = "%Y%m%d%H%M%S" if k in CN else "%Y-%m-%d %H:%M:%S"
        tz = BEIJING if k in CN else ZoneInfo("America/New_York")
        t = datetime.strptime(r[30], fmt).replace(tzinfo=tz)
        out[k] = [t.astimezone(BEIJING).isoformat(), float(r[3]), float(r[4])]
    raw = u.download(
        "https://hq.sinajs.cn/list=hf_XAG,hf_XAU,fx_susdcny", {"Referer": "https://finance.sina.com.cn/"}
    ).decode("gb18030")
    for key, symbol in [("SILVER", "hf_XAG"), ("GOLD", "hf_XAU"), ("CNY", "fx_susdcny")]:
        r = raw.split(symbol + '="')[1].split('"')[0].split(",")
        stamp, value, prev = (
            (r[-1] + " " + r[0], r[1], r[3]) if key == "CNY" else (r[12] + " " + r[6], r[0], r[7])
        )
        out[key] = [
            datetime.fromisoformat(stamp).replace(tzinfo=BEIJING).isoformat(),
            float(value),
            float(prev),
        ]
    old = json.loads((DATA / "latest.json").read_text()) if (DATA / "latest.json").exists() else {}
    for key, (stamp, p, q) in out.items():
        age = NOW - datetime.fromisoformat(stamp)
        if not (
            0 < p < 1e7
            and 0 < q < 1e7
            and abs(p / q - 1) < 0.30
            and -timedelta(minutes=5) <= age < timedelta(days=16)
        ):
            raise ValueError(f"Invalid quote {key}")
        if (
            key in old
            and abs(p / old[key][1] - 1) > 0.4
            and (NOW - datetime.fromisoformat(old[key][0])).days < 3
        ):
            raise ValueError(f"Unexpected quote change {key}")
        if key in old and stamp < old[key][0]:
            raise ValueError(f"Quote went backwards {key}")
    save("latest", out)


def sheet(code, kind):
    import xlrd

    url = f"{BASE}file/autofile/{kind}/{code}{kind}.xls"
    tab = xlrd.open_workbook(file_contents=u.download(url)).sheet_by_index(0)
    rows = [tab.row_values(i) for i in range(1, tab.nrows)]
    if not rows or any(r[1] != code for r in rows):
        raise ValueError(f"Unexpected {code} spreadsheet")
    return rows


def industries():
    # Industry sub-index membership is a classification proxy, not a licensed GICS feed.
    labels = [
        "能源",
        "材料",
        "工业",
        "可选消费",
        "主要消费",
        "医药卫生",
        "金融地产",
        "信息技术",
        "通信",
        "公用事业",
    ]
    sectors = {}
    for first, count in [(986, 10), (928, 9)]:
        for i in range(count):
            for r in sheet(f"000{first + i}", "cons"):
                sectors[r[4]] = labels[i]
    # Uncovered issuers, grouped by principal business. Unknown additions stay unclassified.
    for sector, codes in {
        "金融地产": "000069 600007",
        "主要消费": "000998",
        "材料": "002176",
        "信息技术": "002456 688795 688802 688820 688825",
        "通信": "002544",
        "公用事业": "002911 600635",
        "工业": "600475 600515",
    }.items():
        for code in codes.split():
            sectors.setdefault(code, sector)
    return sectors


def chinese_members(prev):
    lists = {key: sheet(code, "cons") for key, (code, _, _) in CN.items()}
    symbols = sorted(
        {("sh" if r[4][0] == "6" else "sz") + r[4] for rows in lists.values() for r in rows}
    )
    quotes = {}
    for i in range(0, len(symbols), 80):
        quotes.update(qt(symbols[i : i + 80]))
    quotes = {r[2]: r for r in quotes.values()}
    sector = industries()
    result = {}
    for key, (code, _, n) in CN.items():
        rows = lists[key]
        weights = sheet(code, "closeweight")
        w = {r[4]: float(r[9]) for r in weights}
        if len(w) != n or abs(sum(w.values()) - 100) > 1:
            raise ValueError(f"{key} invalid weights")
        members = []
        for r in rows:
            symbol = r[4]
            q = quotes[symbol]
            cap, circ = float(q[45]), float(q[44])
            members.append(
                [
                    symbol,
                    r[5],
                    sector.get(symbol, "未分类"),
                    w.get(symbol),
                    float(q[3]),
                    float(q[32]),
                    cap,
                    circ,
                    iso(q[30][:8]),
                ]
            )
        indicators = {d: [pe, dy] for d, pe, dy in prev.get(key, {}).get("valuation", [])}
        for r in sheet(code, "indicator"):
            if float(r[6]) <= 0 or not 0 <= float(r[8]) <= 20:
                raise ValueError(f"{code} invalid valuation")
            indicators[iso(r[0])] = [float(r[6]), float(r[8])]
        pdf = u.download(f"{BASE}indices/detail/files/zh_CN/{code}factsheet.pdf")
        text = subprocess.run(
            ["pdftotext", "-layout", "-", "-"], input=pdf, capture_output=True, check=True
        ).stdout.decode()
        day = re.search(r"(\d{4})年(\d+)月(\d+)日", text)
        pb = float(re.search(r"市净率\s+([\d.]+)", text)[1])
        result[key] = dict(
            date=iso(rows[0][0]),
            weightDate=iso(weights[0][0]),
            members=members,
            published=[[r[4], r[5], w[r[4]]] for r in weights],
            pb=[date(*map(int, day.groups())).isoformat(), pb],
            valuation=[[d, *v] for d, v in sorted(indicators.items())],
        )
    return result


def us_members():
    from lxml import html

    labels = dict(
        zip(
            [
                "Technology",
                "Health Care",
                "Finance",
                "Consumer Discretionary",
                "Consumer Staples",
                "Basic Materials",
                "Industrials",
                "Energy",
                "Utilities",
                "Real Estate",
                "Telecommunications",
                "Miscellaneous",
            ],
            [
                "信息技术",
                "医药卫生",
                "金融",
                "可选消费",
                "主要消费",
                "材料",
                "工业",
                "能源",
                "公用事业",
                "房地产",
                "通信",
                "其他",
            ],
        )
    )
    feed = json.loads(
        u.fetch(
            "https://api.nasdaq.com/api/screener/stocks?tableonly=true&limit=0&offset=0&download=true"
        )
    )
    stocks = {r["symbol"].replace("/", "."): r for r in feed["data"]["rows"]}
    nas = json.loads(u.fetch("https://api.nasdaq.com/api/quote/list-type/nasdaq100"))["data"]
    ndx = {r["symbol"]: r for r in nas["data"]["rows"]}
    stamp = datetime.strptime(nas["date"], "%b %d, %Y").date().isoformat()
    out = {}

    def number(v):
        return float(v.strip("$%+<> ").replace(",", ""))

    for key, slug in [("NDX", "nasdaq-100"), ("SPX", "sp-500")]:
        doc = html.fromstring(u.fetch(f"https://stockanalysis.com/list/{slug}-stocks/"))
        members = []
        for row in doc.xpath("//tbody/tr"):
            _, symbol, name, w, p, change, cap = (td.text_content().strip() for td in row.xpath("td"))
            q = stocks[symbol]
            if key == "NDX" and symbol not in ndx:
                raise ValueError(f"Nasdaq constituents disagree on {symbol}")
            size = number(q["marketCap"] or "0") / 1e8
            if size <= 0:
                size = number(cap[:-1]) * {"T": 1e4, "B": 10, "M": 0.01}[cap[-1]]
            members.append(
                [
                    symbol,
                    name,
                    labels.get(q["sector"], {"BRK.B": "金融", "BF.B": "主要消费"}.get(symbol, "未分类")),
                    number(w),
                    number(p),
                    number(change),
                    round(size, 2),
                    None,
                    NOW.date().isoformat(),
                ]
            )
        if key == "NDX" and len(members) != len(ndx):
            raise ValueError("Nasdaq constituent count changed")
        out[key] = dict(
            date=NOW.date().isoformat(),
            weightDate=NOW.date().isoformat(),
            nasdaqDate=stamp,
            members=members,
        )
    return out


def members(region):
    path = DATA / "members.json"
    old = json.loads(path.read_text()) if path.exists() else {}
    data = dict(old)
    for k, block in (chinese_members(old) if region == "cn" else us_members()).items():
        rows = block["members"]
        n = CN[k][2] if k in CN else (100 if k == "NDX" else 500)
        if len(set(r[0] for r in rows)) != len(rows) or not n <= len(rows) <= n + (0 if k in CN else 10):
            raise ValueError(f"{k} incomplete constituent list")
        if k in CN and (len(block["published"]) != n or any(not r[2] > 0 for r in block["published"])):
            raise ValueError(f"{k} malformed published weight table")
        if not 75 < sum(r[3] or 0 for r in rows) < 102:
            raise ValueError(f"{k} weight coverage too low")
        if any(not (r[4] > 0 and -60 < r[5] < 100 and r[6] > 0 and 0 <= (r[3] or 0) < 35) for r in rows):
            raise ValueError(f"{k} anomalous constituent quote")
        if (
            block["date"] < old.get(k, {}).get("date", "")
            or (NOW.date() - date.fromisoformat(max(r[8] for r in rows))).days > 16
        ):
            raise ValueError(f"{k} stale snapshot")
        if k in old:
            known = old[k]
            prior = {r[0]: r[8] for r in known["members"]}
            if block["weightDate"] < known["weightDate"] or any(
                r[8] < prior.get(r[0], "") for r in rows
            ):
                raise ValueError(f"{k} constituent feed went backwards")
        print(k, len(rows), "securities", sum(r[3] is not None for r in rows), "weights")
        data[k] = block
    save("members", data)


if __name__ == "__main__":
    mode = sys.argv[1] if len(sys.argv) > 1 else "daily"
    if mode == "latest":
        latest()
    elif mode == "fx":
        u.main(fx_only=True)
    elif mode == "daily":
        u.main()
    elif mode == "research":
        research()
    elif mode in ("cn", "us"):
        members(mode)
    else:
        raise SystemExit("Expected fx, daily, research, cn, us or latest")
