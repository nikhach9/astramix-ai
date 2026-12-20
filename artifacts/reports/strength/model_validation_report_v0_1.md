# Model Validation Report — AstraMix Concrete Strength Predictor (v0.2-grouped & v0.1 Baseline)

This report documents the reproducible evaluation protocol, duplicate provenance analysis, grouped recipe splitting, development cross-validation, and untouched test-set metrics for the AstraMix concrete compressive strength models.

---

## 1. Dataset Provenance & Duplicate Analysis
- **Dataset**: UCI Concrete Compressive Strength Dataset (I-Cheng Yeh, 1998)
- **Processed File**: `data/processed/strength_dataset_v0_1.csv`
- **SHA-256 Checksum**: `befc0ecc70f11afdb2ae65b82ce8a39f33911cb50275f6368e58c5730c846b82`
- **Raw Row Count**: `1,030` rows
- **Target Column**: `compressive_strength_mpa` (Laboratory cylinder compressive strength in MPa)
- **Canonical 8-Feature Contract**:
  1. `cement` (kg/m³)
  2. `blast_furnace_slag` (kg/m³)
  3. `fly_ash` (kg/m³)
  4. `water` (kg/m³)
  5. `superplasticizer` (kg/m³)
  6. `coarse_aggregate` (kg/m³)
  7. `fine_aggregate` (kg/m³)
  8. `age` (Curing age in whole days)

### Duplicate Provenance & Handling Policy
An audit of the 1,030 rows distinguishes two categories of repeated records:
1. **Exact Full-Row Duplicates (All 8 features AND target strength identical)**: `25` redundant rows (across `10` distinct rows, involving `36` total records). These represent exact copy-paste duplicates in the source table.
2. **Legitimate Repeated Laboratory Measurements (All 8 features identical, distinct measured strength)**: `13` additional rows across `9` recipe-age combinations where replicate cylinders tested at the same curing age produced slightly different break strengths.

**Policy**: We remove only the `25` exact 9-column duplicates (`keep='first'`) prior to partitioning so identical copy-paste rows cannot inflate scores or leak across folds, while **preserving all 13 legitimate repeated measurements**. This yields **`1,005` deduplicated rows** across **`427` unique 7-ingredient recipes**.

---

## 2. Why Grouped Recipe Partitioning Is Required
In the historical v0.1 random 80/20 row split (`train_test_split(random_state=42)` on all 1,030 rows: `824` train / `206` test), **`150` of the `206` test rows (`72.8%`) shared their exact 7 constituent ingredient quantities with training rows** tested at other curing ages (e.g., 3, 7, 14, 56, or 90 days). Because tree ensembles could memorize the exact 7-ingredient vector from other curing ages of the same batch, the historical random split produced an optimistic test RMSE of `4.6063 MPa`, MAE of `2.9964 MPa`, and $R^2 = 0.91766$ (rounded in legacy v0.1 docs/constants to `4.62 MPa` and `3.03 MPa`).

### Unseen-Recipe Grouped Protocol (`v0.2-grouped`)
- **Grouping Identifier**: Unique 7-tuple of constituent material quantities (`cement`, `blast_furnace_slag`, `fly_ash`, `water`, `superplasticizer`, `coarse_aggregate`, `fine_aggregate`), excluding `age` and `compressive_strength_mpa`.
- **Outer Split**: `GroupShuffleSplit(n_splits=1, test_size=0.20, random_state=42)` on the `1,005` deduplicated rows (`427` recipe groups):
  - **Development / Training Partition**: `800` rows across `341` unique recipe groups
  - **Untouched Held-Out Grouped Test Partition**: `205` rows across `86` unique recipe groups
  - **Recipe Overlap Across Train/Test Boundary**: `0` recipes (`0` rows)
- **Model & Hyperparameter Selection**: Performed strictly within the `800`-row (`341`-group) training partition using 5-fold `GroupKFold` cross-validation. Preprocessing (`StandardScaler` for the linear baseline) is encapsulated inside a scikit-learn `Pipeline` and fit strictly on each training fold.

---

## 3. Model Comparison on Untouched Grouped Recipes (`v0.2-grouped`)

| Model Candidate | 5-Fold GroupKFold CV RMSE (Train) | Untouched Grouped Test RMSE | Untouched Grouped Test MAE | Untouched Grouped Test $R^2$ |
| :--- | :---: | :---: | :---: | :---: |
| **Linear Regression** (`StandardScaler` + OLS) | 10.3333 MPa | 10.7238 MPa | 8.4762 MPa | 0.6372 |
| **Gradient Boosting** (`n=100, lr=0.10, d=3`) | 6.0050 MPa | 6.5869 MPa | 4.6946 MPa | 0.8631 |
| **Random Forest** (`n=200, seed=42`) | 6.0518 MPa | 5.9942 MPa | 4.1628 MPa | 0.8867 |
| **XGBoost Default** (`n=100, lr=0.30, d=6`) | 5.9108 MPa | 6.2343 MPa | 4.2508 MPa | 0.8774 |
| **XGBoost Selected** (`n=250, lr=0.06, d=4, sub=0.85, col=0.85`) | **5.5884 MPa** | **5.7499 MPa (5.75 MPa)** | **4.0369 MPa (4.04 MPa)** | **0.8957** |

### Historical v0.1 Random-Split Baseline (Retained for Reference Only)
| Historical Protocol (`1,030` rows, `150/206` recipe overlap) | Exact Stored Artifact RMSE | Exact Stored Artifact MAE | Exact Stored Artifact $R^2$ | Legacy Rounded Constants |
| :--- | :---: | :---: | :---: | :---: |
| **Linear Regression (v0.1 random split)** | 9.7965 MPa | 7.7456 MPa | 0.6276 | 9.80 MPa / 7.75 MPa |
| **XGBoost (v0.1 random split)** | 4.6063 MPa | 2.9964 MPa | 0.9177 | 4.62 MPa / 3.03 MPa |

---

## 4. Environment & Artifact Provenance
- **Selected Artifact**: `artifacts/models/strength/baseline/xgboost.joblib` (and portable tree dump `xgboost_native.json` / `astramix_php/data/models/xgboost_model.json`)
- **Metadata File**: `artifacts/models/strength/baseline/model_metadata.json`
- **Split Assignments**: `artifacts/metrics/strength/baseline/grouped_split_assignments.csv`
- **Dependency Versions**: `scikit-learn 1.9.1`, `xgboost 2.1.4`, `numpy 2.4.6`, `pandas 3.1.1`

---

## 5. Scope & Engineering Limitations
1. **Compressive Strength Only**: The model estimates laboratory cylinder compressive strength from 7 standard concrete ingredients and curing age. It does **not** establish basalt-fiber effects, flexural strength, tensile splitting strength, slump/workability, or structural suitability.
2. **Aggregate Error vs. Calibrated Intervals**: The reported RMSE (`5.75 MPa`) and MAE (`4.04 MPa`) are aggregate held-out validation errors across 86 unseen recipes. They are not calibrated per-recipe confidence intervals or probability guarantees.
3. **Univariate Bounds vs. Joint Distribution**: Enforcing min/max feature ranges prevents univariate extrapolation beyond the training box, but a min/max range check alone does not prove that an arbitrary 8-feature combination lies inside the dense joint training distribution.
4. **No Replacement for Physical Testing**: All outputs are preliminary computational estimates and must be verified through physical trial batches and laboratory cylinder/cube break tests under licensed engineering supervision.
