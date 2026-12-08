"""Selected-reference rating rules for the desktop Mix Lab."""

import math
from decimal import Decimal, ROUND_HALF_UP, localcontext

from predictor import predict_strength
from recipe import evaluate, ingredient_total, number


# validation_metrics.rmse from AstraMix's grouped_v1/model_metadata.json
GROUPED_RMSE = 5.491270979744762
OPC_380 = {
    "cement": 380, "blast_furnace_slag": 0, "fly_ash": 0,
    "water": 175, "superplasticizer": 2.5,
    "coarse_aggregate": 1040, "fine_aggregate": 760,
}
SLIDER_STEPS = {
    "cement": 1, "blast_furnace_slag": 1, "fly_ash": 1, "water": 0.5,
    "superplasticizer": 0.1, "coarse_aggregate": 1, "fine_aggregate": 1,
}


def slider_value(position, lower, upper, step):
    """The final tick reaches the real upper bound even for a partial last step."""
    tick = max(0, math.floor(float(position) + 0.5))
    value = Decimal(str(lower)) + tick * Decimal(str(step))
    return float(min(value, Decimal(str(upper))))


def slider_position(value, lower, upper, step):
    """Locate a typed value without rounding the number in the entry."""
    span = (Decimal(str(upper)) - Decimal(str(lower))) / Decimal(str(step))
    position = (Decimal(str(value)) - Decimal(str(lower))) / Decimal(str(step))
    whole = int(span)
    if position > whole and span != whole:
        position = whole + (position - whole) / (span - whole)
    return float(position)


def hundredths(value):
    value = Decimal(str(value))
    with localcontext() as context:
        context.prec = max(28, value.adjusted() + 4)
        return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def strength_rating(predicted, target):
    if target is None:
        return "No target"
    margin = hundredths(predicted) - hundredths(target)
    if margin < 0:
        return "Poor"
    if margin < Decimal(str(GROUPED_RMSE)):
        return "Normal"
    return "Good"


def compare_total(current, reference, tolerance):
    result = {"rating": None, "reference_total": reference["total"], "difference_pct": None}
    if current["total"] is None:
        result["rating"] = "Incomplete estimate"
        return result
    if reference["total"] is None or hundredths(reference["total"]) == 0:
        result["rating"] = "No comparable reference"
        return result

    baseline = hundredths(reference["total"])
    change = hundredths(100 * (hundredths(current["total"]) - baseline) / baseline)
    if not math.isfinite(float(change)):
        raise ValueError("The percentage difference is too large. Check the unit factors.")
    band = Decimal(str(tolerance))
    rating = "Normal"
    if change < -band:
        rating = "Good"
    elif change > band:
        rating = "Poor"
    result.update(rating=rating, difference_pct=float(change))
    return result


def assess(rows, age, target_text, tolerance_text, reference, reference_name):
    target = number(target_text, "target strength") if target_text.strip() else None
    if target is not None and not 0 < target <= 150:
        raise ValueError("Target strength must be above 0 and at most 150 MPa, or blank.")
    tolerance = number(tolerance_text, "reference tolerance")
    if not 0 <= tolerance <= 50:
        raise ValueError("Reference tolerance must be between 0 and 50%.")

    report = evaluate(rows, age)
    cost = ingredient_total(reference, report["prices_usd_per_kg"])
    carbon = ingredient_total(reference, report["emissions_kg_co2e_per_kg"])
    report["reference_comparison"] = {
        "name": reference_name,
        "ingredients_kg_per_m3": dict(reference),
        "age_days": report["age_days"],
        "reference_strength_mpa": predict_strength(reference, report["age_days"]),
        "target_mpa": target,
        "validation_rmse_mpa": GROUPED_RMSE,
        "strength_rating": strength_rating(report["strength_mpa"], target),
        "tolerance_pct": tolerance,
        "cost": compare_total(report["cost_usd_per_m3"], cost, tolerance),
        "carbon": compare_total(report["carbon_kg_co2e_per_m3"], carbon, tolerance),
    }
    return report
