"""HTTP service: score bookings, suggest extra rooms, read reviews.

    uvicorn lobi.api:app --port 8820
"""

from datetime import date
from functools import lru_cache
from pathlib import Path
from typing import Annotated

import joblib
import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, StringConstraints

from lobi import bookings as bk
from lobi.overbooking import extra_rooms, spread

ROOT = Path(__file__).resolve().parents[2]
BOOKINGS_MODEL = ROOT / "models/bookings.joblib"
REVIEWS_MODEL = ROOT / "models/reviews/model.pt"

app = FastAPI(title="Lobi", version="0.1.0")


class Booking(BaseModel):
    lead_time: int = Field(ge=0, le=800)
    stays_in_weekend_nights: int = Field(0, ge=0)
    stays_in_week_nights: int = Field(1, ge=0)
    adults: int = Field(2, ge=0)
    children: int = Field(0, ge=0)
    babies: int = Field(0, ge=0)
    previous_cancellations: int = Field(0, ge=0)
    previous_bookings_not_canceled: int = Field(0, ge=0)
    adr: float = Field(ge=0)
    total_of_special_requests: int = Field(0, ge=0)
    is_repeated_guest: int = Field(0, ge=0, le=1)
    meal: str = "BB"
    market_segment: str = "Online TA"
    distribution_channel: str = "TA/TO"
    reserved_room_type: str = "A"
    customer_type: str = "Transient"
    agent: str = "none"


class NightRequest(BaseModel):
    hotel: str = Field(pattern="^(City Hotel|Resort Hotel)$")
    arrival: date
    days_to_arrival: int
    bookings: list[Booking] = Field(min_length=1, max_length=1000)
    empty_cost: float = Field(100, gt=0)
    walk_cost: float = Field(250, gt=0)


class ReviewRequest(BaseModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]


@lru_cache
def booking_model():
    return joblib.load(BOOKINGS_MODEL)


@lru_cache
def review_model():
    import json

    import torch
    from transformers import AutoConfig, AutoModel, AutoTokenizer

    from lobi import reviews

    folder = REVIEWS_MODEL.parent
    model = reviews.ReviewModel(AutoModel.from_config(AutoConfig.from_pretrained(folder)))
    model.load_state_dict(torch.load(REVIEWS_MODEL, map_location="cpu", weights_only=True))
    cut = json.loads((ROOT / "reports/reviews.json").read_text())["cut"]
    return model, AutoTokenizer.from_pretrained(folder), cut


@app.get("/api/health")
def health() -> dict:
    return {"bookings": BOOKINGS_MODEL.exists(), "reviews": REVIEWS_MODEL.exists()}


@app.post("/api/nights")
def night(request: NightRequest) -> dict:
    if request.days_to_arrival not in bk.HORIZONS:
        raise HTTPException(422, f"days_to_arrival must be one of {list(bk.HORIZONS)}")
    if not BOOKINGS_MODEL.exists():
        raise HTTPException(503, "Train the booking model first: python -m lobi.train_bookings")
    saved = booking_model()
    frame = pd.DataFrame([b.model_dump() for b in request.bookings]).assign(
        hotel=request.hotel, days_to_arrival=request.days_to_arrival,
        arrival_month=request.arrival.month, arrival_weekday=request.arrival.weekday(),
    )
    p = saved["calibrator"].predict(saved["model"].predict_proba(frame[bk.FEATURES])[:, 1])
    mean, sd = spread(p, saved["dispersion"][request.days_to_arrival])
    return {
        "risk": [round(float(v), 4) for v in p],
        "expected_lost": round(mean, 2),
        "spread": round(sd, 2),
        "extra_rooms": extra_rooms(mean, sd, len(p), request.empty_cost, request.walk_cost),
    }


@app.post("/api/reviews")
def review(request: ReviewRequest) -> dict:
    if not REVIEWS_MODEL.exists():
        raise HTTPException(503, "Train the review model first: python -m lobi.reviews")
    from lobi.reviews import ASPECTS, classes, predict

    model, tokenizer, cut = review_model()
    p = predict(model, tokenizer, [request.text], "cpu")
    return {"names": list(ASPECTS.values()), "aspects": classes(p, cut)[0].tolist()}


if (ROOT / "web/dist").exists():
    app.mount("/", StaticFiles(directory=ROOT / "web/dist", html=True), name="web")
