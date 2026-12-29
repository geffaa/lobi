"""Fine-tune IndoBERT on HoASA: what a review says about ten parts of a stay.

    python -m lobi.reviews

Each aspect gets two outputs, praise and complaint, so a review can hold both.
"""

import json
import pickle
import random
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import pandas as pd
import torch
from huggingface_hub import hf_hub_download
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import f1_score
from sklearn.multiclass import OneVsRestClassifier
from sklearn.pipeline import make_pipeline, make_union
from torch import nn
from transformers import AutoConfig, AutoModel, AutoTokenizer, get_linear_schedule_with_warmup

ROOT = Path(__file__).resolve().parents[2]
BASE = "indobenchmark/indobert-base-p1"
ASPECTS = {
    "ac": "Air conditioning", "air_panas": "Hot water", "bau": "Smell", "general": "Overall",
    "kebersihan": "Cleanliness", "linen": "Bed and linen", "service": "Service",
    "sunrise_meal": "Breakfast", "tv": "TV", "wifi": "Wi-Fi",
}
MAX_TOKENS = 96


def device() -> str:
    return "mps" if torch.backends.mps.is_available() else "cuda" if torch.cuda.is_available() else "cpu"


def load(split: str) -> tuple[list[str], np.ndarray]:
    df = pd.read_csv(ROOT / f"data/raw/hoasa_{split}.csv")
    y = np.stack([df[list(ASPECTS)].isin(["neg", "neg_pos"]).to_numpy(),
                  df[list(ASPECTS)].isin(["pos", "neg_pos"]).to_numpy()], axis=2)
    return df.review.tolist(), y.reshape(len(df), -1).astype(np.float32)


class TensorsOnly(pickle.Unpickler):
    """IndoBERT ships in the old PyTorch format, which can run code when opened.

    PyTorch cannot load that format safely, so refuse everything except tensors.
    """

    ALLOWED = frozenset({("collections", "OrderedDict"), ("torch", "FloatStorage"), ("torch._utils", "_rebuild_tensor_v2")})

    def find_class(self, module, name):
        if (module, name) not in self.ALLOWED:
            raise pickle.UnpicklingError(f"Blocked {module}.{name} in the weights file")
        return super().find_class(module, name)


def load_tensors(path) -> dict:
    reader = SimpleNamespace(__name__="tensors_only", Unpickler=TensorsOnly, load=lambda f, **kw: TensorsOnly(f, **kw).load())
    return torch.load(path, map_location="cpu", weights_only=False, pickle_module=reader)


def pretrained_encoder() -> nn.Module:
    encoder = AutoModel.from_config(AutoConfig.from_pretrained(BASE))
    weights = load_tensors(hf_hub_download(BASE, "pytorch_model.bin"))
    weights = {k.removeprefix("bert."): v for k, v in weights.items() if not k.startswith("cls.")}
    missing, extra = encoder.load_state_dict(weights, strict=False)
    if missing or set(extra) - {"embeddings.position_ids"}:
        raise ValueError(f"The IndoBERT weights do not fit: missing {missing}, extra {extra}")
    return encoder


class ReviewModel(nn.Module):
    def __init__(self, encoder: nn.Module):
        super().__init__()
        self.encoder = encoder
        self.head = nn.Sequential(nn.Dropout(0.1), nn.Linear(self.encoder.config.hidden_size, 2 * len(ASPECTS)))

    def forward(self, **tokens):
        return self.head(self.encoder(**tokens).last_hidden_state[:, 0])


def classes(p: np.ndarray, cut: float) -> np.ndarray:
    """0 not mentioned, 1 complaint, 2 praise, 3 both: shape (reviews, aspects)."""
    hit = (p > cut).reshape(len(p), -1, 2)
    return hit[..., 0] + 2 * hit[..., 1]


def scores(y: np.ndarray, p: np.ndarray, cut: float) -> dict:
    true, pred, hit = classes(y, 0.5), classes(p, cut), p > cut
    return {
        "macro_f1": round(float(np.mean([f1_score(true[:, a], pred[:, a], average="macro", zero_division=0,
                                                  labels=np.unique(true[:, a])) for a in range(true.shape[1])])), 4),
        "complaint_f1": round(f1_score(y[:, ::2].ravel(), hit[:, ::2].ravel()), 4),
        "praise_f1": round(f1_score(y[:, 1::2].ravel(), hit[:, 1::2].ravel()), 4),
        "aspect_accuracy": round(float((true == pred).mean()), 4),
    }


