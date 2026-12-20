"""Request/response schemas for POST /optimize-mix and POST /mix-lab/optimize."""
from typing import Any, Dict, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.schemas.common import MixComposition
from astramix.domain.input_schema import (
    ACTIVE_FEATURE_BOUNDS,
    MATERIAL_FEATURE_ORDER,
    parse_strict_finite_float,
    parse_strict_integer_age,
)
from astramix.optimization.optimizer import (
    DEFAULT_CO2_REFERENCE_KG_PER_M3,
    DEFAULT_COST_REFERENCE_PER_M3,
    DEFAULT_SEARCH_BUDGET,
    DEFAULT_SEARCH_SEED,
    SEARCH_METHOD_ID,
)


class MaterialBoundRange(BaseModel):
    model_config = ConfigDict(extra="forbid")
    min: Any
    max: Any

    @field_validator("min", "max", mode="before")
    @classmethod
    def _validate_bound_num(cls, v: Any, info) -> float:
        return parse_strict_finite_float(v, info.field_name, f"Material bound {info.field_name}")


class OptimizationConstraints(BaseModel):
    model_config = ConfigDict(extra="forbid")

    target_strength_mpa: Any = Field(..., description="Target compressive strength in MPa (> 0)")
    age: Any = Field(28, description="Curing age to optimize for (integer days, 1 to 365)")
    max_w_c_ratio: Any = Field(
        0.60, description="Maximum water/cement ratio (water / cement)"
    )
    max_w_b_ratio: Optional[Any] = Field(
        None, description="Optional maximum water/binder ratio (water / total binder, 0.20 to 1.00)"
    )
    alpha: Any = Field(1.0, description="Dimensionless weight on normalized CO2 term (>= 0)")
    beta: Any = Field(1.0, description="Dimensionless weight on normalized cost term (>= 0)")
    material_bounds: Optional[Dict[str, MaterialBoundRange]] = Field(
        None, description="Optional narrower per-material bounds within the active schema limits"
    )
    seed: Any = Field(
        DEFAULT_SEARCH_SEED, description="Deterministic pseudorandom seed for candidate search"
    )
    evaluation_budget: Optional[Any] = Field(
        None, description="Maximum unique strength model evaluations allowed (default 120)"
    )

    @field_validator("target_strength_mpa", mode="before")
    @classmethod
    def _validate_target_strength(cls, v: Any) -> float:
        val = parse_strict_finite_float(v, "target_strength_mpa", "Target compressive strength")
        if val <= 0 or val > 150.0:
            raise ValueError("Target compressive strength (target_strength_mpa) must be in (0, 150] MPa.")
        return float(val)

    @field_validator("age", mode="before")
    @classmethod
    def _validate_age(cls, v: Any) -> int:
        val = parse_strict_integer_age(v, "age", "Curing age")
        min_age = int(ACTIVE_FEATURE_BOUNDS["age"]["min"])
        max_age = int(ACTIVE_FEATURE_BOUNDS["age"]["max"])
        if val < min_age or val > max_age:
            raise ValueError(f"Curing age (age) must be an integer between {min_age} and {max_age} days.")
        return int(val)

    @field_validator("max_w_c_ratio", mode="before")
    @classmethod
    def _validate_max_wc(cls, v: Any) -> float:
        val = parse_strict_finite_float(v, "max_w_c_ratio", "Max water/cement ratio")
        if val <= 0 or val > 2.0:
            raise ValueError("max_w_c_ratio must be in (0.0, 2.0].")
        return float(val)

    @field_validator("max_w_b_ratio", mode="before")
    @classmethod
    def _validate_max_wb(cls, v: Any) -> Optional[float]:
        if v is None:
            return None
        val = parse_strict_finite_float(v, "max_w_b_ratio", "Max water/binder ratio")
        if val < 0.20 or val > 1.00:
            raise ValueError("max_w_b_ratio must be within the plausible range [0.20, 1.00].")
        return float(val)

    @field_validator("alpha", "beta", mode="before")
    @classmethod
    def _validate_weight(cls, v: Any, info) -> float:
        val = parse_strict_finite_float(v, info.field_name, f"Objective weight {info.field_name}")
        if val < 0:
            raise ValueError(f"Objective weight '{info.field_name}' cannot be negative.")
        return float(val)

    @field_validator("seed", mode="before")
    @classmethod
    def _validate_seed(cls, v: Any) -> int:
        if v is None:
            return DEFAULT_SEARCH_SEED
        return parse_strict_integer_age(v, "seed", "Search seed")

    @field_validator("evaluation_budget", mode="before")
    @classmethod
    def _validate_budget(cls, v: Any) -> Optional[int]:
        if v is None:
            return None
        val = parse_strict_integer_age(v, "evaluation_budget", "Evaluation budget")
        if val < 1 or val > 2000:
            raise ValueError("evaluation_budget must be an integer between 1 and 2000.")
        return val

    @model_validator(mode="after")
    def _validate_weights_and_bounds(self) -> "OptimizationConstraints":
        if float(self.alpha) == 0.0 and float(self.beta) == 0.0:
            raise ValueError("Objective weights alpha and beta cannot both be zero.")
        if self.material_bounds:
            for var, rng in self.material_bounds.items():
                if var not in MATERIAL_FEATURE_ORDER:
                    raise ValueError(f"Unknown material '{var}' in material_bounds.")
                spec = ACTIVE_FEATURE_BOUNDS[var]
                s_min = float(spec["min"])
                s_max = float(spec["max"])
                u_min = float(rng.min)
                u_max = float(rng.max)
                if u_min > u_max:
                    raise ValueError(
                        f"Material bound for '{var}' has min ({u_min}) > max ({u_max})."
                    )
                if u_min < s_min or u_max > s_max:
                    raise ValueError(
                        f"Material bound for '{var}' [{u_min}, {u_max}] is outside the validated "
                        f"training range [{s_min}, {s_max}] {spec['unit']}."
                    )
        return self


class OptimizeMixRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    constraints: OptimizationConstraints
    initial_guess: Optional[MixComposition] = Field(
        None, description="Optional starting point for the optimizer"
    )
    unit_costs: Optional[Dict[str, Optional[float]]] = Field(
        None, description="Optional per-kg material cost overrides"
    )
    emission_factors: Optional[Dict[str, Optional[float]]] = Field(
        None, description="Optional per-kg embodied CO2 factor overrides"
    )


class OptimizedMixResult(BaseModel):
    """Optimizer output mix composition."""

    model_config = ConfigDict(extra="forbid")

    cement: float
    water: float
    fine_aggregate: float
    coarse_aggregate: float
    fly_ash: float = 0.0
    blast_furnace_slag: float = 0.0
    superplasticizer: float = 0.0
    age: int = 28


class OptimizeMixResponse(BaseModel):
    success: bool
    is_optimum: bool = False
    solver_status: str = "best_candidate_found"
    status_label: str = "Best feasible candidate found within search budget"
    failure_reason: Optional[str] = None
    mix: OptimizedMixResult
    predicted_strength_mpa: float
    water_cement_ratio: float = 0.0
    water_binder_ratio: float = 0.0
    co2_kg_per_m3: float
    cost_per_m3: float
    objective_value: float
    raw_weighted_objective: float = 0.0
    normalized_co2: float = 0.0
    normalized_cost: float = 0.0
    co2_reference_kg_per_m3: float = DEFAULT_CO2_REFERENCE_KG_PER_M3
    cost_reference_per_m3: float = DEFAULT_COST_REFERENCE_PER_M3
    search_method: str = SEARCH_METHOD_ID
    seed: int = DEFAULT_SEARCH_SEED
    evaluation_budget: int = DEFAULT_SEARCH_BUDGET
    evaluations_used: int = 0
    cache_hits: int = 0
    search_completed: bool = True
    optimality_scope: str = "heuristic_bounded_sample_no_global_guarantee"
    warnings: list[str] = Field(default_factory=list)
