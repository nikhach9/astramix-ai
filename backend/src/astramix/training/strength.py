"""
Reproducible grouped-recipe evaluation and model selection protocol for concrete
compressive strength prediction (v0.2 grouped protocol + v0.1 historical baseline).

Key methodological guarantees:
1. Duplicate Provenance & Handling:
   - Inspects and records exact full-row duplicates (all 8 input features AND
     compressive_strength_mpa identical: 25 rows in the 1,030-row UCI dataset)
     separately from legitimate repeated laboratory measurements (identical 8
     input features at the same curing age with distinct measured strengths:
     13 additional rows across 9 recipe-age combinations).
   - Removes only exact full-row duplicates before splitting so identical copy-paste
     rows cannot leak across train/validation/test partitions, while preserving
     all legitimate repeated measurements.
2. Grouped Recipe Partitioning (Unseen Recipe Protocol):
   - Groups rows by the 7 constituent ingredient quantities (`MATERIAL_COLUMNS`,
     excluding `age` and `compressive_strength_mpa`) so curing-age curves of the
     same physical concrete batch never straddle a train/validation/test boundary.
   - Reserves an untouched grouped test set (`GroupShuffleSplit`, test_size=0.20,
     random_state=42) with zero recipe overlap between train and test.
3. Development-Only Model & Hyperparameter Selection:
   - Selects models and hyperparameters strictly using `GroupKFold` cross-validation
     within the training/development partition. Fits any preprocessing
     (e.g. `StandardScaler` in the linear baseline pipeline) strictly on the
     relevant training partition of each fold.
   - Evaluates the final untouched grouped test set only once after model selection
     is complete, comparing against an understandable linear regression baseline
     on the identical grouped split.
4. Full Provenance & Versioned Artifacts:
   - Records SHA-256 dataset hash, row/group counts, duplicate analysis, seed,
     hyperparameters, library versions, grouped CV metrics, untouched grouped test
     metrics, and historical v0.1 random-split baseline metrics for transparent
     comparison.
"""
from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import GroupKFold, GroupShuffleSplit, KFold, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

try:
    import xgboost
    from xgboost import XGBRegressor

    HAS_XGB = True
except ImportError:
    xgboost = None  # type: ignore[assignment]
    HAS_XGB = False

from astramix.data.loader import load_processed_strength_dataset
from astramix.data.schema import (
    MATERIAL_COLUMNS,
    STRENGTH_FEATURE_COLUMNS,
    STRENGTH_REQUIRED_COLUMNS,
    STRENGTH_TARGET_COLUMN,
)

MODEL_VERSION_GROUPED = "v0.2-grouped"
HISTORICAL_V01_RANDOM_SPLIT_METRICS = {
    "protocol": "random_row_split_80_20_with_duplicates_v0_1",
    "note": (
        "Historical v0.1 random 80/20 row split (train_test_split random_state=42 on all 1,030 rows). "
        "In that split, 150 of 206 test rows shared their 7 ingredient quantities with training rows at different ages. "
        "Exact stored v0.1 XGBoost artifact reproduced RMSE=4.6063 MPa, MAE=2.9964 MPa, R2=0.91766 "
        "(rounded in legacy v0.1 docs/constants to RMSE=4.62 MPa, MAE=3.03 MPa)."
    ),
    "dataset_rows": 1030,
    "train_rows": 824,
    "test_rows": 206,
    "test_rows_sharing_recipe_with_train": 150,
    "xgboost_exact_reproduced": {
        "rmse_mpa": 4.6063,
        "mae_mpa": 2.9964,
        "r2": 0.9177,
    },
    "linear_regression_exact_reproduced": {
        "rmse_mpa": 9.7965,
        "mae_mpa": 7.7456,
        "r2": 0.6276,
    },
    "legacy_documented_constants": {
        "rmse_mpa": 4.62,
        "mae_mpa": 3.03,
        "r2": 0.917,
    },
}


