# AstraMix AI — Sustainable Concrete Design & Optimization Platform

AstraMix AI is an end-to-end web application and machine learning platform designed to predict concrete compressive strength, estimate environmental footprint (CO₂ emissions), estimate manufacturing costs, and perform multi-objective mix design optimization. 

Built at the intersection of **civil engineering material science** and **applied machine learning**, the system supports preliminary concrete recipe design and sustainability comparison while wrapping predictions in an honest trust and provenance layer. It does not replace physical laboratory trial batching or structural testing.

---

## 🚀 Key Features
1. **Compressive Strength Prediction**: Evaluates standard 8-feature concrete mix formulations utilizing a trained XGBoost tree-ensemble regression model evaluated on held-out grouped recipes.
2. **CO₂ Emission Estimation**: Computes the cradle-to-gate (A1–A3) material carbon footprint (kg CO₂e/m³) of mix designs, flagging incomplete estimates whenever an active ingredient factor is missing.
3. **Material Cost Estimation**: Estimates ingredient costs (`/m³`) using exact Decimal arithmetic and physical price factor tables without silently treating missing prices as zero.
4. **Constrained Multi-Objective Optimization**: Employs a deterministic seeded bounded candidate search (`seeded_stratified_bounded_search_v1`) within the validated UCI training domain to find feasible mixes meeting target strength, `w/c` (`water / cement`), and `w/b` (`water / total binder`) limits while minimizing normalized cost and carbon.
5. **Scientific Trust & Provenance Layer**: Enforces strict domain bounds, distinguishes feasibility from global optimality, reports aggregate validation error context from versioned model metadata, and records full reproducibility provenance.

---

## 🛠️ Technology Stack
- **Canonical Reference Backend API**: FastAPI (Python 3.11), Uvicorn, Pydantic v2
- **cPanel Static-Hosting Parity Backend**: Pure PHP 8.2+ (`astramix_php/`) with native XGBoost JSON tree-ensemble inference (`max diff ≤ 2.2e-5 MPa` vs. Python across all 13 reference mixes). Note: strength prediction and candidate evaluation match across both runtimes, whereas bounded mix optimization uses each runtime's deterministic PRNG (NumPy PCG64 in Python vs. deterministic PHP PRNG), so Python and PHP enforce identical constraints and normalized objectives but can return different feasible candidates rather than bit-identical optimization vectors.
- **Machine Learning**: XGBoost, Scikit-Learn, Joblib, Pandas, NumPy
- **Constrained Search**: Deterministic seeded stratified bounded search + local perturbation (`astramix.optimization.optimizer`)
- **Frontend App**: Next.js (v14.2.35), React, TypeScript, TailwindCSS
- **Orchestration / CI**: Docker, Docker Compose, GitHub Actions

---

## 📂 Project Architecture

```
AstraMix-v0.1/
├── .github/workflows/    # CI pipelines (ci.yml)
├── artifacts/
│   ├── models/strength/  # Trained model files, metadata, and envelope limits
│   └── reports/strength/ # Model cards, validation reports, feature importances
├── backend/
│   ├── app/              # FastAPI routers, middleware, and schemas
│   ├── src/astramix/     # ML predict, optimizer, and sustainability core
│   ├── tests/            # PyTest backend unit suites
│   ├── Dockerfile
│   └── requirements.txt
├── data/                 # UCI Concrete datasets and emission/price factor databases
├── docs/                 # Research reports, summaries, and demo scripts
├── frontend/
│   ├── src/              # Next.js UI pages, state hooks, and API adapters
│   ├── Dockerfile
│   └── package.json      # Node dependencies and scripts
└── docker-compose.yml    # Docker container composition definitions
```

---

## 📖 Presentation & Research Documentation
Detailed reports and portfolio assets are available in the [docs/](docs/) folder:
- **Project Report**: [PROJECT_REPORT_v0_1.md](docs/PROJECT_REPORT_v0_1.md)
- **Technical Summary**: [TECHNICAL_SUMMARY_v0_1.md](docs/TECHNICAL_SUMMARY_v0_1.md)
- **Research Positioning**: [RESEARCH_POSITIONING_v0_1.md](docs/RESEARCH_POSITIONING_v0_1.md)
- **Limitations & Future Work**: [LIMITATIONS_AND_FUTURE_WORK.md](docs/LIMITATIONS_AND_FUTURE_WORK.md)
- **Demo Script**: [DEMO_VIDEO_SCRIPT_v0_1.md](docs/DEMO_VIDEO_SCRIPT_v0_1.md)
- **Portfolio Blurbs**: [PORTFOLIO_BLURB_v0_1.md](docs/PORTFOLIO_BLURB_v0_1.md)
- **Final Release Checklist**: [FINAL_RELEASE_CHECKLIST_v0_1.md](docs/FINAL_RELEASE_CHECKLIST_v0_1.md)

---

## ⚡ Quickstart

### 1. Local Backend Setup
1. Navigate to the backend directory and install dependencies:
   ```bash
   cd backend
   pip install -r requirements.txt
   ```
2. Copy the environment configuration template:
   ```bash
   cp .env.example .env
   ```
3. Run the development server (from the project root directory):
   ```bash
   PYTHONPATH=backend/src:backend uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
   ```
4. Run tests:
   ```bash
   PYTHONPATH=backend/src:backend pytest -q
   ```

### 2. Local Frontend Setup
1. Navigate to the frontend directory:
   ```bash
   cd frontend
   npm ci
   ```
2. Copy the environment configuration template:
   ```bash
   cp .env.example .env.local
   ```
