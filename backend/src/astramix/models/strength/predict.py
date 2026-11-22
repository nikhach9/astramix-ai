"""
Compressive strength inference and model artifact caching.
"""
from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence

import joblib
import numpy as np
import pandas as pd

from astramix.data.schema import STRENGTH_FEATURE_COLUMNS
from astramix.domain.input_schema import (
    compute_water_binder_ratio,
    compute_water_cement_ratio,
)
from astramix.ml.trust import build_prediction_warnings, get_active_validation_metrics

logger = logging.getLogger(__name__)

# Cache keyed by resolved base directory -> resolved model path
_BEST_MODEL_PATH_CACHE: Dict[str, Path] = {}
# Cache keyed by resolved model path -> loaded estimator
_MODEL_CACHE: Dict[str, Any] = {}


def clear_model_caches() -> None:
    """Clear path and loaded-model caches (useful for testing and artifact reloads)."""
    _BEST_MODEL_PATH_CACHE.clear()
    _MODEL_CACHE.clear()


def get_best_model_path(base_dir: Path) -> Path:
    """
    Read model_metadata.json inside `base_dir` to determine the selected model
    artifact path, falling back to `xgboost.joblib`.
    """
    base_key = str(base_dir.resolve())
    if base_key in _BEST_MODEL_PATH_CACHE:
        return _BEST_MODEL_PATH_CACHE[base_key]

    metadata_path = base_dir / "model_metadata.json"
    if metadata_path.exists():
        try:
            with open(metadata_path, "r", encoding="utf-8") as f:
                metadata = json.load(f)
            best = str(metadata.get("best_model_name", "xgboost")).strip().lower()
            resolved = base_dir / f"{best}.joblib"
            _BEST_MODEL_PATH_CACHE[base_key] = resolved
            return resolved
        except (OSError, json.JSONDecodeError, TypeError, ValueError) as exc:
            logger.warning("Failed to parse %s (%s); falling back to xgboost.joblib.", metadata_path, exc)

    fallback = base_dir / "xgboost.joblib"
    _BEST_MODEL_PATH_CACHE[base_key] = fallback
    return fallback


def _load_cached_model(model_path: Path) -> Any:
    if not model_path.exists():
        raise RuntimeError(f"Model artifact missing or failed to load: {model_path}")

    resolved_path = str(model_path.resolve())
    if resolved_path not in _MODEL_CACHE:
        try:
            loaded_model = joblib.load(model_path)
        except Exception as exc:
            raise RuntimeError(f"Model artifact missing or failed to load: {exc}") from exc

        if hasattr(loaded_model, "set_params"):
            try:
                loaded_model.set_params(n_jobs=1)
            except (ValueError, TypeError):
                pass
        _MODEL_CACHE[resolved_path] = loaded_model
    return _MODEL_CACHE[resolved_path]


def predict_strength(
    mix_input: Dict[str, float],
    model_path: Optional[str | Path] = None,
) -> Dict[str, Any]:
    """
    Predict concrete compressive strength (MPa) from an 8-feature mix dictionary.
    """
    if "slag" in mix_input:
        raise ValueError("Invalid material name 'slag'. Use 'blast_furnace_slag'.")

    missing = [col for col in STRENGTH_FEATURE_COLUMNS if col not in mix_input]
    if missing:
        raise ValueError(f"Missing required mix inputs: {missing}")

    if model_path is None:
        backend_root = Path(__file__).resolve().parents[4]
        project_root = backend_root.parent
        base_dir = project_root / "artifacts" / "models" / "strength" / "baseline"
        resolved_model_path = get_best_model_path(base_dir)
    else:
        resolved_model_path = Path(model_path)

    model = _load_cached_model(resolved_model_path)

    features_df = pd.DataFrame(
        [[float(mix_input[col]) for col in STRENGTH_FEATURE_COLUMNS]],
        columns=STRENGTH_FEATURE_COLUMNS,
    )

    try:
        raw_pred = float(model.predict(features_df)[0])
        pred_value = max(0.0, raw_pred)
    except Exception as exc:
        raise RuntimeError(f"Model prediction failed: {exc}") from exc

    water = float(mix_input["water"])
    cement = float(mix_input["cement"])
    slag = float(mix_input["blast_furnace_slag"])
    ash = float(mix_input["fly_ash"])
    age = float(mix_input["age"])

    water_cement_ratio = compute_water_cement_ratio(water, cement) if cement > 0 else 0.0
    binder = cement + slag + ash
    water_binder_ratio = compute_water_binder_ratio(water, cement, slag, ash) if binder > 0 else 0.0

    trust_info = build_prediction_warnings(mix_input)
    active_metrics = get_active_validation_metrics()

    return {
        "success": True,
        "predicted_strength_mpa": pred_value,
        "age": age,
        "water_cement_ratio": water_cement_ratio,
        "water_binder_ratio": water_binder_ratio,
        "model_version": active_metrics.get("model_version", "v0.1"),
        **trust_info,
    }


def predict_strength_batch(
    mix_inputs: Sequence[Dict[str, float]],
    model_path: Optional[str | Path] = None,
) -> List[float]:
    """
    Vectorized batch compressive strength prediction for a sequence of mix dictionaries.
    Eliminates per-candidate DataFrame creation and XGBoost call overhead during
    bounded candidate search while preserving exact numerical equivalence.
    """
    if not mix_inputs:
        return []

    if model_path is None:
        backend_root = Path(__file__).resolve().parents[4]
        project_root = backend_root.parent
        base_dir = project_root / "artifacts" / "models" / "strength" / "baseline"
        resolved_model_path = get_best_model_path(base_dir)
    else:
        resolved_model_path = Path(model_path)

    model = _load_cached_model(resolved_model_path)

    rows = []
    for mix in mix_inputs:
        if "slag" in mix:
            raise ValueError("Invalid material name 'slag'. Use 'blast_furnace_slag'.")
        missing = [col for col in STRENGTH_FEATURE_COLUMNS if col not in mix]
        if missing:
            raise ValueError(f"Missing required mix inputs: {missing}")
        rows.append([float(mix[col]) for col in STRENGTH_FEATURE_COLUMNS])

    features_df = pd.DataFrame(rows, columns=STRENGTH_FEATURE_COLUMNS)
    try:
        raw_preds = np.asarray(model.predict(features_df), dtype=float)
        return [max(0.0, float(v)) for v in raw_preds]
    except Exception as exc:
        raise RuntimeError(f"Model batch prediction failed: {exc}") from exc
