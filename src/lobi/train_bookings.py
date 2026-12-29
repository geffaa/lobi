"""Train, calibrate and test the cancellation model, then write its report.

    python -m lobi.train_bookings
"""

import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.isotonic import IsotonicRegression
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, OrdinalEncoder, StandardScaler

from lobi import bookings as bk
from lobi.overbooking import cost, extra_rooms

ROOT = Path(__file__).resolve().parents[2]
EMPTY_COST, WALK_COST = 100.0, 250.0
Z80 = 1.2816  # half-width of a central 80% normal interval


def boosted(features=bk.FEATURES):
    categorical = [c for c in bk.CATEGORICAL if c in features]
    numeric = [c for c in bk.NUMERIC if c in features]
    encode = ColumnTransformer([
        ("cat", OrdinalEncoder(handle_unknown="use_encoded_value", unknown_value=np.nan,
                               max_categories=60), categorical),
        ("num", "passthrough", numeric),
    ])
    return make_pipeline(encode, HistGradientBoostingClassifier(
        max_iter=300, learning_rate=0.06, max_leaf_nodes=31, min_samples_leaf=80,
        l2_regularization=1.0, categorical_features=list(range(len(categorical))), random_state=7,
    ))


def linear():
    return make_pipeline(ColumnTransformer([
        ("cat", OneHotEncoder(handle_unknown="infrequent_if_exist", min_frequency=100), bk.CATEGORICAL),
        ("num", StandardScaler(), bk.NUMERIC),
    ]), LogisticRegression(max_iter=500))


def calibration_error(y, p, bins=10) -> float:
    edges = np.quantile(p, np.linspace(0, 1, bins + 1)[1:-1])
    group = np.digitize(p, edges)
    return float(sum(abs(y[group == g].mean() - p[group == g].mean()) * (group == g).mean()
                     for g in np.unique(group)))


def scores(y, p) -> dict:
    return {
        "roc_auc": round(roc_auc_score(y, p), 4),
        "pr_auc": round(average_precision_score(y, p), 4),
        "brier": round(brier_score_loss(y, p), 4),
        "calibration_error": round(calibration_error(y, p), 4),
    }


def nights(snap: pd.DataFrame, p: np.ndarray) -> pd.DataFrame:
    """One row per hotel, arrival date and horizon."""
    frame = snap[["hotel", "arrival", "days_to_arrival", "lost"]].assign(p=p, var=p * (1 - p))
    return frame.groupby(["hotel", "arrival", "days_to_arrival"]).agg(
        booked=("lost", "size"), lost=("lost", "sum"), expected=("p", "sum"), var=("var", "sum"),
    ).reset_index()


def saving_interval(g: pd.DataFrame, draws=2000) -> dict:
    """Saving per night against no overbooking, resampling whole weeks because
    neighbouring nights share guests and events."""
    saved = cost(g.lost, 0 * g.lost, EMPTY_COST, WALK_COST) - cost(g.lost, g.chosen, EMPTY_COST, WALK_COST)
    weeks = [w.to_numpy() for _, w in pd.Series(saved, index=g.arrival.dt.isocalendar().week.to_numpy()).groupby(level=0)]
    rng = np.random.default_rng(7)
    means = [np.concatenate([weeks[i] for i in rng.integers(0, len(weeks), len(weeks))]).mean() for _ in range(draws)]
    low, high = np.quantile(means, [0.025, 0.975])
    return {"mean": round(float(saved.mean()), 1), "low": round(float(low), 1), "high": round(float(high), 1)}


