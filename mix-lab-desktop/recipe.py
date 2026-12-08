"""Single-recipe calculations for the Codex reference starter. See README.md."""

import math
from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal

from predictor import MODEL_SHA256, MODEL_VERSION, predict_strength


@dataclass(frozen=True)
class Ingredient:
    key: str
    name: str
    minimum: float
    maximum: float
    example: float       # kg per cubic metre
    unit_price: float    # USD per kg
    unit_carbon: float   # kg CO2e per kg


INGREDIENTS = (
    Ingredient("cement", "Cement", 102, 540, 350, 0.12, 0.90),
    Ingredient("blast_furnace_slag", "Blast-furnace slag", 0, 359.4, 0, 0.06, 0.07),
    Ingredient("fly_ash", "Fly ash", 0, 200.1, 0, 0.04, 0.01),
    Ingredient("water", "Water", 121.75, 247, 175, 0.002, 0.0003),
    Ingredient("superplasticizer", "Superplasticizer", 0, 32.2, 3.5, 2.50, 0.70),
    Ingredient("coarse_aggregate", "Coarse aggregate", 801, 1145, 1020, 0.015, 0.005),
    Ingredient("fine_aggregate", "Fine aggregate", 594, 992.6, 760, 0.020, 0.005),
)


def number(text, label):
    try:
        value = float(text)
    except (TypeError, ValueError):
        raise ValueError(f"Enter a number for {label}.") from None
    if not math.isfinite(value):
        raise ValueError(f"{label} must be a finite number.")
    return value


def factor(text, label):
    if not text.strip():
        return None
    value = number(text, label)
    if value < 0:
        raise ValueError(f"{label} must be zero or greater.")
    return value


def ingredient_total(quantities, factors):
    subtotal = Decimal(0)
    missing = []
    for key, quantity in quantities.items():
        rate = factors[key]
        if rate is None:
            if quantity > 0:
                missing.append(key)
        else:
            subtotal += Decimal(str(quantity)) * Decimal(str(rate))
    value = float(subtotal)
    if not math.isfinite(value):
        raise ValueError("A total is too large. Check the units of the factors.")
    return {"total": None if missing else value, "known_subtotal": value, "missing": missing}


def evaluate(rows, age_text):
    age = number(age_text, "curing age")
    if not age.is_integer() or not 1 <= age <= 365:
        raise ValueError("Curing age must be a whole number from 1 to 365 days.")

    quantities, prices, emissions = {}, {}, {}
    for item in INGREDIENTS:
        amount_text, price_text, carbon_text = rows[item.key]
        amount = number(amount_text, item.name)
        if not item.minimum <= amount <= item.maximum:
            raise ValueError(f"{item.name} must be between {item.minimum:g} and {item.maximum:g} kg/m³.")
        quantities[item.key] = amount
        prices[item.key] = factor(price_text, f"{item.name} price")
        emissions[item.key] = factor(carbon_text, f"{item.name} emissions factor")

    cement = quantities["cement"]
    binder = cement + quantities["blast_furnace_slag"] + quantities["fly_ash"]
    water_binder = quantities["water"] / binder
    if not 0.20 <= water_binder <= 1.00:
        raise ValueError("Water divided by cement, slag and fly ash together must be between 0.20 and 1.00.")

    return {
        "schema_version": 1,
        "evaluated_at_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "model_version": MODEL_VERSION,
        "model_sha256": MODEL_SHA256,
        "age_days": int(age),
        "ingredients_kg_per_m3": quantities,
        "prices_usd_per_kg": prices,
        "emissions_kg_co2e_per_kg": emissions,
        "strength_mpa": predict_strength(quantities, int(age)),
        "water_cement_ratio": quantities["water"] / cement,
        "water_binder_ratio": water_binder,
        "cost_usd_per_m3": ingredient_total(quantities, prices),
        "carbon_kg_co2e_per_m3": ingredient_total(quantities, emissions),
    }
