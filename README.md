# Lobi

Lobi helps a hotel answer two questions. How many extra rooms is it safe to sell for a given night? What do guests complain about?

[Try it in your browser](https://lobi-sand.vercel.app). The hosted version is static, so the form for reading your own review only appears when you run the Python service. It opens in Indonesian. Use the ID and EN buttons to switch, or add `?lang=en` to the link.

It has three parts:

- A model that estimates the chance that each booking will be cancelled or not show up.
- A rule that turns those chances into a number of extra rooms, using the cost of an empty room and the cost of turning a guest away.
- An IndoBERT model that reads Indonesian hotel reviews and marks praise and complaints on ten topics, such as cleanliness, Wi-Fi and hot water.

![The rooms page, with the suggested number of extra rooms and one key per booking](docs/rooms.png)

## Results

### Overbooking

Tested on 246 hotel nights from May to August 2017. The models were trained on arrivals up to December 2016.

| Days before arrival | No overbooking | Lobi | Saving per night (95% interval) |
| --- | --- | --- | --- |
| 30 | €543 | €371 | €171 (€151 to €190) |
| 14 | €352 | €259 | €94 (€56 to €128) |
| 7 | €181 | €180 | no reliable saving |
| 3 | €124 | €124 | no reliable saving |
| 1 | €94 | €93 | no reliable saving |

These costs assume that an empty room costs €100 and that turning a guest away costs €250. You can change both in the app.

They also assume that the hotel was full on paper every night and that every extra guest arrives. The dataset does not say how many rooms the hotels have, so real savings would be smaller.

### Predicting lost bookings

| Method | ROC AUC | Brier score | Calibration error |
| --- | --- | --- | --- |
| Past rate by booking channel | 0.701 | 0.0508 | 0.030 |
| Logistic regression | 0.709 | 0.0497 | 0.024 |
| Gradient boosting | 0.749 | 0.0493 | 0.013 |
| Gradient boosting, calibrated | 0.747 | 0.0483 | 0.010 |

The app uses the calibrated version. It ranks bookings slightly worse, but its percentages are closer to what happened, and the overbooking rule depends on those percentages.

### Reading reviews

Trained on 2,283 reviews and tested on 286 others.

| Method | Macro F1 | Complaint F1 | Praise F1 |
| --- | --- | --- | --- |
| TF-IDF with logistic regression | 0.691 | 0.861 | 0.756 |
| IndoBERT, fine-tuned | 0.753 | 0.899 | 0.858 |

The simple method is already good at finding complaints. IndoBERT helps most with praise.

Complaint F1 is above 0.9 for Wi-Fi, air conditioning, TV, cleanliness, hot water and service. The model missed all five complaints about the stay overall, so do not rely on that topic. Breakfast is weaker too, at 0.82 with 14 examples.

![The reviews page, with complaints and praise for each topic](docs/reviews.png)

## Why the score is not higher

Several columns in this dataset are filled in or corrected after the booking is made. Deposit type and country are examples. A hotel would not have those values when it has to decide.

Lobi leaves out eight such columns. Putting four of them back raises ROC AUC from 0.747 to 0.871, but that score would not hold up in use.

The data is also rebuilt as it looked 30, 14, 7, 3 and 1 days before arrival. A booking that was cancelled 20 days before arrival is in the 30-day view and absent from the 14-day view.

## Limits

- The bookings come from two hotels in Portugal between 2015 and 2017. Another hotel needs its own history.
- About 32,000 rows are exact copies of another row. The data has no booking number, so they may be group bookings or duplicates. They are kept.
- The nightly 80% range held the real number on 90% of nights, so it is a little too wide. I changed how that spread is measured after seeing that an earlier version was far too wide on the test nights. The new value is measured on January to March 2017 only, but the choice of method was not blind to the test period.
- One training run was used for each model.

## Run it

You need [uv](https://docs.astral.sh/uv/) and Node 22 or later.

```sh
uv sync
uv run python -m lobi.get_data         # download both datasets
uv run python -m lobi.train_bookings   # booking model and overbooking test
uv run python -m lobi.reviews          # fine-tune IndoBERT
uv run python -m lobi.export_web       # data for the web app

cd web && npm install && npm run build && cd ..
uv run uvicorn lobi.api:app --port 8820
```

Open http://localhost:8820. The web app also works as static files without the Python service. In that case the form for trying your own review is hidden.

The published IndoBERT weights use an old PyTorch format that can run code when opened. `lobi.reviews` reads them with a loader that accepts only tensors.

## Tests

```sh
uv run pytest
uv run ruff check
cd web && npm test
```

The overbooking rule exists in Python and TypeScript. Both are tested against the same 60 cases in `tests/decision_cases.json`.

## Data and model licences

- Bookings: Nuno Antonio, Ana de Almeida and Luis Nunes, [Hotel booking demand datasets](https://doi.org/10.1016/j.dib.2018.11.126), Data in Brief, 2019. CC BY 4.0.
- Reviews: HoASA, by Azhar and others (2019), as distributed in [IndoNLU](https://github.com/IndoNLP/indonlu). The repository's licence file is Apache 2.0, while other catalogues list the dataset as CC BY-SA 4.0.
- Language model: [IndoBERT base p1](https://huggingface.co/indobenchmark/indobert-base-p1). MIT.
- Typeface: Hanken Grotesk. SIL Open Font License.
