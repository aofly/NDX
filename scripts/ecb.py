"""ECB reference rates. Keep the calculated cross separate from Fed H.10."""
from datetime import datetime, timezone
import json
import math
from xml.etree import ElementTree

from . import update
from . import market

BASE = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-"


def rates(xml):
    out = {}
    for row in ElementTree.fromstring(xml).findall(".//{*}Cube[@time]"):
        day = market.iso(row.attrib["time"])
        if day in out:
            raise ValueError("Duplicate ECB observation")
        values = {}
        for node in row:
            code = node.attrib["currency"]
            if code not in ("USD", "CNY"):
                continue
            value = float(node.attrib["rate"])
            if code in values or not math.isfinite(value) or value <= 0:
                raise ValueError("Invalid ECB currency")
            values[code] = value
        cross = values["CNY"] / values["USD"]
        if not 3 < cross < 12:
            raise ValueError("Check ECB units")
        out[day] = round(cross, 8)
    return dict(sorted(out.items()))


def main():
    path = market.DATA / "ecb.json"
    old = json.loads(path.read_text())["rates"] if path.exists() else []
    fresh = rates(update.download(BASE + "hist-90d.xml"))
    daily = rates(update.download(BASE + "daily.xml"))
    if len(daily) != 1 or not fresh or daily != {max(fresh): fresh[max(fresh)]}:
        raise ValueError("ECB publications disagree")
    rows = market.combine(old, fresh, update.TODAY.isoformat(), 45, 7, 0.04)
    for (a, x), (b, y) in zip(rows, rows[1:]):
        if abs(y / x - 1) > 0.04:
            raise ValueError(f"Check ECB move {a} to {b}")
    history = json.loads(update.SNAP.read_text())["prices"]["CNY"]
    overlap = [(p, fresh[d]) for d, p in history if d in fresh]
    if len(overlap) < 5 or any(abs(x / y - 1) > .025 for x, y in overlap[-5:]):
        raise ValueError("Check against recent overlapping H.10 observations")
    if old != rows:
        market.save("ecb", {"rates": rows, "collected": datetime.now(timezone.utc).isoformat(timespec="seconds")})
    print("ECB CNY per USD through", rows[-1])


if __name__ == "__main__":
    main()
