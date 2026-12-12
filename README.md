# CashCraft

Personal finance and expense tracker: React (Vite) + Express + MySQL, Google sign-in, and savings suggestions scored by a scikit-learn model.

```
client/   React app (login, dashboard, entry, history, insights)
server/   Express API, db/schema.sql, JSON model, tests
ml/       data generator, cleaning, features, training script, notebook, saved model
render.yaml, client/vercel.json, DEPLOYMENT.md
```

## Run locally

Needs Node 22.12+, MySQL 8 (or MariaDB 10.6+), and a Google OAuth client ID (see DEPLOYMENT.md, step 2).

```sql
CREATE DATABASE finance;
CREATE USER 'finance'@'localhost' IDENTIFIED BY 'change-me';
CREATE USER 'finance'@'127.0.0.1' IDENTIFIED BY 'change-me';
GRANT ALL ON finance.* TO 'finance'@'localhost';
GRANT ALL ON finance.* TO 'finance'@'127.0.0.1';
```

```bash
cd server
cp .env.example .env      # fill in DB password, JWT_SECRET, GOOGLE_CLIENT_ID
npm install
npm run migrate
npm run dev               # http://localhost:4000

cd ../client              # second terminal
cp .env.example .env      # fill in VITE_GOOGLE_CLIENT_ID
npm install
npm run dev               # http://localhost:5173
```

Demo data (sign in once first): `npm run seed -- you@gmail.com` in `server/`. Remove it with `--remove`.

## ML pipeline

```bash
cd ml
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python generate_data.py && python clean_data.py && python train.py
jupyter notebook savings_model.ipynb
```

`train.py` also updates `server/model/savings_model.json` and the test fixtures. Commit both after retraining.

**Target:** will a category's spend in the next 30 days exceed 1.15x its trailing 90-day monthly average?

**Test results** (unseen users, later dates; full detail in `ml/model/metrics.json`):

| | ROC-AUC | PR-AUC | Precision | Recall |
|---|---|---|---|---|
| Random forest (selected) | 0.69 | 0.46 | 0.44 | 0.63 |
| "Already above usual" rule | 0.57 | 0.34 | 0.41 | 0.36 |

Read these honestly: the data is **synthetic**, so they show the pipeline works, not how accurate it is for real people. More than half of flagged categories will not overspend. To use real or public data, save it in the columns described in `ml/clean_data.py`, map its categories to those in `ml/features.py`, and retrain.

**In the app**
- Model mode needs 90+ days of history and 30+ expenses in the last 90 days. Otherwise a rule baseline is used.
- A category is suggested if the model flags it, or if it is more than 25% above its recent level. Each card says which.
- "Estimated savings" is an assumption (a trimmable share per category, or 60% of a recent spike, capped at 50%), not a model prediction. Edit `TRIMMABLE` in `server/src/ml/suggestions.js`.
- Rent, health and education are never suggested for cuts.

## API

All routes except health and sign-in need the session cookie. Non-GET requests need the header `X-Requested-With: fetch`.

| Method and path | Purpose |
|---|---|
| GET `/api/health`, `/api/health/db` | service and database checks |
| POST `/api/auth/google` `{credential}` | sign in |
| GET `/api/auth/me`, POST `/api/auth/logout` | session |
| GET `/api/transactions?from&to&type&category&page` | list |
| POST `/api/transactions`, PUT / DELETE `/api/transactions/:id` | create, edit, delete |
| GET `/api/transactions/meta` | categories and options |
| GET `/api/summary?period=daily|weekly|monthly&date=` | totals, trend, categories |
| GET `/api/insights/savings?as_of=` | suggestions |

## Tests

```bash
cd server
npm test                              # model parity and fallback
TEST_DB_NAME=finance_test npm test    # also API tests; WIPES that database
```

For the API tests, create `finance_test`, grant your user access, and export the `DB_*` variables (the test run does not read `.env`).

## Choices worth knowing
- Weeks start on Sunday (`weekStart` in `server/src/dates.js`). The weekend feature is Friday to Sunday, matching the training data.
- Display currency is `VITE_CURRENCY` (default NPR). No conversion is done.
- `recurrence_hint` is a label only. No future rows are created.
- Signing out clears the cookie in that browser. Tokens expire after 7 days and there is no server-side revocation list.