def main() -> None:
    df = bk.load(ROOT / "data/raw/hotels.csv")
    parts = {name: bk.snapshots(part) for name, part in bk.split(df).items()}
    train, calib, test = parts["train"], parts["calibration"], parts["test"]
    y_train, y_calib, y_test = (d.lost.to_numpy() for d in (train, calib, test))

    # Baseline: the past loss rate for the same hotel, horizon and market segment.
    keys = ["hotel", "days_to_arrival", "market_segment"]
    rates = train.groupby(keys).lost.mean().rename("rate")
    base = test.join(rates, on=keys).rate.fillna(y_train.mean()).to_numpy()

    logistic = linear().fit(train[bk.FEATURES], y_train)
    model = boosted().fit(train[bk.FEATURES], y_train)
    raw_calib = model.predict_proba(calib[bk.FEATURES])[:, 1]
    raw_test = model.predict_proba(test[bk.FEATURES])[:, 1]
    calibrator = IsotonicRegression(out_of_bounds="clip", y_min=0.001, y_max=0.999).fit(raw_calib, y_calib)
    p_test = calibrator.predict(raw_test)

    report = {
        "rows": {k: len(v) for k, v in parts.items()},
        "bookings": {k: int(v.booking_id.nunique()) for k, v in parts.items()},
        "loss_rate": {k: round(float(v.lost.mean()), 4) for k, v in parts.items()},
        "models": {
            "Past rate by segment": scores(y_test, base),
            "Logistic regression": scores(y_test, logistic.predict_proba(test[bk.FEATURES])[:, 1]),
            "Gradient boosting": scores(y_test, raw_test),
            "Gradient boosting, calibrated": scores(y_test, p_test),
        },
        "by_horizon": {
            int(h): scores(y_test[m], p_test[m])
            for h in bk.HORIZONS for m in [(test.days_to_arrival == h).to_numpy()]
        },
    }

    # Spread of nightly totals, measured on calibration nights only. The model
    # here is cross-fitted by month so the calibrator never scores its own data.
    crossfit = np.empty(len(calib))
    months = calib.arrival.dt.month.to_numpy()
    for month in np.unique(months):
        held = months == month
        crossfit[held] = IsotonicRegression(out_of_bounds="clip", y_min=0.001, y_max=0.999).fit(
            raw_calib[~held], y_calib[~held]).predict(raw_calib[held])
    night_calib, night_test = nights(calib, crossfit), nights(test, p_test)
    # Matching the central 80% keeps a few very large group cancellations from
    # widening every other night.
    dispersion = {
        int(h): round(float((np.quantile((g.lost - g.expected).abs() / np.sqrt(g["var"]), 0.8) / Z80) ** 2), 3)
        for h, g in night_calib.groupby("days_to_arrival")
    }
    past_share = train.groupby(["hotel", "days_to_arrival"]).lost.mean()

    night_test["sd"] = np.sqrt(night_test["var"] * night_test.days_to_arrival.map(dispersion))
    low, high = night_test.expected - Z80 * night_test.sd, night_test.expected + Z80 * night_test.sd
    inside = night_test.lost.between(low.round(), high.round())
    fixed = [int(np.floor(r.booked * past_share[(r.hotel, r.days_to_arrival)])) for r in night_test.itertuples()]
    chosen = [extra_rooms(r.expected, r.sd, r.booked, EMPTY_COST, WALK_COST) for r in night_test.itertuples()]
    night_test["fixed"], night_test["chosen"] = fixed, chosen
    # A fairer rival than a flat share: same cost rule and its own measured
    # spread, but the mean comes from the past rate instead of the model.
    share = lambda f: f.booked * [past_share[(a, h)] for a, h in zip(f.hotel, f.days_to_arrival)]
    calib_mean = share(night_calib)
    rate_scale = ((night_calib.lost - calib_mean).abs() / np.sqrt(calib_mean)).groupby(night_calib.days_to_arrival).quantile(0.8) / Z80
    test_mean = share(night_test)
    test_sd = np.sqrt(test_mean) * night_test.days_to_arrival.map(rate_scale)
    night_test["past_rate"] = [extra_rooms(m, sd, b, EMPTY_COST, WALK_COST) for m, sd, b in zip(test_mean, test_sd, night_test.booked)]
    policies = {}
    for h, g in night_test.groupby("days_to_arrival"):
        rows = {}
        for name, extra in (("No overbooking", 0 * g.lost), ("Fixed share", g.fixed),
                            ("Past rate with margin", g.past_rate), ("Model", g.chosen)):
            c = cost(g.lost, extra, EMPTY_COST, WALK_COST)
            rows[name] = {
                "cost_per_night": round(float(c.mean()), 1),
                "nights_with_walks": int((extra > g.lost).sum()),
                "guests_walked": int(np.clip(extra - g.lost, 0, None).sum()),
                "rooms_left_empty": int(np.clip(g.lost - extra, 0, None).sum()),
            }
        policies[int(h)] = {"nights": len(g), "saving_vs_none": saving_interval(g), **rows}
    report["nightly"] = {
        "dispersion": dispersion,
        "interval_80_coverage": round(float(inside.mean()), 3),
        "mean_abs_error": {
            int(h): {"model": round(float((g.lost - g.expected).abs().mean()), 2),
                     "fixed_share": round(float((g.lost - g.booked * [past_share[(a, h)] for a in g.hotel]).abs().mean()), 2)}
            for h, g in night_test.groupby("days_to_arrival")
        },
        "costs": {"empty_room": EMPTY_COST, "walked_guest": WALK_COST},
        "policies": policies,
    }

    # What the leaky columns would have added.
    df_leaky = bk.FEATURES + ["deposit_type", "country", "required_car_parking_spaces", "booking_changes"]
    cat = [*bk.CATEGORICAL, "deposit_type", "country"]
    num = [*bk.NUMERIC, "required_car_parking_spaces", "booking_changes"]
    enc = ColumnTransformer([("cat", OrdinalEncoder(handle_unknown="use_encoded_value", unknown_value=np.nan, max_categories=60), cat),
                             ("num", "passthrough", num)])
    leaky = make_pipeline(enc, HistGradientBoostingClassifier(
        max_iter=300, learning_rate=0.06, min_samples_leaf=80, l2_regularization=1.0,
        categorical_features=list(range(len(cat))), random_state=7)).fit(train[df_leaky], y_train)
    report["ablation"] = {
        "with_leaky_columns": scores(y_test, leaky.predict_proba(test[df_leaky])[:, 1]),
        "without_special_requests": scores(y_test, boosted([f for f in bk.FEATURES if f != "total_of_special_requests"])
                                           .fit(train[bk.FEATURES], y_train).predict_proba(test[bk.FEATURES])[:, 1]),
    }

    (ROOT / "models").mkdir(exist_ok=True)
    (ROOT / "reports").mkdir(exist_ok=True)
    joblib.dump({"model": model, "calibrator": calibrator, "dispersion": dispersion}, ROOT / "models/bookings.joblib")
    test.assign(p=p_test).to_pickle(ROOT / "models/test_snapshots.pkl")
    night_test.to_pickle(ROOT / "models/test_nights.pkl")
    (ROOT / "reports/bookings.json").write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=1))


if __name__ == "__main__":
    main()
