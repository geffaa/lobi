import json
from pathlib import Path

import numpy as np
import pytest

from lobi.overbooking import cost, extra_rooms, spread

CASES = json.loads((Path(__file__).parent / "decision_cases.json").read_text())


@pytest.mark.parametrize("case", CASES)
def test_shared_cases(case):
    assert extra_rooms(case["mean"], case["sd"], case["booked"], case["empty"], case["walk"]) == case["extra"]


def test_rule_is_close_to_the_cheapest_choice():
    rng = np.random.default_rng(1)
    lost = np.clip(np.round(rng.normal(12, 4, 200_000)), 0, None)
    costs = [cost(lost, np.full_like(lost, k), 100, 250).mean() for k in range(25)]
    assert abs(int(np.argmin(costs)) - extra_rooms(12, 4, 100, 100, 250)) <= 1


def test_dearer_walks_never_raise_the_number_of_extra_rooms():
    rooms = [extra_rooms(15, 5, 100, 100, w) for w in range(50, 900, 50)]
    assert rooms == sorted(rooms, reverse=True)


def test_dispersion_widens_the_spread_without_moving_the_mean():
    p = np.full(50, 0.2)
    assert spread(p, 1)[0] == spread(p, 4)[0] == pytest.approx(10)
    assert spread(p, 4)[1] == pytest.approx(2 * spread(p, 1)[1])
