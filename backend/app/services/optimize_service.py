"""
Orchestration layer for mix optimization.
"""
import numpy as np
from astramix.optimization.optimizer import (
    DEFAULT_CO2_REFERENCE_KG_PER_M3,
    DEFAULT_COST_REFERENCE_PER_M3,
    DEFAULT_SEARCH_BUDGET,
    DEFAULT_SEARCH_SEED,
    DESIGN_VARIABLES,
    SEARCH_METHOD_ID,
    OptimizationConstraints as AstraMixOptimizationConstraints,
    run_optimization,
)

from app.core.exceptions import AstraMixError, OptimizationError
from app.ml import strength_predictor
from app.schemas.common import MixComposition
from app.schemas.optimize import OptimizeMixRequest, OptimizeMixResponse, OptimizedMixResult


def _strength_fn(material_quantities: dict, age_days: int) -> float:
    row = dict(material_quantities)
    row["age"] = int(age_days)
    return strength_predictor.predict_from_core_row(row)


def _batch_strength_fn(material_quantities_list: list[dict], age_days: int) -> list[float]:
    rows = []
    for mq in material_quantities_list:
        r = dict(mq)
        r["age"] = int(age_days)
        rows.append(r)
    return strength_predictor.predict_batch_from_core_rows(rows)


def _initial_guess_vector(mix: MixComposition) -> np.ndarray:
    return np.array([float(getattr(mix, field)) for field in DESIGN_VARIABLES], dtype=float)


def optimize_mix(request: OptimizeMixRequest) -> OptimizeMixResponse:
    constraints = request.constraints

    mat_bounds = None
    if constraints.material_bounds:
        mat_bounds = {
            var: (float(rng.min), float(rng.max))
            for var, rng in constraints.material_bounds.items()
        }

    astramix_constraints = AstraMixOptimizationConstraints(
        target_strength=float(constraints.target_strength_mpa),
        age_days=int(constraints.age),
        max_w_c_ratio=float(constraints.max_w_c_ratio),
        max_w_b_ratio=float(constraints.max_w_b_ratio) if constraints.max_w_b_ratio is not None else None,
        material_bounds=mat_bounds,
    )

    initial_guess = (
        _initial_guess_vector(request.initial_guess)
        if request.initial_guess is not None
        else None
    )

    seed = int(getattr(constraints, "seed", DEFAULT_SEARCH_SEED))
    eval_budget = getattr(constraints, "evaluation_budget", None)

    try:
        result = run_optimization(
            astramix_constraints,
            _strength_fn,
            batch_strength_fn=_batch_strength_fn,
            alpha=float(constraints.alpha),
            beta=float(constraints.beta),
            initial_guess=initial_guess,
            unit_costs=request.unit_costs,
            emission_factors=request.emission_factors,
            seed=seed,
            evaluation_budget=int(eval_budget) if eval_budget is not None else None,
        )
    except AstraMixError:
        raise
    except Exception as exc:  # noqa: BLE001
        raise OptimizationError(
            "Mix optimization failed.",
            details={"reason": str(exc)},
        ) from exc

    mix_dict = {k: round(float(v), 2) for k, v in result.mix.items()}
    mix_dict["age"] = int(constraints.age)

    wc_ratio = getattr(result, "water_cement_ratio", None)
    if wc_ratio is None:
        wc_ratio = round(mix_dict["water"] / mix_dict["cement"], 4) if mix_dict["cement"] > 0 else 0.0
    wb_ratio = getattr(result, "water_binder_ratio", None)
    if wb_ratio is None:
        binder = mix_dict["cement"] + mix_dict["fly_ash"] + mix_dict["blast_furnace_slag"]
        wb_ratio = round(mix_dict["water"] / binder, 4) if binder > 0 else 0.0

    is_optimum = getattr(result, "is_optimum", False)
    solver_status = getattr(
        result,
        "solver_status",
        "best_candidate_found" if result.success else "no_feasible_candidate_found",
    )
    status_label = getattr(
        result,
        "status_label",
        "Best feasible candidate found within search budget"
        if result.success
        else "No feasible candidate found within the search budget",
    )
    failure_reason = getattr(
        result,
        "failure_reason",
        None if result.success else "No feasible candidate found within the search budget.",
    )

    return OptimizeMixResponse(
        success=bool(result.success),
        is_optimum=bool(is_optimum),
        solver_status=solver_status,
        status_label=status_label,
        failure_reason=failure_reason,
        mix=OptimizedMixResult(**mix_dict),
        predicted_strength_mpa=round(float(result.predicted_strength), 2),
        water_cement_ratio=round(float(wc_ratio), 4),
        water_binder_ratio=round(float(wb_ratio), 4),
        co2_kg_per_m3=round(float(result.co2), 3),
        cost_per_m3=round(float(result.cost), 2),
        objective_value=round(float(result.objective_value), 4),
        raw_weighted_objective=round(float(getattr(result, "raw_weighted_objective", 0.0)), 4),
        normalized_co2=round(float(getattr(result, "normalized_co2", 0.0)), 6),
        normalized_cost=round(float(getattr(result, "normalized_cost", 0.0)), 6),
        co2_reference_kg_per_m3=float(
            getattr(result, "co2_reference_kg_per_m3", DEFAULT_CO2_REFERENCE_KG_PER_M3)
        ),
        cost_reference_per_m3=float(
            getattr(result, "cost_reference_per_m3", DEFAULT_COST_REFERENCE_PER_M3)
        ),
        search_method=str(getattr(result, "search_method", SEARCH_METHOD_ID)),
        seed=int(getattr(result, "seed", seed)),
        evaluation_budget=int(getattr(result, "evaluation_budget", DEFAULT_SEARCH_BUDGET)),
        evaluations_used=int(getattr(result, "evaluations_used", 0)),
        cache_hits=int(getattr(result, "cache_hits", 0)),
        search_completed=bool(getattr(result, "search_completed", True)),
        optimality_scope=str(
            getattr(result, "optimality_scope", "heuristic_bounded_sample_no_global_guarantee")
        ),
        warnings=list(result.warnings),
    )
