import pandas as pd
import pytest

from lobi import bookings as bk


def frame(**changes) -> pd.DataFrame:
    row = {
        "arrival": pd.Timestamp("2017-07-20"), "settled": pd.Timestamp("2017-07-22"),
        "reservation_status": "Check-Out", "is_canceled": 0, "lead_time": 40,
    }
    return pd.DataFrame([row | changes])


def test_booking_made_after_the_snapshot_is_not_on_the_books():
    assert bk.snapshot(frame(lead_time=6), 7).empty
    assert len(bk.snapshot(frame(lead_time=7), 7)) == 1


@pytest.mark.parametrize(("cancelled_on", "visible"), [("2017-07-12", False), ("2017-07-13", False), ("2017-07-14", True)])
def test_cancelled_booking_leaves_the_books_on_its_cancellation_day(cancelled_on, visible):
    df = frame(reservation_status="Canceled", is_canceled=1, settled=pd.Timestamp(cancelled_on))
    snap = bk.snapshot(df, 7)  # seen on 13 July
    assert len(snap) == int(visible)
    if visible:
        assert snap.lost.item() == 1


def test_no_show_stays_on_the_books_and_counts_as_lost():
    df = frame(reservation_status="No-Show", is_canceled=1, settled=pd.Timestamp("2017-07-20"))
    assert bk.snapshot(df, 1).lost.item() == 1


def test_no_leaky_column_is_a_feature():
    assert not set(bk.LEAKY) & set(bk.FEATURES)


def test_test_snapshots_start_after_every_calibration_outcome():
    dates = pd.date_range("2015-07-01", "2017-08-31")
    parts = bk.split(pd.DataFrame({"arrival": dates}))
    first_test_view = parts["test"].arrival.min() - pd.Timedelta(days=max(bk.HORIZONS))
    assert parts["train"].arrival.max() < parts["calibration"].arrival.min()
    assert parts["calibration"].arrival.max() < first_test_view
