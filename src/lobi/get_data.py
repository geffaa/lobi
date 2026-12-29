"""Download the two public datasets into data/raw.

    python -m lobi.get_data
"""

from pathlib import Path
from urllib.request import urlopen

RAW = Path(__file__).resolve().parents[2] / "data/raw"
HOASA = "https://raw.githubusercontent.com/IndoNLP/indonlu/master/dataset/hoasa_absa-airy"
FILES = {
    "hotels.csv": "https://raw.githubusercontent.com/rfordatascience/tidytuesday/main/data/2020/2020-02-11/hotels.csv",
    "hoasa_train.csv": f"{HOASA}/train_preprocess.csv",
    "hoasa_valid.csv": f"{HOASA}/valid_preprocess.csv",
    "hoasa_test.csv": f"{HOASA}/test_preprocess.csv",
}


def main(target: Path = RAW) -> None:
    target.mkdir(parents=True, exist_ok=True)
    for name, url in FILES.items():
        with urlopen(url, timeout=60) as response:
            (target / name).write_bytes(response.read())
        print(name)


if __name__ == "__main__":
    main()
