"""How many extra rooms to sell, given an uncertain number of lost bookings."""

import numpy as np
from scipy.stats import norm


def spread(probabilities: np.ndarray, dispersion: float) -> tuple[float, float]:
    """Expected lost bookings and their standard deviation.

    Guests in a group cancel together, so the real spread is wider than for
    independent bookings. `dispersion` scales the variance to match, and is
    measured on the calibration period.
    """
    p = np.asarray(probabilities, dtype=float)
    return float(p.sum()), float(np.sqrt(dispersion * (p * (1 - p)).sum()))


def extra_rooms(mean: float, sd: float, booked: int, empty_cost: float, walk_cost: float) -> int:
    """Rooms to sell beyond capacity: the newsvendor quantile of lost bookings.

    An empty room costs `empty_cost`; turning a guest away costs `walk_cost`.
    """
    if empty_cost <= 0:
        return 0
    quantile = empty_cost / (empty_cost + walk_cost)
    return int(np.clip(np.floor(mean + sd * norm.ppf(quantile)), 0, booked))


def cost(lost: np.ndarray, extra: np.ndarray, empty_cost: float, walk_cost: float) -> np.ndarray:
    """Cost of a night that was full on paper, assuming every extra guest arrives."""
    gap = np.asarray(lost) - np.asarray(extra)
    return np.where(gap >= 0, gap * empty_cost, -gap * walk_cost)