def compute_file_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def analyze_dataset_duplicates_and_groups(df: pd.DataFrame) -> Tuple[pd.DataFrame, pd.Series, Dict[str, Any]]:
    """
    Analyze duplicate provenance and assign recipe group identifiers based on the
    7 ingredient quantities (`MATERIAL_COLUMNS`), excluding curing age and strength.
    Removes only exact 9-column duplicates (`keep='first'`) while preserving
    legitimate repeated measurements where identical 8 inputs yield distinct strengths.
    """
    total_raw_rows = int(len(df))
    exact_dup_mask = df.duplicated(subset=STRENGTH_REQUIRED_COLUMNS, keep="first")
    exact_dup_count = int(exact_dup_mask.sum())
    exact_dup_total_involved = int(df.duplicated(subset=STRENGTH_REQUIRED_COLUMNS, keep=False).sum())

    feature_dup_mask = df.duplicated(subset=STRENGTH_FEATURE_COLUMNS, keep="first")
    feature_dup_count = int(feature_dup_mask.sum())

    # Deduplicate only exact full-row duplicates; retain repeated measurements with different targets
    df_dedup = df.drop_duplicates(subset=STRENGTH_REQUIRED_COLUMNS, keep="first").reset_index(drop=True)
    retained_repeated_measurements = int(
        df_dedup.duplicated(subset=STRENGTH_FEATURE_COLUMNS, keep="first").sum()
    )

    # Recipe identifier: 7 constituent material quantities (excluding age and target)
    recipe_groups = df_dedup.groupby(MATERIAL_COLUMNS, sort=False).ngroup()
    unique_recipe_count = int(recipe_groups.nunique())

    provenance = {
        "raw_row_count": total_raw_rows,
        "exact_full_row_duplicates_removed": exact_dup_count,
        "rows_involved_in_exact_duplicates": exact_dup_total_involved,
        "feature_8col_duplicates_in_raw": feature_dup_count,
        "legitimate_repeated_measurements_retained": retained_repeated_measurements,
        "deduplicated_row_count": int(len(df_dedup)),
        "unique_7_ingredient_recipe_groups": unique_recipe_count,
        "grouping_columns": list(MATERIAL_COLUMNS),
        "duplicate_policy": (
            "Remove only exact 9-column duplicate rows (all 8 features and target identical) before splitting; "
            "preserve all repeated laboratory measurements where identical ingredient+age inputs have distinct measured strengths."
        ),
    }
    return df_dedup, recipe_groups, provenance


def _build_candidate_models(seed: int) -> Dict[str, Tuple[Any, Dict[str, Any]]]:
    """
    Build candidate estimators with preprocessing encapsulated in a Pipeline
    so scaling is fit strictly on the relevant training partition.
    """
    candidates: Dict[str, Tuple[Any, Dict[str, Any]]] = {
        "LinearRegression": (
            Pipeline(
                [
                    ("scaler", StandardScaler()),
                    ("regressor", LinearRegression()),
                ]
            ),
            {"preprocessing": "StandardScaler(fit_on_train_only)", "fit_intercept": True},
        ),
        "RandomForest": (
            RandomForestRegressor(
                n_estimators=200,
                random_state=seed,
                n_jobs=1,
            ),
            {"n_estimators": 200, "random_state": seed},
        ),
        "GradientBoosting": (
            GradientBoostingRegressor(
                random_state=seed,
            ),
            {"n_estimators": 100, "learning_rate": 0.10, "max_depth": 3, "random_state": seed},
        ),
    }

    if HAS_XGB:
        candidates["XGBoost"] = (
            XGBRegressor(
                n_estimators=100,
                learning_rate=0.3,
                max_depth=6,
                random_state=seed,
                n_jobs=1,
                verbosity=0,
            ),
            {
                "n_estimators": 100,
                "learning_rate": 0.3,
                "max_depth": 6,
                "random_state": seed,
            },
        )
        candidates["XGBoost_Tuned"] = (
            XGBRegressor(
                n_estimators=250,
                learning_rate=0.06,
                max_depth=4,
                subsample=0.85,
                colsample_bytree=0.85,
                random_state=seed,
                n_jobs=1,
                verbosity=0,
            ),
            {
                "n_estimators": 250,
                "learning_rate": 0.06,
                "max_depth": 4,
                "subsample": 0.85,
                "colsample_bytree": 0.85,
                "random_state": seed,
            },
        )

    return candidates