def best_cut(y, p) -> float:
    cuts = np.arange(0.2, 0.75, 0.05)
    return float(round(cuts[np.argmax([f1_score(y.ravel(), (p > c).ravel()) for c in cuts])], 2))


@torch.no_grad()
def predict(model, tokenizer, texts: list[str], dev: str) -> np.ndarray:
    model.eval()
    out = []
    for i in range(0, len(texts), 64):
        batch = tokenizer(texts[i:i + 64], truncation=True, max_length=MAX_TOKENS, padding=True, return_tensors="pt").to(dev)
        out.append(torch.sigmoid(model(**batch)).float().cpu().numpy())
    return np.concatenate(out)


def baseline(train, valid, test) -> dict:
    model = make_pipeline(
        make_union(TfidfVectorizer(ngram_range=(1, 2), min_df=2, sublinear_tf=True),
                   TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), min_df=3, sublinear_tf=True)),
        OneVsRestClassifier(LogisticRegression(alpha=1 / 8, max_iter=500, class_weight="balanced")),
    ).fit(train[0], train[1])
    return scores(test[1], model.predict_proba(test[0]), best_cut(valid[1], model.predict_proba(valid[0])))


def fine_tune(train, valid, epochs=6, batch=32, lr=3e-5, seed=7):
    random.seed(seed); np.random.seed(seed); torch.manual_seed(seed)
    dev = device()
    tokenizer = AutoTokenizer.from_pretrained(BASE)
    model = ReviewModel(pretrained_encoder()).to(dev)
    steps = epochs * (len(train[0]) // batch + 1)
    optimizer = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=0.01)
    schedule = get_linear_schedule_with_warmup(optimizer, steps // 10, steps)
    # Most aspects are not mentioned, so mentions count for more.
    weight = torch.tensor(np.clip(((1 - train[1]).sum(0) + 1) / (train[1].sum(0) + 1), 1, 8), device=dev).sqrt()
    loss_fn = nn.BCEWithLogitsLoss(pos_weight=weight)
    best, state = -1.0, None
    for epoch in range(epochs):
        model.train()
        order = np.random.permutation(len(train[0]))
        for i in range(0, len(order), batch):
            rows = order[i:i + batch]
            tokens = tokenizer([train[0][j] for j in rows], truncation=True, max_length=MAX_TOKENS,
                               padding=True, return_tensors="pt").to(dev)
            loss = loss_fn(model(**tokens), torch.tensor(train[1][rows], device=dev))
            optimizer.zero_grad()
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            optimizer.step()
            schedule.step()
        p = predict(model, tokenizer, valid[0], dev)
        value = f1_score(valid[1].ravel(), (p > 0.5).ravel())
        print(f"epoch {epoch + 1} loss {loss.item():.3f} valid F1 {value:.4f}", flush=True)
        if value > best:
            best, state = value, {k: v.detach().cpu().clone() for k, v in model.state_dict().items()}
    model.load_state_dict(state)
    return model, tokenizer, dev


def main() -> None:
    train, valid, test = load("train"), load("valid"), load("test")
    report = {"reviews": {"train": len(train[0]), "valid": len(valid[0]), "test": len(test[0])},
              "models": {"TF-IDF with logistic regression": baseline(train, valid, test)}}
    print(report, flush=True)
    model, tokenizer, dev = fine_tune(train, valid)
    cut = best_cut(valid[1], predict(model, tokenizer, valid[0], dev))
    p = predict(model, tokenizer, test[0], dev)
    report["models"]["IndoBERT, fine-tuned"] = scores(test[1], p, cut)
    report["cut"] = cut
    hit = p > cut
    report["complaints_by_aspect"] = {
        label: {"f1": round(f1_score(test[1][:, 2 * a], hit[:, 2 * a], zero_division=0), 3), "examples": int(test[1][:, 2 * a].sum())}
        for a, label in enumerate(ASPECTS.values())
    }
    (ROOT / "models/reviews").mkdir(parents=True, exist_ok=True)
    (ROOT / "reports").mkdir(exist_ok=True)
    torch.save(model.state_dict(), ROOT / "models/reviews/model.pt")
    tokenizer.save_pretrained(ROOT / "models/reviews")
    model.encoder.config.save_pretrained(ROOT / "models/reviews")
    np.save(ROOT / "models/reviews/test_probabilities.npy", p)
    (ROOT / "reports/reviews.json").write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=1))


if __name__ == "__main__":
    main()
