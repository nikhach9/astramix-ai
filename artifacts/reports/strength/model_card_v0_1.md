# Model Card — AstraMix Concrete Strength Predictor (v0.2-grouped)

## 1. Model Details
- **Model Name**: AstraMix Concrete Strength Predictor
- **Version**: `v0.2-grouped` (with `v0.1` random-split baseline preserved in metadata for comparison)
- **Model Type**: XGBoost Regressor (`xgboost.joblib` / `xgboost_native.json`, `n_estimators=250, learning_rate=0.06, max_depth=4, subsample=0.85, colsample_bytree=0.85, random_state=42`)
- **Evaluation Protocol**: Grouped 7-ingredient unseen-recipe split (`1,005` deduplicated rows, `427` unique recipe groups: `800` train rows across `341` groups, `205` test rows across `86` groups, `0` recipe overlap; selected via 5-fold `GroupKFold` CV on train partition)
- **Untouched Grouped Test Metrics**: RMSE = `5.75 MPa` (`5.7499 MPa`), MAE = `4.04 MPa` (`4.0369 MPa`), $R^2 = 0.8957$ (compared against Linear Regression baseline RMSE = `10.72 MPa`, MAE = `8.48 MPa`, $R^2 = 0.6372$)

---

## 2. Intended & Out-of-Scope Use

### Intended Use Cases
- Preliminary estimation of laboratory cylinder compressive strength (MPa) from standard 7-ingredient concrete proportions and curing age (`1–365` days).
- Evaluating candidate recipes inside a bounded candidate search under explicit `w/c`, `w/b`, cost, and embodied carbon constraints.
- Academic study of grouped machine learning evaluation and multi-objective trade-off normalization (IB Computer Science IA).

### Out-of-Scope & Unsupported Use Cases
- **Fibers & Non-Standard Additives**: Does **not** model basalt-fiber effects, steel/polypropylene fibers, air-entraining agents, or non-Portland binder chemistries.
- **Flexural, Tensile, or Rheological Properties**: Does **not** predict flexural strength, splitting tensile strength, modulus of elasticity, slump/flow, or long-term durability.
- **Structural Certification or Replacement of Lab Testing**: Cannot replace physical trial batching, laboratory cylinder/cube break testing, or structural engineering sign-off.

---

## 3. Inputs & Validated Univariate Domain

### Canonical 8-Feature Contract
1. `cement`: `[102.0, 540.0]` kg/m³
2. `blast_furnace_slag`: `[0.0, 359.4]` kg/m³
3. `fly_ash`: `[0.0, 200.1]` kg/m³
4. `water`: `[121.75, 247.0]` kg/m³
5. `superplasticizer`: `[0.0, 32.2]` kg/m³
6. `coarse_aggregate`: `[801.0, 1145.0]` kg/m³
7. `fine_aggregate`: `[594.0, 992.6]` kg/m³
8. `age`: `[1, 365]` whole integer days

Also enforces plausible water/binder ratio `0.20 <= w/b <= 1.00`, where `w/b = water / (cement + blast_furnace_slag + fly_ash)` is distinct from `w/c = water / cement`.

---

## 4. Uncertainty & Distribution Caveats
- **Tree Extrapolation Limit**: Decision tree ensembles split on axis-aligned thresholds and cannot extrapolate outside their training domain. AstraMix rejects out-of-range inputs without silent clamping.
- **Joint Distribution Caveat**: Passing individual min/max feature range checks and a `w/b` ratio check does not prove that a multi-ingredient combination lies in a densely sampled region of the joint 8-dimensional training distribution.
- **Aggregate Error Context**: The reported RMSE (`5.75 MPa`) and MAE (`4.04 MPa`) are aggregate test errors across held-out recipe groups, not calibrated per-recipe confidence intervals.
