import pytest
from fastapi.testclient import TestClient

from lobi.api import BOOKINGS_MODEL, REVIEWS_MODEL, app

client = TestClient(app)
NIGHT = {
    "hotel": "City Hotel", "arrival": "2017-07-14", "days_to_arrival": 30,
    "bookings": [{"lead_time": 200, "adr": 110}] * 40,
}
needs_bookings = pytest.mark.skipif(not BOOKINGS_MODEL.exists(), reason="booking model not trained")
needs_reviews = pytest.mark.skipif(not REVIEWS_MODEL.exists(), reason="review model not trained")


@needs_bookings
def test_night_returns_a_risk_for_every_booking():
    body = client.post("/api/nights", json=NIGHT).json()
    assert len(body["risk"]) == 40
    assert all(0 < r < 1 for r in body["risk"])
    assert body["expected_lost"] == pytest.approx(sum(body["risk"]), abs=0.05)
    assert 0 <= body["extra_rooms"] <= 40


@pytest.mark.parametrize("change", [{"hotel": "Other"}, {"days_to_arrival": 9}, {"bookings": []}, {"arrival": "soon"}, {"walk_cost": 0}])
def test_night_rejects_bad_input(change):
    assert client.post("/api/nights", json=NIGHT | change).status_code == 422


def test_empty_review_is_rejected():
    assert client.post("/api/reviews", json={"text": "   "}).status_code == 422


@needs_reviews
def test_review_finds_a_clear_complaint():
    body = client.post("/api/reviews", json={"text": "wifi lemot sekali dan sering putus"}).json()
    assert body["aspects"][body["names"].index("Wi-Fi")] == 1
