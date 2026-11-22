"""
Compressive strength prediction adapter layer.

Delegates inference to `astramix.models.strength.predict.predict_strength`
using the canonical 8-feature input contract (7 constituent materials + curing age).

Two entry points:
    predict(mix)               For the /predict-strength API route —
                               takes a validated MixComposition.
    predict_from_core_row(row) For internal callers (the optimizer)
                               that evaluate candidate rows within active bounds.

If the trained model artifact is missing or inference fails, this module raises
a 503 `ModelLoadError` or 500 `PredictionError` without fabricating fallback numbers.
"""
from app.adapters import mix_to_core_feature_row
from app.core.exceptions import ModelLoadError, PredictionError
from astramix.models.strength.predict import predict_strength, predict_strength_batch


def predict(mix) -> float:
    row = mix_to_core_feature_row(mix)
    return predict_from_core_row(row)


def predict_from_core_row(row: dict) -> float:
    """Predict strength directly from a core feature row."""
    try:
        result = predict_strength(row)
        return result["predicted_strength_mpa"]
    except RuntimeError as exc:
        msg = str(exc)
        if "missing or failed to load" in msg:
            raise ModelLoadError(msg) from exc
        raise PredictionError(
            "Strength prediction failed during model inference.",
            details={"reason": msg},
        ) from exc
    except Exception as exc:  # noqa: BLE001
        raise PredictionError(
            "Strength prediction failed.",
            details={"reason": str(exc)},
        ) from exc


def predict_batch_from_core_rows(rows: list[dict]) -> list[float]:
    """Predict strength for a batch of core feature rows in one vectorized model call."""
    try:
        return predict_strength_batch(rows)
    except RuntimeError as exc:
        msg = str(exc)
        if "missing or failed to load" in msg:
            raise ModelLoadError(msg) from exc
        raise PredictionError(
            "Batch strength prediction failed during model inference.",
            details={"reason": msg},
        ) from exc
    except Exception as exc:  # noqa: BLE001
        raise PredictionError(
            "Batch strength prediction failed.",
            details={"reason": str(exc)},
        ) from exc


def predict_with_trust(mix) -> dict:
    """Predict strength and return full metadata including trust warnings and errors."""
    row = mix_to_core_feature_row(mix)
    try:
        return predict_strength(row)
    except RuntimeError as exc:
        msg = str(exc)
        if "missing or failed to load" in msg:
            raise ModelLoadError(msg) from exc
        raise PredictionError(
            "Strength prediction failed during model inference.",
            details={"reason": msg},
        ) from exc
    except Exception as exc:  # noqa: BLE001
        raise PredictionError(
            "Strength prediction failed.",
            details={"reason": str(exc)},
        ) from exc


def predict_batch_from_core_rows(rows: list[dict]) -> list[float]:
    """Predict strength for a batch of core feature rows in one vectorized model call."""
    try:
        return predict_strength_batch(rows)
    except RuntimeError as exc:
        msg = str(exc)
        if "missing or failed to load" in msg:
            raise ModelLoadError(msg) from exc
        raise PredictionError(
            "Batch strength prediction failed during model inference.",
            details={"reason": msg},
        ) from exc
    except Exception as exc:  # noqa: BLE001
        raise PredictionError(
            "Batch strength prediction failed.",
            details={"reason": str(exc)},
        ) from exc