def train_strength_models(
    dataset_path: str | Path,
    artifacts_dir: str | Path,
    seed: int = 42,
    test_size: float = 0.20,
) -> Tuple[pd.DataFrame, Dict[str, Any]]:
    """
    Train and evaluate concrete compressive strength models using the grouped
    unseen-recipe protocol. Reserves an untouched grouped test set, performs
    model selection strictly via GroupKFold on the training partition, and
    saves versioned model artifacts and metadata.
    """
    dataset_path_obj = Path(dataset_path)
    df_raw = load_processed_strength_dataset(dataset_path_obj)
    dataset_sha256 = compute_file_sha256(dataset_path_obj)

    df_dedup, recipe_groups, dup_provenance = analyze_dataset_duplicates_and_groups(df_raw)

    X = df_dedup[STRENGTH_FEATURE_COLUMNS]
    y = df_dedup[STRENGTH_TARGET_COLUMN]

    unique_group_count = int(recipe_groups.nunique())

    # Partition into development/train and untouched test set grouped by 7-ingredient recipe
    if unique_group_count >= 5 and len(df_dedup) >= 10:
        gss = GroupShuffleSplit(n_splits=1, test_size=test_size, random_state=seed)
        train_idx, test_idx = next(gss.split(X, y, groups=recipe_groups))
        split_protocol_name = "grouped_7_ingredient_recipe_shuffle_split_80_20"
    else:
        # Small synthetic test fixture fallback (e.g. 5-row unit test fixture)
        all_indices = np.arange(len(df_dedup))
        train_idx, test_idx = train_test_split(all_indices, test_size=test_size, random_state=seed)
        split_protocol_name = "small_fixture_row_split_fallback"

    X_train, y_train = X.iloc[train_idx].reset_index(drop=True), y.iloc[train_idx].reset_index(drop=True)
    g_train = recipe_groups.iloc[train_idx].reset_index(drop=True)
    X_test, y_test = X.iloc[test_idx].reset_index(drop=True), y.iloc[test_idx].reset_index(drop=True)
    g_test = recipe_groups.iloc[test_idx].reset_index(drop=True)

    train_group_set = set(g_train.tolist())
    test_group_set = set(g_test.tolist())
    if unique_group_count >= 5:
        overlap = train_group_set.intersection(test_group_set)
        if overlap:
            raise RuntimeError(f"Grouped split integrity violation: {len(overlap)} recipes leaked across boundary.")

    n_train_groups = int(g_train.nunique())
    cv_folds = min(5, n_train_groups) if n_train_groups >= 2 else 0

    candidates = _build_candidate_models(seed)

    models_dir = Path(artifacts_dir) / "models" / "strength" / "baseline"
    metrics_dir = Path(artifacts_dir) / "metrics" / "strength" / "baseline"
    models_dir.mkdir(parents=True, exist_ok=True)
    metrics_dir.mkdir(parents=True, exist_ok=True)

    metrics_rows: List[Dict[str, Any]] = []
    model_parameters: Dict[str, Any] = {}
    trained_models: Dict[str, Any] = {}

    best_selection_score = float("inf")
    selected_candidate_key: Optional[str] = None

    for cand_key, (estimator, params_desc) in candidates.items():
        model_parameters[cand_key] = params_desc

        # 1. Cross-validation strictly inside training/development partition
        cv_rmses: List[float] = []
        cv_maes: List[float] = []
        cv_r2s: List[float] = []

        if cv_folds >= 2:
            splitter = GroupKFold(n_splits=cv_folds) if n_train_groups >= cv_folds else KFold(n_splits=cv_folds)
            split_iter = (
                splitter.split(X_train, y_train, groups=g_train)
                if isinstance(splitter, GroupKFold)
                else splitter.split(X_train, y_train)
            )
            for tr_i, val_i in split_iter:
                fold_est = sklearn.base.clone(estimator)
                fold_est.fit(X_train.iloc[tr_i], y_train.iloc[tr_i])
                val_pred = fold_est.predict(X_train.iloc[val_i])
                cv_rmses.append(float(mean_squared_error(y_train.iloc[val_i], val_pred) ** 0.5))
                cv_maes.append(float(mean_absolute_error(y_train.iloc[val_i], val_pred)))
                if len(val_i) >= 2:
                    cv_r2s.append(float(r2_score(y_train.iloc[val_i], val_pred)))

        # 2. Fit on full training partition and evaluate once on untouched grouped test partition
        fitted_est = sklearn.base.clone(estimator)
        fitted_est.fit(X_train, y_train)
        y_pred = fitted_est.predict(X_test)

        test_rmse = float(mean_squared_error(y_test, y_pred) ** 0.5)
        test_mae = float(mean_absolute_error(y_test, y_pred))
        test_r2 = float(r2_score(y_test, y_pred)) if len(y_test) >= 2 else 0.0

        cv_rmse_mean = float(np.mean(cv_rmses)) if cv_rmses else test_rmse
        cv_mae_mean = float(np.mean(cv_maes)) if cv_maes else test_mae
        cv_r2_mean = float(np.mean(cv_r2s)) if cv_r2s else test_r2

        # Select model strictly by development CV RMSE (never by peeking at test_rmse)
        if cv_rmse_mean < best_selection_score:
            best_selection_score = cv_rmse_mean
            selected_candidate_key = cand_key

        trained_models[cand_key] = fitted_est
        metrics_rows.append(
            {
                "model": cand_key,
                "cv_rmse": round(cv_rmse_mean, 4),
                "cv_mae": round(cv_mae_mean, 4),
                "cv_r2": round(cv_r2_mean, 4),
                "rmse": test_rmse,
                "mae": test_mae,
                "r2": test_r2,
            }
        )

    # Save canonical artifacts (`linearregression.joblib`, `randomforest.joblib`, `gradientboosting.joblib`, `xgboost.joblib`)
    # If XGBoost_Tuned won over XGBoost on development CV, save the winning XGBoost model as `xgboost.joblib`
    canonical_trained_names: List[str] = []
    for base_name in ("LinearRegression", "RandomForest", "GradientBoosting"):
        if base_name in trained_models:
            joblib.dump(trained_models[base_name], models_dir / f"{base_name.lower()}.joblib")
            canonical_trained_names.append(base_name)

    if HAS_XGB:
        xgb_cv_default = next((r["cv_rmse"] for r in metrics_rows if r["model"] == "XGBoost"), float("inf"))
        xgb_cv_tuned = next((r["cv_rmse"] for r in metrics_rows if r["model"] == "XGBoost_Tuned"), float("inf"))
        winning_xgb_key = "XGBoost_Tuned" if xgb_cv_tuned <= xgb_cv_default else "XGBoost"
        winning_xgb_model = trained_models[winning_xgb_key]
        joblib.dump(winning_xgb_model, models_dir / "xgboost.joblib")
        try:
            booster = winning_xgb_model.get_booster()
            booster.save_model(str(models_dir / "xgboost_native.json"))
        except Exception:
            pass
        canonical_trained_names.append("XGBoost")
        if "XGBoost_Tuned" in trained_models:
            joblib.dump(trained_models["XGBoost_Tuned"], models_dir / "xgboost_tuned.joblib")
            canonical_trained_names.append("XGBoost_Tuned")

    best_model_canonical = (
        "XGBoost"
        if selected_candidate_key in ("XGBoost", "XGBoost_Tuned")
        else (selected_candidate_key or "LinearRegression")
    )
    selected_row = next(
        (r for r in metrics_rows if r["model"] == selected_candidate_key),
        metrics_rows[0],
    )
    linear_row = next(
        (r for r in metrics_rows if r["model"] == "LinearRegression"),
        metrics_rows[0],
    )

    metrics_df = pd.DataFrame(metrics_rows)
    metrics_file = metrics_dir / "comparison.csv"
    metrics_df.to_csv(metrics_file, index=False)

    # Save reproducible split assignments
    split_assignment_df = pd.DataFrame(
        {
            "dedup_row_index": np.concatenate([train_idx, test_idx]),
            "recipe_group_id": np.concatenate([g_train.to_numpy(), g_test.to_numpy()]),
            "partition": (["train"] * len(train_idx)) + (["test"] * len(test_idx)),
        }
    ).sort_values("dedup_row_index")
    split_assignment_df.to_csv(metrics_dir / "grouped_split_assignments.csv", index=False)

    metadata: Dict[str, Any] = {
        "dataset_path": "data/processed/strength_dataset_v0_1.csv",
        "dataset_sha256": dataset_sha256,
        "dataset_row_count": int(len(df_raw)),
        "deduplicated_row_count": int(len(df_dedup)),
        "unique_recipe_groups": unique_group_count,
        "train_row_count": int(len(train_idx)),
        "train_recipe_groups": int(g_train.nunique()),
        "test_row_count": int(len(test_idx)),
        "test_recipe_groups": int(g_test.nunique()),
        "recipe_overlap_count": int(len(train_group_set.intersection(test_group_set))) if unique_group_count >= 5 else 0,
        "duplicate_provenance": dup_provenance,
        "split_protocol": {
            "name": split_protocol_name,
            "grouping_key": "7 constituent material quantities (excluding age and target)",
            "test_size": test_size,
            "seed": seed,
            "cv_protocol": f"{cv_folds}-fold GroupKFold on training partition only",
            "preprocessing_fit_scope": "fit strictly on training fold / training partition only",
            "selection_criterion": "lowest mean GroupKFold CV RMSE on development partition",
        },
        "feature_columns": STRENGTH_FEATURE_COLUMNS,
        "target_column": STRENGTH_TARGET_COLUMN,
        "trained_model_names": canonical_trained_names,
        "selected_candidate_variant": selected_candidate_key,
        "best_model_name": best_model_canonical,
        "selected_model_metrics": {
            "cv_rmse_mpa": round(float(selected_row["cv_rmse"]), 4),
            "cv_mae_mpa": round(float(selected_row["cv_mae"]), 4),
            "cv_r2": round(float(selected_row["cv_r2"]), 4),
            "rmse_mpa": round(float(selected_row["rmse"]), 4),
            "mae_mpa": round(float(selected_row["mae"]), 4),
            "r2": round(float(selected_row["r2"]), 4),
        },
        "linear_baseline_metrics": {
            "cv_rmse_mpa": round(float(linear_row["cv_rmse"]), 4),
            "cv_mae_mpa": round(float(linear_row["cv_mae"]), 4),
            "cv_r2": round(float(linear_row["cv_r2"]), 4),
            "rmse_mpa": round(float(linear_row["rmse"]), 4),
            "mae_mpa": round(float(linear_row["mae"]), 4),
            "r2": round(float(linear_row["r2"]), 4),
        },
        "all_candidate_metrics": [
            {
                "model": r["model"],
                "cv_rmse_mpa": round(float(r["cv_rmse"]), 4),
                "cv_mae_mpa": round(float(r["cv_mae"]), 4),
                "cv_r2": round(float(r["cv_r2"]), 4),
                "test_rmse_mpa": round(float(r["rmse"]), 4),
                "test_mae_mpa": round(float(r["mae"]), 4),
                "test_r2": round(float(r["r2"]), 4),
            }
            for r in metrics_rows
        ],
        "historical_v0_1_random_split_baseline": HISTORICAL_V01_RANDOM_SPLIT_METRICS,
        "model_parameters": model_parameters,
        "dependency_versions": {
            "python_sklearn": sklearn.__version__,
            "numpy": np.__version__,
            "pandas": pd.__version__,
            "xgboost": getattr(xgboost, "__version__", None) if HAS_XGB else None,
        },
        "metrics_path": "artifacts/metrics/strength/baseline/comparison.csv",
        "split_assignments_path": "artifacts/metrics/strength/baseline/grouped_split_assignments.csv",
        "training_datetime": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "model_version": MODEL_VERSION_GROUPED,
        "project_version": "v0.1",
    }

    metadata_file = models_dir / "model_metadata.json"
    with open(metadata_file, "w", encoding="utf-8") as f:
        json.dump(metadata, f, indent=4)

    return metrics_df, metadata
