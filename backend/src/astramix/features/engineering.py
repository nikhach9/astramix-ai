"""
Canonical 8-feature identity projection for concrete strength prediction.

The trained strength regression models (LinearRegression, RandomForest,
GradientBoosting, XGBoost) operate directly on the 8 canonical physical inputs
defined in `STRENGTH_FEATURE_COLUMNS` without synthetic interaction columns:
  1. cement (kg/m³)
  2. blast_furnace_slag (kg/m³)
  3. fly_ash (kg/m³)
  4. water (kg/m³)
  5. superplasticizer (kg/m³)
  6. coarse_aggregate (kg/m³)
  7. fine_aggregate (kg/m³)
  8. age (days)
"""
import pandas as pd

from astramix.data.schema import STRENGTH_FEATURE_COLUMNS


def engineer_features(df: pd.DataFrame) -> pd.DataFrame:
    """
    Validate and return a copy of the DataFrame projected onto the canonical
    8-feature column order expected by the trained strength model artifact.
    """
    missing = [col for col in STRENGTH_FEATURE_COLUMNS if col not in df.columns]
    if missing:
        raise ValueError(f"Missing required strength feature columns: {missing}")
    return df[STRENGTH_FEATURE_COLUMNS].copy()
