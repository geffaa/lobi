"""Booking snapshots: what the hotel knew h days before arrival.

Each row of the raw data shows a booking after its outcome was settled. To
judge a forecast fairly we rebuild the past: a booking is on the books h days
before arrival if it was made by then and not yet cancelled. The target is
whether it still falls through (cancellation or no-show).
"""

from pathlib import Path

import pandas as pd

HORIZONS = (30, 14, 7, 3, 1)

# Left out on purpose. These are filled in or changed after booking, so for a
# cancelled booking they hold a different kind of value than for a stay.
LEAKY = {
    "reservation_status": "is the outcome",
    "reservation_status_date": "is the outcome date, used only to rebuild snapshots",
    "assigned_room_type": "set at check-in",
    "country": "corrected at check-in, defaults to Portugal before that",
    "required_car_parking_spaces": "never above zero for a cancelled booking",
    "booking_changes": "counts changes up to arrival or cancellation",
    "days_in_waiting_list": "keeps counting after booking",
    "deposit_type": "derived from payments; 99% of 'Non Refund' bookings are cancelled",
}

NUMERIC = [
    "days_to_arrival", "lead_time", "stays_in_weekend_nights", "stays_in_week_nights",
    "adults", "children", "babies", "previous_cancellations",
    "previous_bookings_not_canceled", "adr", "total_of_special_requests",
    "is_repeated_guest", "arrival_month", "arrival_weekday",
]
CATEGORICAL = [
    "hotel", "meal", "market_segment", "distribution_channel",
    "reserved_room_type", "customer_type", "agent",
]
FEATURES = NUMERIC + CATEGORICAL


def load(path: Path) -> pd.DataFrame:
    df = pd.read_csv(path, dtype={"agent": str, "company": str})
    df["arrival"] = pd.to_datetime(
        df.arrival_date_year.astype(str) + "-" + df.arrival_date_month + "-"
        + df.arrival_date_day_of_month.astype(str), format="%Y-%B-%d",
    )
    df["settled"] = pd.to_datetime(df.reservation_status_date)
    df["children"] = df.children.fillna(0)
    df["agent"] = df.agent.fillna("none").replace("NULL", "none")
    for column in ("meal", "market_segment", "distribution_channel", "reserved_room_type", "customer_type"):
        df[column] = df[column].str.strip()
    df["arrival_month"] = df.arrival.dt.month
    df["arrival_weekday"] = df.arrival.dt.weekday
    df["booking_id"] = range(len(df))
    # Rows with no guests are placeholders, not bookings.
    return df[(df.adults + df.children + df.babies) > 0].reset_index(drop=True)


def snapshot(df: pd.DataFrame, days: int) -> pd.DataFrame:
    """Bookings on the books `days` before arrival, with their later outcome."""
    seen_on = df.arrival - pd.to_timedelta(days, unit="D")
    cancelled = df.reservation_status == "Canceled"
    on_books = (df.lead_time >= days) & ~(cancelled & (df.settled <= seen_on))
    out = df[on_books].copy()
    out["days_to_arrival"] = days
    out["lost"] = out.is_canceled.astype(int)
    return out


def snapshots(df: pd.DataFrame, horizons=HORIZONS) -> pd.DataFrame:
    return pd.concat([snapshot(df, h) for h in horizons], ignore_index=True)


def split(df: pd.DataFrame) -> dict[str, pd.DataFrame]:
    """Split by arrival date. April 2017 is dropped so that the earliest test
    snapshot (30 days before 1 May) comes after every calibration outcome."""
    between = lambda a, b: df[(df.arrival >= a) & (df.arrival <= b)]
    return {
        "train": between("2015-07-01", "2016-12-31"),
        "calibration": between("2017-01-01", "2017-03-31"),
        "test": between("2017-05-01", "2017-08-31"),
    }