3. Start the client:
   ```bash
   npm run dev
   ```

### 3. Docker Compose Orchestration
Start both frontend (port 3000) and backend (port 8000) inside isolated containers:
```bash
docker compose build
docker compose up
```

## 📡 API Endpoint Examples

AstraMix AI backend runs by default on `http://localhost:8000`. You can query the REST endpoints using standard `curl` commands:

### 1. Health Status Check
```bash
curl -X GET http://localhost:8000/api/v1/health
```

### 2. Compressive Strength Prediction
```bash
curl -X POST http://localhost:8000/api/v1/predict-strength \
  -H "Content-Type: application/json" \
  -d '{
    "mix": {
      "cement": 350,
      "blast_furnace_slag": 0,
      "fly_ash": 0,
      "water": 175,
      "superplasticizer": 5,
      "coarse_aggregate": 1000,
      "fine_aggregate": 750,
      "age": 28
    }
  }'
```

### 3. CO₂ Impact Estimation
```bash
curl -X POST http://localhost:8000/api/v1/estimate-carbon \
  -H "Content-Type: application/json" \
  -d '{
    "mix": {
      "cement": 350,
      "blast_furnace_slag": 0,
      "fly_ash": 0,
      "water": 175,
      "superplasticizer": 5,
      "coarse_aggregate": 1000,
      "fine_aggregate": 750,
      "age": 28
    }
  }'
```

### 4. Cost Footprint Estimation
```bash
curl -X POST http://localhost:8000/api/v1/estimate-cost \
  -H "Content-Type: application/json" \
  -d '{
    "mix": {
      "cement": 350,
      "blast_furnace_slag": 0,
      "fly_ash": 0,
      "water": 175,
      "superplasticizer": 5,
      "coarse_aggregate": 1000,
      "fine_aggregate": 750,
      "age": 28
    }
  }'
```

### 5. Mix Design Optimization
```bash
curl -X POST http://localhost:8000/api/v1/optimize-mix \
  -H "Content-Type: application/json" \
  -d '{
    "constraints": {
      "target_strength_mpa": 40,
      "age": 28,
      "max_w_c_ratio": 0.6,
      "alpha": 1.0,
      "beta": 1.0
    },
    "initial_guess": null
  }'
```

---

## 📊 Model Performance & Grouped Recipe Evaluation Protocol
The UCI Concrete Compressive Strength dataset (`1,030` rows, SHA-256 `befc0ecc...`) contains `25` exact full-row duplicates and `13` legitimate repeated laboratory measurements (identical 8 inputs with distinct measured strengths), leaving `1,005` deduplicated rows across `427` unique 7-ingredient recipes (excluding curing age and target).

In the historical v0.1 random 80/20 row split (`824` train / `206` test), `150` of `206` test rows shared their 7 ingredient quantities with training rows at different curing ages, yielding an overly optimistic random-split test RMSE of `4.6063 MPa`, MAE of `2.9964 MPa`, and $R^2 = 0.9177$ (historically rounded in v0.1 docs to `4.62 MPa` / `3.03 MPa`).

To evaluate generalization to **unseen concrete recipes**, AstraMix v0.2-grouped removes exact 9-column duplicates (while retaining repeated measurements), groups rows by their 7 constituent material quantities, reserves an untouched 20% grouped test partition (`800` train rows across `341` recipes; `205` test rows across `86` recipes; `0` recipe overlap), and selects models via 5-fold `GroupKFold` cross-validation strictly within the training partition:

- **Linear Regression Baseline (StandardScaler + OLS)**: 5-fold GroupKFold CV RMSE `10.3333 MPa` · Untouched Grouped Test RMSE `10.7238 MPa`, MAE `8.4762 MPa`, $R^2 = 0.6372$
- **XGBoost Default**: 5-fold GroupKFold CV RMSE `5.9108 MPa` · Untouched Grouped Test RMSE `6.2343 MPa`, MAE `4.2508 MPa`, $R^2 = 0.8774$
- **Random Forest**: 5-fold GroupKFold CV RMSE `6.0518 MPa` · Untouched Grouped Test RMSE `5.9942 MPa`, MAE `4.1628 MPa`, $R^2 = 0.8867$
- **XGBoost Selected (`xgboost.joblib`, v0.2-grouped)**: 5-fold GroupKFold CV RMSE `5.5884 MPa` · Untouched Grouped Test RMSE **`5.7499 MPa`** (`5.75 MPa`), MAE **`4.0369 MPa`** (`4.04 MPa`), **$R^2 = 0.8957$**

---

## 🛡️ Scientific Trust Layer & Scope Boundaries
- **Univariate Envelope Screen**: Validates inputs against the training domain bounds (`[102.0, 540.0] kg/m³` cement, integer age `[1, 365]` days) without silent clamping. Note that passing univariate min/max checks does not prove a multi-ingredient combination is inside the joint training distribution.
- **Aggregate Error Context**: Reported RMSE (`5.75 MPa`) and MAE (`4.04 MPa`) represent aggregate validation error on held-out grouped recipes, not calibrated per-recipe confidence intervals or probability guarantees.
- **Strict Scope**: The model estimates laboratory cylinder compressive strength from 7 standard concrete ingredients and curing age. It does not model basalt-fiber effects, flexural/tensile strength, slump/rheology, or structural code compliance.

---

## ⚠️ Limitations Disclaimer
AstraMix AI predictions are intended for preliminary mixture recipe planning and academic research demonstrations only. All concrete mixture designs **must** undergo physical laboratory trial batches and cylinder compressive breaks under the supervision of a licensed professional engineer before structural field placement.
