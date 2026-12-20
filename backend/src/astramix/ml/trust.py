import json
from pathlib import Path
from typing import Any, Dict, List, Optional

CONFIDENCE_DISCLAIMER = (
    "Aggregate validation error from held-out grouped recipe testing provides context only; "
    "it is not a calibrated per-recipe confidence interval or probability guarantee, "
    "and min/max range checks alone do not prove joint in-distribution validity."
)


def get_default_models_dir() -> Path:
    astramix_root = Path(__file__).resolve().parents[1]  # src/astramix/
    project_root = astramix_root.parents[2]  # AstraMix-v0.1/
    return project_root / "artifacts" / "models" / "strength" / "baseline"


def get_default_envelope_path() -> Path:
    """Resolve the default path to training_envelope_v0_1.json."""
    return get_default_models_dir() / "training_envelope_v0_1.json"


def get_default_metadata_path() -> Path:
    """Resolve the default path to model_metadata.json."""
    return get_default_models_dir() / "model_metadata.json"


def load_model_metadata(path: Optional[Path | str] = None) -> Dict[str, Any]:
    """Load versioned model_metadata.json so reported metrics match the active artifact."""
    meta_path = Path(path) if path is not None else get_default_metadata_path()
    if meta_path.exists():
        try:
            with open(meta_path, "r", encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, dict):
                return data
        except (OSError, json.JSONDecodeError):
            pass
    return {}


def get_active_validation_metrics(metadata_path: Optional[Path | str] = None) -> Dict[str, Any]:
    """
    Obtain RMSE, MAE, R2, and model version directly from model_metadata.json.
    Falls back to grouped protocol defaults if metadata file is unavailable.
    """
    meta = load_model_metadata(metadata_path)
    sel = meta.get("selected_model_metrics", {})
    rmse = float(sel.get("rmse_mpa", 5.75))
    mae = float(sel.get("mae_mpa", 4.04))
    r2 = float(sel.get("r2", 0.8957))
    model_version = str(meta.get("model_version", meta.get("project_version", "v0.2-grouped")))
    return {
        "rmse_mpa": round(rmse, 2),
        "mae_mpa": round(mae, 2),
        "r2": round(r2, 4),
        "exact_rmse_mpa": rmse,
        "exact_mae_mpa": mae,
        "model_version": model_version,
    }


# Module-level accessors kept for compatibility, dynamically initialized from metadata
_ACTIVE_METRICS = get_active_validation_metrics()
RMSE_METRIC: float = _ACTIVE_METRICS["rmse_mpa"]
MAE_METRIC: float = _ACTIVE_METRICS["mae_mpa"]


def load_training_envelope(path: Path | str = None) -> Dict[str, Dict[str, float]]:
    """Loads the training envelope JSON metadata file."""
    if path is None:
        path = get_default_envelope_path()
    else:
        path = Path(path)

    if not path.exists():
        return {
            "cement": {"min": 102.0, "max": 540.0},
            "blast_furnace_slag": {"min": 0.0, "max": 359.4},
            "fly_ash": {"min": 0.0, "max": 200.1},
            "water": {"min": 121.75, "max": 247.0},
            "superplasticizer": {"min": 0.0, "max": 32.2},
            "coarse_aggregate": {"min": 801.0, "max": 1145.0},
            "fine_aggregate": {"min": 594.0, "max": 992.6},
            "age": {"min": 1.0, "max": 365.0},
        }

    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def check_training_envelope(mix: Dict[str, float], envelope: Dict[str, Dict[str, float]]) -> List[str]:
    """
    Compares mix properties (including 'age' or 'ageDays') against univariate training boundaries.
    Returns a list of explicit warnings for any out-of-range features.
    Note: Passing univariate min/max checks is a necessary boundary screen, not proof that a
    multi-ingredient combination lies inside the joint training distribution.
    """
    warnings = []
    mix_normalized = dict(mix)
    if "age" not in mix_normalized and "ageDays" in mix_normalized:
        mix_normalized["age"] = mix_normalized["ageDays"]

    for feature, range_bounds in envelope.items():
        val = mix_normalized.get(feature)
        if val is not None:
            min_val = range_bounds["min"]
            max_val = range_bounds["max"]
            if val < min_val or val > max_val:
                warnings.append(
                    f"Input value for {feature}={val} is outside the training range [{min_val}, {max_val}]. "
                    f"Prediction may be less reliable."
                )
    return warnings


def build_prediction_warnings(mix: Dict[str, float]) -> Dict[str, Any]:
    """Builds warning list, OOD status flag, and aggregate validation error context from active metadata."""
    envelope = load_training_envelope()
    warnings = check_training_envelope(mix, envelope)
    metrics = get_active_validation_metrics()
    is_ood = len(warnings) > 0
    return {
        "warnings": warnings,
        "is_out_of_distribution": is_ood,
        "estimated_error_rmse_mpa": metrics["rmse_mpa"],
        "estimated_error_mae_mpa": metrics["mae_mpa"],
        "confidence_note": CONFIDENCE_DISCLAIMER,
    }
