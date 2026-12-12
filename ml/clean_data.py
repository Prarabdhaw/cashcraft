"""Clean the raw CSV.  python clean_data.py  ->  data/transactions_clean.csv.gz

To train on your own/public data, produce a CSV with the columns
txn_id,user_id,date,type,amount,category and map categories to those in features.py.
"""
from pathlib import Path

import pandas as pd

DATA = Path(__file__).parent / "data"


def clean(df):
    df = df.drop_duplicates(subset="txn_id").copy()
    df["category"] = df["category"].astype(str).str.strip().str.lower()
    df["type"] = df["type"].str.strip().str.lower()
    df["amount"] = pd.to_numeric(df["amount"], errors="coerce").abs()
    df["date"] = pd.to_datetime(df["date"], errors="coerce").dt.strftime("%Y-%m-%d")
    df = df.dropna(subset=["user_id", "date", "amount", "category"])
    df = df[(df["amount"] > 0) & df["type"].isin(["income", "expense"])]
    return df.sort_values(["user_id", "date", "txn_id"]).reset_index(drop=True)


def main():
    raw = pd.read_csv(DATA / "transactions_raw.csv.gz")
    out = clean(raw)
    out.to_csv(DATA / "transactions_clean.csv.gz", index=False, compression={"method": "gzip", "mtime": 0})
    print(f"{len(raw):,} raw rows -> {len(out):,} clean rows")


if __name__ == "__main__":
    main()
