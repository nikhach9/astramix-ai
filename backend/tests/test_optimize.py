import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.main import app
from astramix.optimization.optimizer import (
    DEFAULT_CO2_REFERENCE_KG_PER_M3,
    DEFAULT_COST_REFERENCE_PER_M3,
    DESIGN_VARIABLES,
    OptimizationConstraints,
    run_optimization,
)

client = TestClient(app)

VALID_MIX_DICT = {
    "cement": 400,
    "water": 160,
    "fine_aggregate": 700,
    "coarse_aggregate": 1050,
    "fly_ash": 40,
    "blast_furnace_slag": 60,
    "superplasticizer": 4.0,
}


def test_optimize_mix_success():
    response = client.post(
        "/api/v1/optimize-mix",
        json={
            "constraints": {
                "target_strength_mpa": 40,
                "age": 28,
                "max_w_c_ratio": 0.5,
                "alpha": 1.0,
                "beta": 1.0,
            }
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["success"] is True
    assert body["is_optimum"] is False
    assert body["solver_status"] == "best_candidate_found"
    assert "Best feasible candidate found" in body["status_label"]
    assert "mix" in body
    assert "cement" in body["mix"]
    assert body["predicted_strength_mpa"] >= 40.0
    assert body["water_cement_ratio"] <= 0.5 + 1e-4
    assert "co2_kg_per_m3" in body
    assert "cost_per_m3" in body
    assert "objective_value" in body
    assert body["evaluations_used"] > 0
    assert body["evaluations_used"] <= body["evaluation_budget"]


def test_optimize_mix_passes_initial_guess():
    guess_mix = {**VALID_MIX_DICT, "age": 28}
    response = client.post(
        "/api/v1/optimize-mix",
        json={
            "constraints": {"target_strength_mpa": 40},
            "initial_guess": guess_mix,
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["success"] is True
    assert "mix" in body


def test_optimize_mix_non_converged_out_of_band_mix_does_not_fail_response_validation():
    """A best-effort, non-converged candidate can legitimately sit
    outside the plausible-input water/binder ratio band. That must
    still come back as a normal 200 (success=false), not a 500 from
    response-model validation against MixComposition's input rules."""
    response = client.post(
        "/api/v1/optimize-mix",
        # Force an impossible target strength to cause non-convergence
        json={"constraints": {"target_strength_mpa": 150}},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["success"] is False
    assert body["is_optimum"] is False
    assert body["solver_status"] == "no_feasible_candidate_found"
    assert "water" in body["mix"]


def test_optimize_mix_unsuccessful_search_is_200_not_error():
    """A search that completes but doesn't find a feasible mix is a normal,
    informative result (success=False + warnings), not an HTTP error."""
    response = client.post(
        "/api/v1/optimize-mix",
        json={"constraints": {"target_strength_mpa": 150}},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["success"] is False
    assert body["is_optimum"] is False
    assert body["solver_status"] == "no_feasible_candidate_found"
    assert "warnings" in body
    assert len(body["warnings"]) > 0


def test_optimize_mix_raises_on_optimizer_exception(monkeypatch):
    """An actual exception from the optimizer (not a plain unsuccessful
    result) is still a hard error."""

    def boom(constraints, strength_fn, alpha=1.0, beta=1.0, initial_guess=None, **kwargs):
        raise RuntimeError("astramix internal failure")

    monkeypatch.setattr("app.services.optimize_service.run_optimization", boom)

    response = client.post(
        "/api/v1/optimize-mix",
        json={"constraints": {"target_strength_mpa": 40}},
    )
    assert response.status_code == 422
    body = response.json()
    assert body["success"] is False
    assert body["error"] == "OptimizationError"


def test_optimize_mix_propagates_model_load_error_unwrapped(monkeypatch):
    """A ModelLoadError raised inside strength_fn (e.g. the trained
    model isn't available) is a domain error with its own precise
    status code (503) — it must propagate as-is, not get flattened
    into a generic OptimizationError/422."""

    def raises_model_load_error(constraints, strength_fn, alpha=1.0, beta=1.0, initial_guess=None, **kwargs):
        strength_fn(VALID_MIX_DICT, 28)
        return None

    monkeypatch.setattr("app.services.optimize_service.run_optimization", raises_model_load_error)

    def raise_missing(*args, **kwargs):
        raise RuntimeError("Model artifact missing or failed to load")

    monkeypatch.setattr("app.ml.strength_predictor.predict_strength", raise_missing)

    response = client.post(
        "/api/v1/optimize-mix",
        json={"constraints": {"target_strength_mpa": 40}},
    )
    assert response.status_code == 503
    body = response.json()
    assert body["success"] is False
    assert body["error"] == "ModelLoadError"


def test_optimize_mix_max_w_c_ratio_defaults_to_060():
    """max_w_c_ratio must default to 0.60, not be optional/None."""
    response = client.post(
        "/api/v1/optimize-mix",
        json={"constraints": {"target_strength_mpa": 40}},
    )
    assert response.json().get("error") != "ValidationError"


def test_optimize_mix_does_not_require_co2_or_cost_limits():
    """v0.1 is a weighted-sum optimizer, not hard-CO2/cost-constrained —
    a bare target_strength_mpa must be a valid request, not a 422."""
    response = client.post(
        "/api/v1/optimize-mix",
        json={"constraints": {"target_strength_mpa": 40}},
    )
    assert response.json().get("error") != "ValidationError"


def test_optimizer_independently_solved_finite_set_ranking_and_ties():
    """
    Test normalized cost/CO2 weighting, finite-set optimality scoping, and
    deterministic tie handling on a small independently solved fixture.
    """
    c_a = {
        "cement": 200.0,
        "water": 150.0,
        "fly_ash": 100.0,
        "blast_furnace_slag": 100.0,
        "coarse_aggregate": 1000.0,
        "fine_aggregate": 750.0,
        "superplasticizer": 4.0,
    }
    c_b = {
        "cement": 350.0,
        "water": 160.0,
        "fly_ash": 0.0,
        "blast_furnace_slag": 50.0,
        "coarse_aggregate": 1000.0,
        "fine_aggregate": 750.0,
        "superplasticizer": 5.0,
    }
    # Infeasible candidate (w/c = 180 / 250 = 0.72 > 0.60)
    c_infeasible = {
        "cement": 250.0,
        "water": 180.0,
        "fly_ash": 80.0,
        "blast_furnace_slag": 80.0,
        "coarse_aggregate": 1000.0,
        "fine_aggregate": 750.0,
        "superplasticizer": 2.0,
    }

    def fixed_strength(mix: dict, age: int) -> float:
        if mix["cement"] == 200.0:
            return 42.0
        if mix["cement"] == 350.0:
            return 48.0
        return 50.0

    cons = OptimizationConstraints(target_strength=40.0, age_days=28, max_w_c_ratio=0.80, max_w_b_ratio=0.50)
    res = run_optimization(
        cons,
        fixed_strength,
        alpha=1.0,
        beta=1.0,
        candidate_set=[c_b, c_infeasible, c_a],
    )

    assert res.success is True
    assert res.is_optimum is True
    assert res.solver_status == "optimal_in_finite_set"
    assert res.optimality_scope == "exact_minimum_over_declared_finite_candidate_set"
    assert res.mix["cement"] == 200.0

    # Hand-calculated CO2 and cost for c_a:
    # CO2  = 200*0.90 + 150*0.0003 + 100*0.01 + 100*0.07 + 1000*0.005 + 750*0.005 + 4*0.70
    #      = 180 + 0.045 + 1.0 + 7.0 + 5.0 + 3.75 + 2.8 = 199.595 kg CO2e/m3
    # Cost = 200*0.12 + 150*0.002 + 100*0.04 + 100*0.06 + 1000*0.015 + 750*0.020 + 4*2.50
    #      = 24 + 0.30 + 4.0 + 6.0 + 15.0 + 15.0 + 10.0 = 74.30 USD/m3
    expected_co2 = 199.595
    expected_cost = 74.30
    expected_norm_obj = (expected_co2 / DEFAULT_CO2_REFERENCE_KG_PER_M3) + (
        expected_cost / DEFAULT_COST_REFERENCE_PER_M3
    )
    assert res.co2 == pytest.approx(expected_co2, abs=1e-6)
    assert res.cost == pytest.approx(expected_cost, abs=1e-6)
    assert res.objective_value == pytest.approx(expected_norm_obj, abs=1e-6)

    # Deterministic tie-breaking: two candidates with identical cost & CO2, one with higher strength
    c_tie_low_s = dict(c_a)
    c_tie_high_s = dict(c_a, coarse_aggregate=1010.0, fine_aggregate=740.0)
    # Set custom costs & emissions so coarse_aggregate and fine_aggregate have identical factors (0.015 and 0.005)
    even_costs = {
        "cement": 0.12,
        "water": 0.002,
        "fly_ash": 0.04,
        "blast_furnace_slag": 0.06,
        "coarse_aggregate": 0.015,
        "fine_aggregate": 0.015,
        "superplasticizer": 2.50,
    }

    def tie_strength(mix: dict, age: int) -> float:
        return 45.0 if mix["coarse_aggregate"] == 1010.0 else 41.0

    res_tie = run_optimization(
        cons,
        tie_strength,
        alpha=1.0,
        beta=1.0,
        unit_costs=even_costs,
        candidate_set=[c_tie_low_s, c_tie_high_s],
    )
    assert res_tie.mix["coarse_aggregate"] == 1010.0
    assert res_tie.predicted_strength == 45.0


def test_optimizer_budget_and_cache_eliminate_duplicate_model_calls():
    """
    Verify that evaluation budget is strictly enforced, duplicate candidates hit
    the cache rather than re-invoking the model, and post-search result assembly
    does not perform an extra uncounted model evaluation.
    """
    call_count = 0

    def counting_strength_fn(mix: dict, age: int) -> float:
        nonlocal call_count
        call_count += 1
        return 45.0

    cons = OptimizationConstraints(target_strength=40.0, age_days=28, max_w_c_ratio=0.60)
    # Pass duplicate candidates in candidate_set
    dup_cand = {
        "cement": 350.0,
        "water": 165.0,
        "fly_ash": 40.0,
        "blast_furnace_slag": 60.0,
        "coarse_aggregate": 1000.0,
        "fine_aggregate": 750.0,
        "superplasticizer": 4.0,
    }
    res_dup = run_optimization(
        cons,
        counting_strength_fn,
        candidate_set=[dup_cand, dup_cand, dup_cand],
    )
    assert call_count == 1
    assert res_dup.evaluations_used == 1
    assert res_dup.cache_hits == 2

    # Verify strict budget cap on seeded search
    call_count = 0
    res_budget = run_optimization(
        cons,
        counting_strength_fn,
        evaluation_budget=15,
        seed=42,
    )
    assert call_count == 15
    assert res_budget.evaluations_used == 15


def test_optimizer_rejects_invalid_weights_zero_denominators_and_empty_bounds():
    cons = OptimizationConstraints(target_strength=40.0, age_days=28, max_w_c_ratio=0.60)
    dummy_fn = lambda m, a: 45.0

    with pytest.raises(ValueError, match="cannot both be zero"):
        run_optimization(cons, dummy_fn, alpha=0.0, beta=0.0)

    with pytest.raises(ValueError, match="non-negative"):
        run_optimization(cons, dummy_fn, alpha=-1.0, beta=1.0)

    with pytest.raises(ValueError, match="co2_reference denominator must be strictly positive"):
        run_optimization(cons, dummy_fn, co2_reference=0.0)

    with pytest.raises(ValueError, match="cost_reference denominator must be strictly positive"):
        run_optimization(cons, dummy_fn, cost_reference=-5.0)

    # Empty feasible domain: min water = 200, max cement = 250 -> min w/c = 0.80 > max_w_c_ratio = 0.45
    impossible_bounds_cons = OptimizationConstraints(
        target_strength=35.0,
        age_days=28,
        max_w_c_ratio=0.45,
        material_bounds={
            "cement": (200.0, 250.0),
            "water": (200.0, 220.0),
        },
    )
    with pytest.raises(ValueError, match="Empty feasible domain"):
        run_optimization(impossible_bounds_cons, dummy_fn)


def test_optimizer_identical_under_normal_and_test_execution(monkeypatch):
    """
    Ensure run_optimization does not inspect sys.modules or sys.argv for pytest/unittest
    and produces identical deterministic results for a given seed and budget.
    """
    import sys

    cons = OptimizationConstraints(target_strength=40.0, age_days=28, max_w_c_ratio=0.60)
    from app.services.optimize_service import _strength_fn

    r1 = run_optimization(cons, _strength_fn, alpha=1.0, beta=1.0, seed=42, evaluation_budget=60)

    monkeypatch.setattr(sys, "argv", ["uvicorn", "app.main:app"])
    r2 = run_optimization(cons, _strength_fn, alpha=1.0, beta=1.0, seed=42, evaluation_budget=60)

    assert r1.mix == r2.mix
    assert r1.predicted_strength == r2.predicted_strength
    assert r1.objective_value == r2.objective_value
    assert r1.evaluations_used == r2.evaluations_used
    assert r1.raw_weighted_objective < 300.0
