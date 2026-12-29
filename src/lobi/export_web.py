"""Write the held-out predictions the web app reads.

    python -m lobi.export_web
"""

import json
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "web/public/data"


def write(name: str, value) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / name).write_text(json.dumps(value, separators=(",", ":"), ensure_ascii=False))


def bookings() -> None:
    nights = pd.read_pickle(ROOT / "models/test_nights.pkl")
    snaps = pd.read_pickle(ROOT / "models/test_snapshots.pkl")
    segments = sorted(snaps.market_segment.unique())
    index = {}
    for (hotel, days), g in nights.groupby(["hotel", "days_to_arrival"]):
        key = f"{hotel.split()[0].lower()}-{days}"
        index[key] = [[r.arrival.strftime("%Y-%m-%d"), r.booked, round(r.expected, 2), round(r.sd, 2), r.lost] for r in g.itertuples()]
        part = snaps[(snaps.hotel == hotel) & (snaps.days_to_arrival == days)].sort_values("p", ascending=False)
        write(f"bookings-{key}.json", {
            date.strftime("%Y-%m-%d"): [
                [round(r.p * 1000), int(r.lead_time), segments.index(r.market_segment),
                 int(r.stays_in_week_nights + r.stays_in_weekend_nights), round(r.adr), int(r.total_of_special_requests), int(r.lost)]
                for r in d.itertuples()
            ] for date, d in part.groupby("arrival")
        })
    write("nights.json", {"segments": segments, "nights": index})


def reviews() -> None:
    from lobi.reviews import ASPECTS, classes, load

    texts, y = load("test")
    p = np.load(ROOT / "models/reviews/test_probabilities.npy")
    report = json.loads((ROOT / "reports/reviews.json").read_text())
    said, truth = classes(p, report["cut"]), classes(y, 0.5)
    write("reviews.json", {
        "aspects": list(ASPECTS.values()),
        "reviews": [{"text": t, "model": said[i].tolist(), "label": truth[i].tolist()} for i, t in enumerate(texts)],
    })
    write("report.json", {"bookings": json.loads((ROOT / "reports/bookings.json").read_text()), "reviews": report})


if __name__ == "__main__":
    bookings()
    reviews()
