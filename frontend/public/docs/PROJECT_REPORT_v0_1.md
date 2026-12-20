# Project Report — AstraMix AI v0.1

---

## Abstract
AstraMix AI is an open-source, sustainable concrete mix design platform that integrates machine learning strength prediction with constrained bounded search and material cost/emissions comparison. By enabling users to input standard concrete mix proportions and curing age, the platform predicts laboratory cylinder compressive strength, estimates cradle-to-gate embodied CO₂ emissions, and calculates ingredient costs. It incorporates a deterministic seeded bounded candidate search to find feasible recipes that satisfy target strength, water/cement (`w/c`), and water/binder (`w/b`) limits while minimizing normalized economic and environmental costs. AstraMix AI implements a transparent trust and provenance layer featuring domain-envelope validation, grouped unseen-recipe evaluation metrics, incomplete-factor safeguards, and full reproducibility metadata.

---

## 1. Problem Statement & Significance
Concrete is the second most consumed substance on Earth after water. Its primary binder, Portland cement, accounts for approximately 8% of global carbon dioxide (CO₂) emissions. Traditionally, concrete mix designs are formulated through empirical trial-and-error, which is slow and often results in over-dimensioned cement proportions to ensure safety margins.

Sustainable concrete mix design is a critical global challenge:
- **Carbon Footprint**: Displacing Portland cement with Supplementary Cementitious Materials (SCMs) like fly ash and blast furnace slag dramatically lowers CO₂ emissions.
- **Cost Constraints**: High-performance admixtures (superplasticizers) and SCMs have fluctuating regional costs that must be balanced.
- **Strength Validation**: High-binder substitution can reduce early-age strength, necessitating robust predictive tools to ensure structural reliability.

---

## 2. System Architecture & Overview
AstraMix AI is organized into a clean, decoupled client-server architecture.

### Backend Architecture
- **Canonical Reference API**: FastAPI (`backend/app/main.py`) provides typed REST endpoints with Pydantic v2 validation.
- **cPanel Static-Hosting Parity Backend**: Pure PHP 8.2+ (`astramix_php/`) mirrors the FastAPI routes and runs native XGBoost JSON tree inference with 100% numerical parity.
- **Model Inference**: Integrates an XGBoost Regressor selected via 5-fold `GroupKFold` cross-validation on deduplicated 7-ingredient recipe groups.
- **Constrained Search**: Implements a deterministic seeded bounded candidate search (`seeded_stratified_bounded_search_v1`) with normalized cost and carbon objectives and independent post-search constraint verification.
- **Sustainability & Cost Modules**: Compute material cost and cradle-to-gate CO₂ footprints per m³, explicitly flagging incomplete estimates when any active ingredient price or emission factor is missing.

### Frontend Architecture
- **Web App**: Built with Next.js (version 14.2.35), TypeScript, and React.
- **Design System**: Responsive drafting-paper theme utilizing Vanilla CSS.
- **Visualization**: Chart.js monitors mix compositions.

---

## 3. Dataset & Machine Learning Model
The model is trained on the UCI Concrete Compressive Strength Dataset:
- **Row Count**: 1,030 instances of concrete recipes.
- **Target Variable**: Compressive strength (MPa).
- **Features (Canonical Order)**:
  1. `cement` (kg/m³)
  2. `blast_furnace_slag` (kg/m³)
  3. `fly_ash` (kg/m³)
  4. `water` (kg/m³)
  5. `superplasticizer` (kg/m³)
  6. `coarse_aggregate` (kg/m³)
  7. `fine_aggregate` (kg/m³)
  8. `age` (days)

### Performance Evaluation (Grouped Unseen Recipes vs. Historical Random Split)
After removing `25` exact 9-column duplicate rows (while retaining `13` legitimate repeated laboratory measurements) to obtain `1,005` rows across `427` unique 7-ingredient recipes, AstraMix reserves an untouched 20% grouped test set (`205` rows, `86` recipes; `0` recipe overlap with the `800`-row, `341`-recipe training set) and selects models via 5-fold `GroupKFold` CV on the training partition:
- **XGBoost Selected (`v0.2-grouped`)**: 5-fold GroupKFold CV RMSE `5.59 MPa` · Untouched Grouped Test **RMSE `5.75 MPa`** (`5.7499 MPa`), **MAE `4.04 MPa`** (`4.0369 MPa`), **$R^2 = 0.8957$**
- **XGBoost Default (`v0.2-grouped`)**: 5-fold GroupKFold CV RMSE `5.91 MPa` · Untouched Grouped Test RMSE `6.23 MPa`, MAE `4.25 MPa`, $R^2 = 0.8774$
- **Linear Regression Baseline (`StandardScaler` + OLS)**: 5-fold GroupKFold CV RMSE `10.33 MPa` · Untouched Grouped Test RMSE `10.72 MPa`, MAE `8.48 MPa`, $R^2 = 0.6372$
- **Historical v0.1 Random 80/20 Row Split** (`1,030` rows, where `150/206` test rows shared their 7 ingredient quantities with training rows at different curing ages): Exact stored artifact RMSE `4.6063 MPa`, MAE `2.9964 MPa`, $R^2 = 0.9177$ (historically rounded in v0.1 docs to `4.62 MPa` / `3.03 MPa`).

---

## 4. API Endpoints & Core Modules

The backend exposes five REST endpoints under `/api/v1`:
- `GET /api/v1/health`: Monitors service state and model caching status.
- `POST /predict-strength`: Predicts compressive strength and returns trust metrics.
- `POST /estimate-carbon`: Computes total CO₂ (kg/m³) based on material factors.
- `POST /estimate-cost`: Computes raw mix cost ($/m³).
- `POST /optimize-mix`: Evaluates a single-objective weighted-sum optimizer ($f = \alpha \cdot \text{CO}_2 + \beta \cdot \text{Cost}$) under hard max W/C constraints.

---

## 5. Scientific Trust Layer
To prevent blind reliance on machine learning outputs, AstraMix v0.1 includes:
- **Estimated Error**: Exposes held-out validation metrics (RMSE/MAE) in predictions.
- **Training-Envelope Warnings**: Alerts users when input coordinates exceed the training boundaries (e.g. `cement` > 540 kg/m³).
- **Model Card**: Fully documents model limitations, missing physical parameters (curing humidity, cement type, test conditions), and intended uses.
- **Feature Importance**: Offline feature weights showing that `age` and `cement` dominate predictions.

---

## 6. Limitations & Future Work
While robust, version 0.1 has several limitations:
- **Stateless & Local**: No project saving database or multi-tenant user accounts.
- **Pareto Frontiers**: Optimization is limited to a single weighted-sum solver (no NSGA-II/Pareto set).
- **Physical Exclusions**: Does not predict concrete workability (slump) or long-term durability.

*Future work will implement Pareto set multi-objective optimization, slump prediction models, regional carbon-factor databases, and exportable PDF design sheets.*

---

## 7. Conclusion
AstraMix AI v0.1 demonstrates that combining machine learning prediction with mathematical optimization can significantly accelerate the design of low-carbon concrete mixes. By wrapping these algorithms in a transparent trust layer, it lays the groundwork for responsible, data-driven civil engineering software.
