"""Feature engineering shared by training and (mirrored in JS) by the API.

server/src/ml/features.js MUST match this file; `npm test` in /server checks
it against fixtures written by train.py.

All windows are rolling 30-day blocks ending on `as_of`, so a half-finished
calendar month never looks like a drop in spending.
"""
import math
from datetime import date

SCORED_CATEGORIES = ["groceries", "dining", "transport", "utilities", "shopping",
                     "entertainment", "subscriptions", "other"]
DISCRETIONARY = {"dining", "shopping", "entertainment", "subscriptions", "other"}
FEATURE_NAMES = [
    "share_30d", "share_90d", "ratio_to_baseline", "mom_change", "trend",
    "count_30d", "count_ratio", "small_share", "weekend_share", "burst_share",
    "volatility", "expense_to_income", "is_discretionary",
]


def clip(x, lo, hi):
    return max(lo, min(hi, x))


def median(xs):
    s = sorted(xs)
    n = len(s)
    if n == 0:
        return 0.0
    mid = n // 2
    return s[mid] if n % 2 else (s[mid - 1] + s[mid]) / 2


def prepare(transactions):
    """Attach an integer day number to each transaction."""
    return [dict(t, day=date.fromisoformat(t["date"]).toordinal()) for t in transactions]


def category_features(prepared, category, as_of_day):
    """Return (features, stats) for one category, or None if no spend in 90 days."""
    totals, counts = [0.0, 0.0, 0.0], [0, 0, 0]
    all_totals, income = [0.0, 0.0, 0.0], 0.0
    cat_now, amounts_90 = [], []
    for t in prepared:
        age = as_of_day - t["day"]
        if age < 0 or age >= 90:
            continue
        w = age // 30
        if t["type"] == "income":
            income += t["amount"]
            continue
        all_totals[w] += t["amount"]
        amounts_90.append(t["amount"])
        if t["category"] == category:
            totals[w] += t["amount"]
            counts[w] += 1
            if w == 0:
                cat_now.append(t)
    baseline = sum(totals) / 3
    if baseline <= 0:
        return None

    cur, prev, oldest = totals
    n = len(cat_now)
    small_cut = 0.5 * median(amounts_90)
    per_day = {}
    for t in cat_now:
        per_day[t["day"]] = per_day.get(t["day"], 0) + 1
    # ordinal % 7: 5=Friday, 6=Saturday, 0=Sunday
    weekend = sum(t["amount"] for t in cat_now if t["day"] % 7 in (5, 6, 0))
    mean_count = sum(counts) / 3
    variance = sum((x - baseline) ** 2 for x in totals) / 3
    avg_income = income / 3

    feats = {
        "share_30d": cur / all_totals[0] if all_totals[0] > 0 else 0.0,
        "share_90d": sum(totals) / sum(all_totals),
        "ratio_to_baseline": clip(cur / baseline, 0, 3),
        "mom_change": clip((cur - prev) / prev, -1, 3) if prev > 0 else (3.0 if cur > 0 else 0.0),
        "trend": clip((cur - oldest) / baseline, -3, 3),
        "count_30d": float(n),
        "count_ratio": clip(counts[0] / mean_count, 0, 3),
        "small_share": sum(1 for t in cat_now if t["amount"] < small_cut) / n if n else 0.0,
        "weekend_share": weekend / cur if cur > 0 else 0.0,
        "burst_share": sum(c for c in per_day.values() if c > 1) / n if n else 0.0,
        "volatility": clip(math.sqrt(variance) / baseline, 0, 3),
        "expense_to_income": clip(all_totals[0] / avg_income, 0, 3) if avg_income > 0 else 1.0,
        "is_discretionary": 1.0 if category in DISCRETIONARY else 0.0,
    }
    stats = {"current": cur, "previous": prev, "oldest": oldest, "baseline": baseline,
             "count": n, "share": feats["share_30d"]}
    return feats, stats
