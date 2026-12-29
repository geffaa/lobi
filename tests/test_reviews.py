import os
import pickle

import numpy as np
import pytest
import torch

from lobi.reviews import classes, load_tensors


def test_old_format_tensors_load(tmp_path):
    torch.save({"a": torch.arange(3.0)}, tmp_path / "w.bin", _use_new_zipfile_serialization=False)
    assert load_tensors(tmp_path / "w.bin")["a"].tolist() == [0, 1, 2]


class Hostile:
    def __reduce__(self):
        return os.mkdir, ("should-not-exist",)


def test_code_in_weights_is_blocked(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    torch.save({"a": Hostile()}, "w.bin", _use_new_zipfile_serialization=False)
    with pytest.raises(pickle.UnpicklingError, match="Blocked"):
        load_tensors("w.bin")
    assert not (tmp_path / "should-not-exist").exists()


def test_a_topic_can_be_praised_and_criticised():
    p = np.array([[0.9, 0.9, 0.1, 0.8, 0.7, 0.2, 0.1, 0.1]])
    assert classes(p, 0.5).tolist() == [[3, 2, 1, 0]]
