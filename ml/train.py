"""Train, evaluate and export the overspend model.

    python generate_data.py && python clean_data.py && python train.py

Target: will a category's spend in the NEXT 30 days exceed 1.15x the user's
trailing 90-day monthly average for it?
"""
import json
from datetime import date, datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (average_precision_score, brier_score_loss, f1_score,
                             precision_recall_curve, precision_score, recall_score, roc_auc_score)
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from features import FEATURE_NAMES, SCORED_CATEGORIES, category_features, prepare

ROOT = Path(__file__).parent
OVERSPEND_FACTOR = 1.15
SEED = 42


def build_dataset(df, step=30):
    rows = []
    for uid, group in df.groupby("user_id"):
        tx = prepare(group[["date", "type", "amount", "category"]].to_dict("records"))
        first, last = min(t["day"] for t in tx), max(t["day"] for t in tx)
        for as_of in range(first + 89, last - 29, step):
            for cat in SCORED_CATEGORIES:
                result = category_features(tx, cat, as_of)
                if result is None:
                    continue
                feats, stats = result
                future = sum(t["amount"] for t in tx if t["type"] == "expense"
                             and t["category"] == cat and 0 < t["day"] - as_of <= 30)
                rows.append({"user_id": uid, "as_of": as_of, "category": cat, **feats,
                             "label": int(future > OVERSPEND_FACTOR * stats["baseline"])})
    return pd.DataFrame(rows)


def split(data):
    """Unseen users AND later dates for validation/test, to avoid leakage."""
    users = np.random.default_rng(SEED).permutation(data["user_id"].unique())
    a, b = int(0.6 * len(users)), int(0.8 * len(users))
    cutoff = int(np.quantile(data["as_of"].unique(), 0.6))
    train = data[data["user_id"].isin(users[:a]) & (data["as_of"] <= cutoff)]
    later = data["as_of"] > cutoff + 30
    val = data[data["user_id"].isin(users[a:b]) & later]
    test = data[data["user_id"].isin(users[b:]) & later]
    return train, val, test


def candidates():
    return {
        "logistic_regression": make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000, C=1.0)),
        "random_forest": RandomForestClassifier(n_estimators=60, max_depth=7, min_samples_leaf=40,
                                                random_state=SEED, n_jobs=-1),
        "gradient_boosting": GradientBoostingClassifier(n_estimators=100, max_depth=3, learning_rate=0.06,
                                                        subsample=0.8, random_state=SEED),
    }


def evaluate(y, p, threshold):
    pred = p >= threshold
    return {"roc_auc": roc_auc_score(y, p), "pr_auc": average_precision_score(y, p),
            "brier": brier_score_loss(y, p), "precision": precision_score(y, pred, zero_division=0),
            "recall": recall_score(y, pred), "f1": f1_score(y, pred)}


def best_threshold(y, p):
    prec, rec, thr = precision_recall_curve(y, p)
    f1 = 2 * prec * rec / np.clip(prec + rec, 1e-9, None)
    return float(thr[int(np.argmax(f1[:-1]))])


def export_tree(tree, leaf_value):
    t = tree.tree_
    return {"feature": t.feature.tolist(), "threshold": t.threshold.tolist(),
            "left": t.children_left.tolist(), "right": t.children_right.tolist(),
            "value": [leaf_value(v) for v in t.value]}


def export_model(name, model, X_train):
    if name == "logistic_regression":
        scaler, clf = model[0], model[1]
        return {"kind": "logistic", "mean": scaler.mean_.tolist(), "scale": scaler.scale_.tolist(),
                "coef": clf.coef_[0].tolist(), "intercept": float(clf.intercept_[0])}
    if name == "random_forest":
        return {"kind": "forest", "trees": [export_tree(e, lambda v: float(v[0][1] / v[0].sum()))
                                            for e in model.estimators_]}
    raw = model.decision_function(X_train[:1])[0]
    contrib = sum(e[0].predict(X_train[:1].astype(np.float32))[0] for e in model.estimators_)
    return {"kind": "gbm", "init": float(raw - model.learning_rate * contrib),
            "learning_rate": model.learning_rate,
            "trees": [export_tree(e[0], lambda v: float(v[0][0])) for e in model.estimators_]}


def write_fixtures(df, model, path):
    """Python feature values + probabilities, used to verify the JS port."""
    uid = sorted(df["user_id"].unique())[0]
    raw = df[(df["user_id"] == uid) & (df["date"] <= "2025-06-30")][["date", "type", "amount", "category"]]
    tx = raw.to_dict("records")
    as_of = "2025-06-30"
    expected = {}
    for cat in SCORED_CATEGORIES:
        result = category_features(prepare(tx), cat, date.fromisoformat(as_of).toordinal())
        if result:
            x = np.array([[result[0][f] for f in FEATURE_NAMES]])
            expected[cat] = {"features": result[0], "probability": float(model.predict_proba(x)[0, 1])}
    path.write_text(json.dumps({"as_of": as_of, "transactions": tx, "expected": expected}))


def run(verbose=True):
    df = pd.read_csv(ROOT / "data" / "transactions_clean.csv.gz")
    data = build_dataset(df)
    train, val, test = split(data)
    X = lambda d: d[FEATURE_NAMES].to_numpy()

    results, fitted = {}, {}
    for name, model in candidates().items():
        model.fit(X(train), train["label"])
        fitted[name] = model
        p = model.predict_proba(X(val))[:, 1]
        results[name] = evaluate(val["label"], p, best_threshold(val["label"], p))

    best = max(results, key=lambda n: results[n]["pr_auc"])
    model = fitted[best]
    threshold = best_threshold(val["label"], model.predict_proba(X(val))[:, 1])
    test_p = model.predict_proba(X(test))[:, 1]
    test_metrics = evaluate(test["label"], test_p, threshold)

    # Baseline a developer might write without ML: "already above usual => will overspend"
    rule = (test["ratio_to_baseline"] > OVERSPEND_FACTOR).astype(float)
    baseline = evaluate(test["label"], rule.to_numpy(), 0.5)

    metrics = {"selected_model": best, "threshold": threshold,
               "rows": {"train": len(train), "val": len(val), "test": len(test)},
               "positive_rate_test": float(test["label"].mean()),
               "validation": results, "test": test_metrics, "rule_baseline_test": baseline}

    exported = export_model(best, model, X(train))
    exported.update({"feature_names": FEATURE_NAMES, "threshold": threshold,
                     "scored_categories": SCORED_CATEGORIES,
                     "trained_at": datetime.now(timezone.utc).date().isoformat(),
                     "sklearn_version": sklearn.__version__, "test_metrics": test_metrics,
                     "data": "synthetic"})
    out = ROOT / "model"
    out.mkdir(exist_ok=True)
    joblib.dump({"model": model, "features": FEATURE_NAMES, "threshold": threshold}, out / "savings_model.joblib", compress=3)
    text = json.dumps(exported, separators=(",", ":"))
    (out / "savings_model.json").write_text(text)
    server = ROOT.parent / "server"
    (server / "model" / "savings_model.json").write_text(text)
    write_fixtures(df, model, server / "test" / "parity_fixtures.json")
    (out / "metrics.json").write_text(json.dumps(metrics, indent=2))
    if verbose:
        print(json.dumps(metrics, indent=2))
    return data, (train, val, test), model, metrics


if __name__ == "__main__":
    run()
