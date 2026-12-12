"""Generate a synthetic personal-finance transaction dataset (with deliberate dirt).

    python generate_data.py                 # writes data/transactions_raw.csv.gz

Each synthetic user has a per-category "habit intensity" that drifts over time
(AR(1) noise plus multi-week "splurge" episodes). That persistence is what makes
next-month overspending partly, but not fully, predictable from history.
The behaviour is ASSUMED, not measured: metrics on this data do not tell you how
the model will perform on real people.
"""
import argparse
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import pandas as pd

# category: (purchases per day, median amount as share of daily income, sigma)
CATEGORIES = {
    "groceries": (0.45, 0.16, 0.45),
    "dining": (0.40, 0.09, 0.60),
    "transport": (0.60, 0.04, 0.40),
    "shopping": (0.12, 0.35, 0.75),
    "entertainment": (0.10, 0.18, 0.65),
    "health": (0.04, 0.22, 0.80),
    "other": (0.08, 0.14, 0.70),
}
MONTHLY = {  # category: (share of monthly income, sigma)
    "rent": (0.25, 0.0),
    "utilities": (0.06, 0.12),
    "subscriptions": (0.025, 0.05),
}
METHODS = ["cash", "card", "bank_transfer", "mobile_wallet"]


def simulate_user(uid, rng, start, days):
    income = float(np.round(rng.lognormal(np.log(60000), 0.45), -2))
    taste = {c: rng.lognormal(0, 0.35) for c in CATEGORIES}
    prone = rng.beta(2, 5)  # how often this user starts a splurge
    level = {c: 0.0 for c in CATEGORIES}
    splurge = {c: 0 for c in CATEGORIES}
    strength = {c: 1.0 for c in CATEGORIES}
    rows = []

    def add(d, kind, amount, cat):
        rows.append((uid, d.isoformat(), kind, round(float(amount), 2), cat,
                     METHODS[rng.integers(len(METHODS))]))

    subs_factor = 1.0
    for i in range(days):
        d = start + timedelta(days=i)
        if d.day == 1:
            add(d, "income", income * rng.normal(1, 0.03), "salary")
            if rng.random() < 0.08:  # a new subscription sticks around
                subs_factor *= rng.uniform(1.15, 1.5)
            for cat, (share, sigma) in MONTHLY.items():
                factor = subs_factor if cat == "subscriptions" else 1.0
                add(d, "expense", income * share * factor * rng.lognormal(0, sigma), cat)
        if rng.random() < 0.004:
            add(d, "income", income * rng.uniform(0.05, 0.3), "freelance")

        for cat, (rate, share, sigma) in CATEGORIES.items():
            if d.weekday() == 0:  # weekly habit update
                level[cat] = 0.82 * level[cat] + rng.normal(0, 0.11)
                if splurge[cat] == 0 and rng.random() < 0.025 * prone * 3:
                    splurge[cat] = int(rng.integers(35, 100))
                    strength[cat] = rng.uniform(1.4, 2.3)
            boost = strength[cat] if splurge[cat] > 0 else 1.0
            splurge[cat] = max(0, splurge[cat] - 1)
            weekend = 1.45 if d.weekday() >= 4 and cat in ("dining", "entertainment", "shopping") else 1.0
            lam = rate * taste[cat] * np.exp(level[cat]) * boost * weekend
            for _ in range(rng.poisson(lam)):
                small = 0.6 if splurge[cat] > 0 and rng.random() < 0.5 else 1.0
                add(d, "expense", income / 30 * share * small * rng.lognormal(0, sigma), cat)
    return rows


def add_dirt(df, rng):
    """Inject the problems real exports have, so cleaning has something to do."""
    df = df.copy()
    n = len(df)
    idx = rng.choice(n, size=int(n * 0.01), replace=False)
    df.loc[idx, "category"] = df.loc[idx, "category"].str.upper() + " "
    idx = rng.choice(n, size=int(n * 0.002), replace=False)
    df.loc[idx, "amount"] = -df.loc[idx, "amount"]
    idx = rng.choice(n, size=int(n * 0.002), replace=False)
    df.loc[idx, "amount"] = np.nan
    dupes = df.sample(frac=0.005, random_state=1)
    return pd.concat([df, dupes], ignore_index=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--users", type=int, default=400)
    ap.add_argument("--days", type=int, default=420)
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()
    rng = np.random.default_rng(args.seed)
    rows = []
    for uid in range(1, args.users + 1):
        rows += simulate_user(uid, rng, date(2025, 1, 1), args.days)
    df = pd.DataFrame(rows, columns=["user_id", "date", "type", "amount", "category", "payment_method"])
    df.insert(0, "txn_id", np.arange(1, len(df) + 1))
    df = add_dirt(df, rng)
    out = Path(__file__).parent / "data" / "transactions_raw.csv.gz"
    df.to_csv(out, index=False, compression={"method": "gzip", "mtime": 0})
    print(f"Wrote {len(df):,} rows for {args.users} users to {out}")


if __name__ == "__main__":
    main()
