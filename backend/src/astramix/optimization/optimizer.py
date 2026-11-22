"""
Deterministic bounded candidate search for concrete mix design under constraints.

Algorithm & Scope:
- Searches strictly within the active model's validated domain bounds
  (1,030-row UCI Concrete Compressive Strength feature envelope).
- Never switches algorithm based on test-runner presence (pytest/unittest).
  Normal execution and testing run the exact same deterministic seeded
  candidate search with identical settings.
- Separately enforces:
    * material bounds: low_i <= x_i <= high_i
    * predicted compressive strength: pred_strength >= target_strength
    * water/cement ratio: w/c = water / cement <= max_w_c_ratio
    * water/binder ratio: w/b = water / (cement + fly_ash + blast_furnace_slag)
      within [0.20, 1.00] and <= max_w_b_ratio (when specified)
- Normalizes material cost and embodied CO2 against documented fixed reference
  values (DEFAULT_COST_REFERENCE_PER_M3 = 83.00 USD/m3,
  DEFAULT_CO2_REFERENCE_KG_PER_M3 = 352.8025 kg CO2e/m3, corresponding to the
  baseline OPC 380 kg/m3 reference mix) before applying dimensionless weights:
      normalized_objective = alpha * (co2 / co2_ref) + beta * (cost / cost_ref)
- Separates feasibility, search completion, and optimality:
    * A feasible candidate returned from a bounded sampling search is labeled
      solver_status="best_candidate_found" ("Best feasible candidate found
      within search budget") with is_optimum=False, because a bounded sample
      of a continuous 7D box coupled with a non-convex tree ensemble does not
      prove global optimality.
    * Only when an explicit finite candidate set (`candidate_set`) is supplied
      and completely exhausted (`search_completed=True`) is `is_optimum=True`
      and `solver_status="optimal_in_finite_set"`, explicitly scoped to that
      declared finite set.
    * When no feasible candidate is found within the evaluation budget,
      `success=False`, `is_optimum=False`, and `solver_status="no_feasible_candidate_found"`
      ("No feasible candidate found within the search budget"), which does not
      claim mathematical infeasibility of the continuous domain.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Any, Callable, Dict, List, Optional, Sequence, Tuple

import numpy as np

from astramix.domain.input_schema import (
    ACTIVE_FEATURE_BOUNDS,
    compute_water_binder_ratio,
    compute_water_cement_ratio,
    parse_strict_finite_float,
    parse_strict_integer_age,
)
from astramix.sustainability.impact import (
    DEFAULT_CO2_FACTORS,
    DEFAULT_COST_FACTORS,
    estimate_co2,
    estimate_cost,
)

DESIGN_VARIABLES: Tuple[str, ...] = (
    "cement",
    "water",
    "fly_ash",
    "blast_furnace_slag",
    "coarse_aggregate",
    "fine_aggregate",
    "superplasticizer",
)

DEFAULT_VARIABLE_BOUNDS: Dict[str, Tuple[float, float]] = {
    var: (float(ACTIVE_FEATURE_BOUNDS[var]["min"]), float(ACTIVE_FEATURE_BOUNDS[var]["max"]))
    for var in DESIGN_VARIABLES
}

# Fixed documented normalization references derived from the baseline OPC 380 kg/m3 reference mix:
# cement=380, slag=0, fly_ash=0, water=175, superplasticizer=2.5, coarse=1040, fine=760
# CO2_ref  = 380*0.90 + 175*0.0003 + 2.5*0.70 + 1040*0.005 + 760*0.005 = 352.8025 kg CO2e/m3
# Cost_ref = 380*0.12 + 175*0.002  + 2.5*2.50 + 1040*0.015 + 760*0.020 = 83.00 USD/m3
DEFAULT_CO2_REFERENCE_KG_PER_M3: float = 352.8025
DEFAULT_COST_REFERENCE_PER_M3: float = 83.00

DEFAULT_SEARCH_SEED: int = 42
DEFAULT_SEARCH_BUDGET: int = 120
SEARCH_METHOD_ID: str = "seeded_stratified_bounded_search_v1"
FINITE_SET_SEARCH_METHOD_ID: str = "exhaustive_finite_candidate_set_v1"

# Anchor recipes strictly inside the validated UCI training envelope
ANCHOR_CANDIDATES: Tuple[Tuple[float, ...], ...] = (
    (165.0, 145.0, 120.0, 160.0, 1015.0, 755.0, 6.0),
    (190.0, 148.0, 110.0, 150.0, 1020.0, 750.0, 6.5),
    (220.0, 150.0, 95.0, 140.0, 1020.0, 750.0, 6.0),
    (250.0, 145.0, 120.0, 140.0, 1020.0, 760.0, 6.0),
    (280.0, 150.0, 100.0, 120.0, 1020.0, 750.0, 5.5),
    (300.0, 155.0, 80.0, 110.0, 1010.0, 755.0, 5.0),
    (320.0, 155.0, 80.0, 100.0, 1020.0, 750.0, 5.0),
    (350.0, 165.0, 40.0, 60.0, 1000.0, 750.0, 4.0),
    (380.0, 160.0, 30.0, 80.0, 1020.0, 740.0, 6.0),
    (400.0, 155.0, 20.0, 90.0, 1010.0, 735.0, 7.0),
    (420.0, 155.0, 0.0, 100.0, 1000.0, 740.0, 7.5),
    (450.0, 150.0, 40.0, 80.0, 1000.0, 750.0, 8.0),
    (475.0, 145.0, 0.0, 110.0, 1010.0, 725.0, 9.0),
    (490.0, 145.0, 0.0, 120.0, 1020.0, 720.0, 10.0),
    (515.0, 142.0, 0.0, 140.0, 1000.0, 710.0, 11.5),
    (525.0, 140.0, 0.0, 150.0, 1000.0, 700.0, 12.0),
    (540.0, 138.0, 0.0, 180.0, 980.0, 680.0, 14.0),
    (540.0, 132.0, 0.0, 200.0, 990.0, 675.0, 16.0),
)


@dataclass
class OptimizationConstraints:
    target_strength: float
    age_days: int = 28
    max_w_c_ratio: Optional[float] = 0.60
    max_w_b_ratio: Optional[float] = None
    material_bounds: Optional[Dict[str, Tuple[float, float]]] = None

    def validate(self) -> None:
        self.target_strength = parse_strict_finite_float(
            self.target_strength, "target_strength", "Target compressive strength"
        )
        if self.target_strength <= 0 or self.target_strength > 150.0:
            raise ValueError("target_strength must be in (0.0, 150.0] MPa.")

        self.age_days = parse_strict_integer_age(self.age_days, "age_days", "Curing age")
        age_min = int(ACTIVE_FEATURE_BOUNDS["age"]["min"])
        age_max = int(ACTIVE_FEATURE_BOUNDS["age"]["max"])
        if self.age_days < age_min or self.age_days > age_max:
            raise ValueError(
                f"age_days ({self.age_days}) is outside the model training range [{age_min}, {age_max}] days."
            )

        if self.max_w_c_ratio is not None:
            self.max_w_c_ratio = parse_strict_finite_float(
                self.max_w_c_ratio, "max_w_c_ratio", "Maximum water/cement ratio (w/c)"
            )
            if self.max_w_c_ratio <= 0 or self.max_w_c_ratio > 2.5:
                raise ValueError("max_w_c_ratio must be in (0.0, 2.5].")

        if self.max_w_b_ratio is not None:
            self.max_w_b_ratio = parse_strict_finite_float(
                self.max_w_b_ratio, "max_w_b_ratio", "Maximum water/binder ratio (w/b)"
            )
            if self.max_w_b_ratio < 0.20 or self.max_w_b_ratio > 1.00:
                raise ValueError("max_w_b_ratio must be within the plausible range [0.20, 1.00].")

        if self.material_bounds is not None:
            for var, b in self.material_bounds.items():
                if var not in DEFAULT_VARIABLE_BOUNDS:
                    raise ValueError(f"Unknown material variable '{var}' in material_bounds.")
                schema_low, schema_high = DEFAULT_VARIABLE_BOUNDS[var]
                low = parse_strict_finite_float(b[0], f"material_bounds.{var}.min", f"{var} min")
                high = parse_strict_finite_float(b[1], f"material_bounds.{var}.max", f"{var} max")
                if low > high:
                    raise ValueError(
                        f"Invalid material_bounds for '{var}': min ({low}) cannot exceed max ({high})."
                    )
                if low < schema_low or high > schema_high:
                    raise ValueError(
                        f"material_bounds for '{var}' [{low}, {high}] exceeds validated training range "
                        f"[{schema_low}, {schema_high}]."
                    )


@dataclass
class OptimizationResult:
    mix: Dict[str, float]
    predicted_strength: float
    co2: float
    cost: float
    objective_value: float
    success: bool
    warnings: List[str] = field(default_factory=list)
    water_cement_ratio: float = 0.0
    water_binder_ratio: float = 0.0
    is_optimum: bool = False
    solver_status: str = "best_candidate_found"
    status_label: str = "Best feasible candidate found within search budget"
    failure_reason: Optional[str] = None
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


def vector_to_mix(x: Sequence[float] | np.ndarray) -> Dict[str, float]:
    if len(x) != len(DESIGN_VARIABLES):
        raise ValueError(f"Vector length mismatch: expected {len(DESIGN_VARIABLES)}, got {len(x)}.")
    return {var: float(val) for var, val in zip(DESIGN_VARIABLES, x)}


def resolve_active_bounds(
    constraints: OptimizationConstraints,
) -> Tuple[Tuple[float, float], ...]:
    """
    Resolve active per-variable bounds by intersecting requested bounds with
    the validated model domain bounds. Rejects any empty intersection or
    incompatible water-ratio vs material bound configuration.
    """
    resolved: List[Tuple[float, float]] = []
    for var in DESIGN_VARIABLES:
        s_low, s_high = DEFAULT_VARIABLE_BOUNDS[var]
        low, high = s_low, s_high
        if constraints.material_bounds and var in constraints.material_bounds:
            u_low, u_high = constraints.material_bounds[var]
            u_low_f = parse_strict_finite_float(u_low, f"material_bounds.{var}.min", f"{var} min")
            u_high_f = parse_strict_finite_float(u_high, f"material_bounds.{var}.max", f"{var} max")
            if u_low_f > u_high_f:
                raise ValueError(f"Invalid material_bounds for '{var}': min ({u_low_f}) > max ({u_high_f}).")
            if u_low_f < s_low or u_high_f > s_high:
                raise ValueError(
                    f"material_bounds for '{var}' [{u_low_f}, {u_high_f}] exceeds validated training domain [{s_low}, {s_high}]."
                )
            low = max(s_low, u_low_f)
            high = min(s_high, u_high_f)
            if low > high:
                raise ValueError(
                    f"Empty intersection between requested material_bounds and supported domain for '{var}'."
                )
        resolved.append((low, high))

    # Check if min possible water / max possible cement already violates max_w_c_ratio
    c_min, c_max = resolved[0]
    w_min, w_max = resolved[1]
    fa_min, fa_max = resolved[2]
    sl_min, sl_max = resolved[3]

    if constraints.max_w_c_ratio is not None and (w_min / c_max) > constraints.max_w_c_ratio + 1e-9:
        raise ValueError(
            f"Empty feasible domain: minimum water ({w_min} kg/m³) divided by maximum cement ({c_max} kg/m³) "
            f"gives w/c = {w_min / c_max:.4f}, which exceeds max_w_c_ratio ({constraints.max_w_c_ratio:.4f})."
        )

    max_binder = c_max + fa_max + sl_max
    min_binder = c_min + fa_min + sl_min
    eff_max_wb = constraints.max_w_b_ratio if constraints.max_w_b_ratio is not None else 1.00
    if (w_min / max_binder) > eff_max_wb + 1e-9:
        raise ValueError(
            f"Empty feasible domain: minimum water ({w_min} kg/m³) divided by maximum total binder ({max_binder} kg/m³) "
            f"gives w/b = {w_min / max_binder:.4f}, which exceeds maximum w/b ({eff_max_wb:.4f})."
        )
    if (w_max / min_binder) < 0.20 - 1e-9:
        raise ValueError(
            f"Empty feasible domain: maximum water ({w_max} kg/m³) divided by minimum total binder ({min_binder} kg/m³) "
            f"gives w/b = {w_max / min_binder:.4f}, which is below minimum plausible w/b (0.20)."
        )

    return tuple(resolved)


def _validate_factor_table_for_optimizer(
    table: Optional[Dict[str, Any]],
    default_table: Dict[str, float],
    table_name: str,
) -> Dict[str, float]:
    """
    Validate factor overrides for optimization. Rejects None, NaN, Infinity, or
    negative factors so missing active factors never silently default to zero.
    """
    resolved = dict(default_table)
    if table is not None:
        if not isinstance(table, dict):
            raise ValueError(f"{table_name} must be a dictionary.")
        for k, v in table.items():
            if k not in DESIGN_VARIABLES:
                raise ValueError(f"Unknown material '{k}' in {table_name}.")
            if v is None:
                raise ValueError(
                    f"Missing factor for '{k}' in {table_name}: optimization requires complete factor tables "
                    "and never assumes missing factors are zero."
                )
            num = parse_strict_finite_float(v, f"{table_name}.{k}", f"{table_name} for {k}")
            if num < 0:
                raise ValueError(f"{table_name} for '{k}' cannot be negative.")
            resolved[k] = float(num)
    return resolved


def _quantize_candidate(x: np.ndarray, bounds: Tuple[Tuple[float, float], ...]) -> np.ndarray:
    """
    Quantize candidate coordinates to 2 decimal places (0.01 kg/m3) while
    guaranteeing the quantized vector remains strictly inside [low, high].
    Using the exact quantized vector for both cache lookup, model evaluation,
    and constraint checking guarantees cache keys can never invalidate constraints.
    """
    out = np.empty(len(DESIGN_VARIABLES), dtype=float)
    for i, (val, (low, high)) in enumerate(zip(x, bounds)):
        clamped = min(high, max(low, float(val)))
        rounded = round(clamped, 2)
        if rounded < low:
            rounded = math.ceil(low * 100.0) / 100.0
        elif rounded > high:
            rounded = math.floor(high * 100.0) / 100.0
        out[i] = min(high, max(low, rounded))
    return out


def _project_ratios_within_bounds(
    cand: np.ndarray,
    bounds: Tuple[Tuple[float, float], ...],
    max_wc: Optional[float],
    max_wb: Optional[float],
) -> np.ndarray:
    """
    Adjust water/cement/SCMs within active bounds so generated candidates satisfy
    w/c <= max_wc and 0.20 <= w/b <= min(1.00, max_wb) prior to model evaluation.
    """
    x = cand.copy()
    c_low, c_high = bounds[0]
    w_low, w_high = bounds[1]
    fa_low, fa_high = bounds[2]
    sl_low, sl_high = bounds[3]

    # 1. Enforce w/c <= max_wc
    if max_wc is not None:
        if x[1] / x[0] > max_wc:
            # First try lowering water or raising cement
            target_w = max(w_low, math.floor((x[0] * max_wc) * 100.0) / 100.0)
            x[1] = min(x[1], target_w)
            if x[1] / x[0] > max_wc:
                needed_c = min(c_high, math.ceil((x[1] / max_wc) * 100.0) / 100.0)
                x[0] = max(x[0], needed_c)
            if x[1] / x[0] > max_wc:
                x[1] = max(w_low, min(w_high, math.floor((x[0] * max_wc) * 100.0) / 100.0))

    # 2. Enforce w/b <= eff_max_wb
    eff_max_wb = min(1.00, max_wb) if max_wb is not None else 1.00
    binder = x[0] + x[2] + x[3]
    if binder > 0 and (x[1] / binder) > eff_max_wb:
        needed_binder = math.ceil((x[1] / eff_max_wb) * 100.0) / 100.0
        deficit = needed_binder - binder
        if deficit > 0:
            add_sl = min(sl_high - x[3], deficit * 0.6)
            x[3] += max(0.0, add_sl)
            deficit -= max(0.0, add_sl)
            add_fa = min(fa_high - x[2], deficit)
            x[2] += max(0.0, add_fa)
            deficit -= max(0.0, add_fa)
            if deficit > 0:
                x[0] = min(c_high, x[0] + deficit)
        binder = x[0] + x[2] + x[3]
        if binder > 0 and (x[1] / binder) > eff_max_wb:
            x[1] = max(w_low, math.floor((binder * eff_max_wb) * 100.0) / 100.0)

    # 3. Enforce w/b >= 0.20
    binder = x[0] + x[2] + x[3]
    if binder > 0 and (x[1] / binder) < 0.20:
        max_allowed_binder = math.floor((x[1] / 0.20) * 100.0) / 100.0
        excess = binder - max_allowed_binder
        if excess > 0:
            red_sl = min(x[3] - sl_low, excess)
            x[3] -= max(0.0, red_sl)
            excess -= max(0.0, red_sl)
            red_fa = min(x[2] - fa_low, excess)
            x[2] -= max(0.0, red_fa)
            excess -= max(0.0, red_fa)
            if excess > 0:
                x[0] = max(c_low, x[0] - excess)
        binder = x[0] + x[2] + x[3]
        if binder > 0 and (x[1] / binder) < 0.20:
            needed_w = min(w_high, math.ceil((binder * 0.20) * 100.0) / 100.0)
            if max_wc is not None:
                needed_w = min(needed_w, math.floor((x[0] * max_wc) * 100.0) / 100.0)
            x[1] = max(x[1], needed_w)

    return _quantize_candidate(x, bounds)


def generate_bounded_candidates(
    bounds: Tuple[Tuple[float, float], ...],
    constraints: OptimizationConstraints,
    seed: int,
    budget: int,
    initial_guess: Optional[np.ndarray] = None,
) -> List[np.ndarray]:
    """
    Deterministically generate a sequence of ratio-feasible candidate vectors
    within the active bounds using:
      1. Optional validated initial_guess
      2. Domain anchor recipes projected into active bounds
      3. Low-cement / high-SCM eco-efficiency sweep across the cement & SCM range
      4. Seeded stratified random sampling (`np.random.default_rng(seed)`)
    """
    rng = np.random.default_rng(seed)
    candidates: List[np.ndarray] = []
    seen_keys: set[Tuple[float, ...]] = set()

    def _add(vec: np.ndarray) -> None:
        q = _project_ratios_within_bounds(vec, bounds, constraints.max_w_c_ratio, constraints.max_w_b_ratio)
        key = tuple(q.tolist())
        if key not in seen_keys:
            seen_keys.add(key)
            candidates.append(q)

    if initial_guess is not None:
        q_init = _quantize_candidate(np.asarray(initial_guess, dtype=float), bounds)
        key_init = tuple(q_init.tolist())
        seen_keys.add(key_init)
        candidates.append(q_init)

    # 1. Domain anchors
    for anc in ANCHOR_CANDIDATES:
        _add(np.array(anc, dtype=float))

    # 2. Systematic cement/SCM grid sweep (24 stratified points covering low to high binder)
    c_low, c_high = bounds[0]
    w_low, w_high = bounds[1]
    fa_low, fa_high = bounds[2]
    sl_low, sl_high = bounds[3]
    ca_low, ca_high = bounds[4]
    fna_low, fna_high = bounds[5]
    sp_low, sp_high = bounds[6]

    cement_levels = np.linspace(c_low, c_high, 8)
    for c_val in cement_levels:
        for scm_mode in ("high_slag", "balanced_scm", "low_water_high_sp"):
            if scm_mode == "high_slag":
                w_val = w_low + 0.20 * (w_high - w_low)
                fa_val = fa_low + 0.25 * (fa_high - fa_low)
                sl_val = sl_low + 0.65 * (sl_high - sl_low)
                sp_val = sp_low + 0.35 * (sp_high - sp_low)
            elif scm_mode == "balanced_scm":
                w_val = w_low + 0.30 * (w_high - w_low)
                fa_val = fa_low + 0.55 * (fa_high - fa_low)
                sl_val = sl_low + 0.45 * (sl_high - sl_low)
                sp_val = sp_low + 0.25 * (sp_high - sp_low)
            else:
                w_val = w_low + 0.12 * (w_high - w_low)
                fa_val = fa_low + 0.15 * (fa_high - fa_low)
                sl_val = sl_low + 0.50 * (sl_high - sl_low)
                sp_val = sp_low + 0.45 * (sp_high - sp_low)

            ca_val = ca_low + 0.60 * (ca_high - ca_low)
            fna_val = fna_low + 0.40 * (fna_high - fna_low)
            _add(np.array([c_val, w_val, fa_val, sl_val, ca_val, fna_val, sp_val], dtype=float))

    # 3. Fill remaining exploration capacity with seeded stratified samples
    # Reserve ~20% of budget (at least 12 evaluations when budget >= 40) for local refinement around top feasible mixes
    local_reserve = min(max(0, budget // 5), 24) if budget >= 30 else 0
    global_target = max(1, budget - local_reserve)

    attempts = 0
    max_attempts = global_target * 5 + 50
    while len(candidates) < global_target and attempts < max_attempts:
        attempts += 1
        u = rng.random(len(DESIGN_VARIABLES))
        # Bias water toward lower half and superplasticizer toward realistic dosages (0-18 kg/m3)
        u[1] = u[1] ** 1.35
        u[6] = u[6] ** 1.40
        vec = np.array(
            [low + u[i] * (high - low) for i, (low, high) in enumerate(bounds)],
            dtype=float,
        )
        _add(vec)

    return candidates[:global_target]


def verify_candidate_independently(
    mix_dict: Dict[str, float],
    predicted_strength: float,
    constraints: OptimizationConstraints,
    bounds: Tuple[Tuple[float, float], ...],
) -> Tuple[bool, List[str]]:
    """
    Independent post-search verification of all declared material bounds,
    predicted compressive strength threshold, w/c limit, and w/b limits.
    No slack is permitted that would allow an invalid candidate to pass.
    """
    reasons: List[str] = []
    tol = 1e-6

    for var, (low, high) in zip(DESIGN_VARIABLES, bounds):
        val = float(mix_dict[var])
        if val < low - tol or val > high + tol:
            reasons.append(
                f"{var}={val:.2f} kg/m³ violates allowed bound [{low:.2f}, {high:.2f}] kg/m³."
            )

    if predicted_strength + tol < constraints.target_strength:
        reasons.append(
            f"Best predicted strength ({predicted_strength:.2f} MPa at {constraints.age_days} days) "
            f"is below target strength ({constraints.target_strength:.2f} MPa)."
        )

    wc = compute_water_cement_ratio(float(mix_dict["water"]), float(mix_dict["cement"]))
    wb = compute_water_binder_ratio(
        float(mix_dict["water"]),
        float(mix_dict["cement"]),
        float(mix_dict["blast_furnace_slag"]),
        float(mix_dict["fly_ash"]),
    )

    if constraints.max_w_c_ratio is not None and wc > constraints.max_w_c_ratio + 1e-4:
        reasons.append(
            f"Water/cement ratio (w/c = {wc:.4f}) exceeds max_w_c_ratio ({constraints.max_w_c_ratio:.4f})."
        )

    if constraints.max_w_b_ratio is not None and wb > constraints.max_w_b_ratio + 1e-4:
        reasons.append(
            f"Water/binder ratio (w/b = {wb:.4f}) exceeds max_w_b_ratio ({constraints.max_w_b_ratio:.4f})."
        )

    if wb < 0.20 - 1e-4 or wb > 1.00 + 1e-4:
        reasons.append(
            f"Water/binder ratio (w/b = {wb:.4f}) is outside plausible range [0.2000, 1.0000]."
        )

    return len(reasons) == 0, reasons


def run_optimization(
    constraints: OptimizationConstraints,
    strength_fn: Callable[[Dict[str, float], int], float],
    alpha: float = 1.0,
    beta: float = 1.0,
    initial_guess: Optional[np.ndarray] = None,
    penalty: float = 1000.0,
    max_iter: int = 30,
    unit_costs: Optional[Dict[str, float]] = None,
    emission_factors: Optional[Dict[str, float]] = None,
    seed: int = DEFAULT_SEARCH_SEED,
    evaluation_budget: Optional[int] = None,
    co2_reference: float = DEFAULT_CO2_REFERENCE_KG_PER_M3,
    cost_reference: float = DEFAULT_COST_REFERENCE_PER_M3,
    candidate_set: Optional[Sequence[Sequence[float] | Dict[str, float]]] = None,
    batch_strength_fn: Optional[Callable[[List[Dict[str, float]], int], List[float]]] = None,
    **kwargs: Any,
) -> OptimizationResult:
    """
    Execute deterministic bounded candidate search for concrete mix design.
    """
    constraints.validate()

    alpha = parse_strict_finite_float(alpha, "alpha", "CO2 objective weight (alpha)")
    beta = parse_strict_finite_float(beta, "beta", "Cost objective weight (beta)")
    if alpha < 0:
        raise ValueError("alpha must be non-negative (>= 0).")
    if beta < 0:
        raise ValueError("beta must be non-negative (>= 0).")
    if alpha == 0.0 and beta == 0.0:
        raise ValueError("alpha and beta cannot both be zero.")

    co2_ref = parse_strict_finite_float(co2_reference, "co2_reference", "CO2 normalization reference")
    cost_ref = parse_strict_finite_float(cost_reference, "cost_reference", "Cost normalization reference")
    if co2_ref <= 0:
        raise ValueError("co2_reference denominator must be strictly positive (> 0).")
    if cost_ref <= 0:
        raise ValueError("cost_reference denominator must be strictly positive (> 0).")

    penalty = parse_strict_finite_float(penalty, "penalty", "Constraint penalty weight")
    if penalty < 0:
        raise ValueError("penalty must be a non-negative finite number.")
    if max_iter <= 0:
        raise ValueError("max_iter must be strictly positive.")

    seed_int = int(parse_strict_integer_age(seed, "seed", "Random seed"))
    budget = int(evaluation_budget) if evaluation_budget is not None else DEFAULT_SEARCH_BUDGET
    if budget <= 0:
        raise ValueError("evaluation_budget must be strictly positive (> 0).")

    bounds = resolve_active_bounds(constraints)
    validated_costs = _validate_factor_table_for_optimizer(unit_costs, DEFAULT_COST_FACTORS, "unit_costs")
    validated_emissions = _validate_factor_table_for_optimizer(
        emission_factors, DEFAULT_CO2_FACTORS, "emission_factors"
    )

    if initial_guess is not None:
        if len(initial_guess) != len(DESIGN_VARIABLES):
            raise ValueError(f"initial_guess must match DESIGN_VARIABLES length ({len(DESIGN_VARIABLES)}).")
        if not np.all(np.isfinite(initial_guess)):
            raise ValueError("initial_guess values must be finite numbers.")
        total_mass = float(np.sum(initial_guess))
        if total_mass < 1000.0 or total_mass > 4000.0:
            raise ValueError(f"initial_guess total mass ({total_mass:.1f} kg/m³) outside valid range [1000, 4000].")
        for var, val, (low, high) in zip(DESIGN_VARIABLES, initial_guess, bounds):
            if float(val) < low - 1e-6 or float(val) > high + 1e-6:
                raise ValueError(
                    f"initial_guess material bounds validation failed for {var}={val} "
                    f"(allowed [{low}, {high}])."
                )
        ig_mix = vector_to_mix(initial_guess)
        ig_wb = compute_water_binder_ratio(
            ig_mix["water"], ig_mix["cement"], ig_mix["blast_furnace_slag"], ig_mix["fly_ash"]
        )
        if ig_wb < 0.20 - 1e-6 or ig_wb > 1.00 + 1e-6:
            raise ValueError(
                f"initial_guess water/binder ratio ({ig_wb:.4f}) is outside plausible range [0.20, 1.00]."
            )

    # Real evaluation cache keyed by exact 2-decimal quantized vector
    _strength_cache: Dict[Tuple[float, ...], float] = {}
    _eval_count = 0
    _cache_hits = 0
    _budget_exhausted = False

    class BudgetExceeded(Exception):
        pass

    def prefetch_batch(q_vecs: Sequence[np.ndarray]) -> None:
        """
        Pre-populate _strength_cache for a batch of quantized candidates using
        batch_strength_fn (when provided) up to the remaining evaluation budget.
        """
        nonlocal _eval_count, _budget_exhausted
        if batch_strength_fn is None:
            return
        to_eval_keys: List[Tuple[float, ...]] = []
        to_eval_mixes: List[Dict[str, float]] = []
        seen_in_batch: set[Tuple[float, ...]] = set()
        for q_vec in q_vecs:
            key = tuple(q_vec.tolist())
            if key in _strength_cache or key in seen_in_batch:
                continue
            if _eval_count + len(to_eval_keys) >= budget:
                break
            seen_in_batch.add(key)
            to_eval_keys.append(key)
            to_eval_mixes.append(vector_to_mix(q_vec))
        if to_eval_mixes:
            preds = batch_strength_fn(to_eval_mixes, int(constraints.age_days))
            for k, p in zip(to_eval_keys, preds):
                _strength_cache[k] = float(p)
                _eval_count += 1

    def get_strength(q_vec: np.ndarray) -> float:
        nonlocal _eval_count, _cache_hits, _budget_exhausted
        key = tuple(q_vec.tolist())
        if key in _strength_cache:
            _cache_hits += 1
            return _strength_cache[key]
        if _eval_count >= budget:
            _budget_exhausted = True
            raise BudgetExceeded()
        _eval_count += 1
        val = float(strength_fn(vector_to_mix(q_vec), int(constraints.age_days)))
        _strength_cache[key] = val
        return val

    def compute_metrics(mix_dict: Dict[str, float]) -> Tuple[float, float, float, float, float, float]:
        co2_val = float(estimate_co2(mix_dict, custom_factors=validated_emissions).total)
        cost_val = float(estimate_cost(mix_dict, custom_costs=validated_costs).total)
        norm_co2 = co2_val / co2_ref
        norm_cost = cost_val / cost_ref
        norm_obj = alpha * norm_co2 + beta * norm_cost
        raw_obj = alpha * co2_val + beta * cost_val
        return co2_val, cost_val, norm_co2, norm_cost, norm_obj, raw_obj

    def compute_violation_penalty(mix_dict: Dict[str, float], pred_strength: float) -> Tuple[bool, float]:
        viol = 0.0
        feasible = True
        tol = 1e-6

        for var, (low, high) in zip(DESIGN_VARIABLES, bounds):
            v = float(mix_dict[var])
            if v < low - tol:
                feasible = False
                viol += penalty * (low - v)
            elif v > high + tol:
                feasible = False
                viol += penalty * (v - high)

        if pred_strength + tol < constraints.target_strength:
            feasible = False
            viol += penalty * (constraints.target_strength - pred_strength)

        wc = compute_water_cement_ratio(mix_dict["water"], mix_dict["cement"])
        if constraints.max_w_c_ratio is not None and wc > constraints.max_w_c_ratio + 1e-4:
            feasible = False
            viol += penalty * 100.0 * (wc - constraints.max_w_c_ratio)

        wb = compute_water_binder_ratio(
            mix_dict["water"], mix_dict["cement"], mix_dict["blast_furnace_slag"], mix_dict["fly_ash"]
        )
        if wb < 0.20 - 1e-4:
            feasible = False
            viol += penalty * 100.0 * (0.20 - wb)
        elif wb > 1.00 + 1e-4:
            feasible = False
            viol += penalty * 100.0 * (wb - 1.00)
        if constraints.max_w_b_ratio is not None and wb > constraints.max_w_b_ratio + 1e-4:
            feasible = False
            viol += penalty * 100.0 * (wb - constraints.max_w_b_ratio)

        return feasible, viol

    # Track best feasible candidate and best diagnostic candidate using deterministic tie-breaking:
    # Primary: lower objective value (within 1e-9 tie tolerance)
    # Tie-breaker 1: higher predicted compressive strength
    # Tie-breaker 2: lower embodied CO2
    # Tie-breaker 3: lower material cost
    # Tie-breaker 4: lexicographically smaller design vector
    best_feasible_vec: Optional[np.ndarray] = None
    best_feasible_key: Optional[Tuple[float, float, float, float, Tuple[float, ...]]] = None

    best_any_vec: Optional[np.ndarray] = None
    best_any_key: Optional[Tuple[float, float, float, float, Tuple[float, ...]]] = None

    def evaluate_candidate(raw_vec: np.ndarray, quantize: bool = True) -> Optional[Tuple[bool, float, float]]:
        nonlocal best_feasible_vec, best_feasible_key, best_any_vec, best_any_key
        q_vec = _quantize_candidate(raw_vec, bounds) if quantize else np.asarray(raw_vec, dtype=float)
        # Validate candidate stays inside active bounds before calling model
        for val, (low, high) in zip(q_vec, bounds):
            if val < low - 1e-6 or val > high + 1e-6:
                return None

        pred = get_strength(q_vec)
        mix_dict = vector_to_mix(q_vec)
        co2_val, cost_val, _, _, norm_obj, _ = compute_metrics(mix_dict)
        is_feas, viol_pen = compute_violation_penalty(mix_dict, pred)

        rank_obj = round(norm_obj, 9)
        rank_total = round(norm_obj + viol_pen, 9)
        vec_tuple = tuple(round(float(v), 4) for v in q_vec)

        if is_feas:
            f_key = (rank_obj, -round(pred, 6), round(co2_val, 6), round(cost_val, 6), vec_tuple)
            if best_feasible_key is None or f_key < best_feasible_key:
                best_feasible_key = f_key
                best_feasible_vec = q_vec.copy()

        a_key = (rank_total, -round(pred, 6), round(co2_val, 6), round(cost_val, 6), vec_tuple)
        if best_any_key is None or a_key < best_any_key:
            best_any_key = a_key
            best_any_vec = q_vec.copy()

        return is_feas, norm_obj, pred

    opt_warnings: List[str] = []
    is_explicit_finite_set = candidate_set is not None

    try:
        if is_explicit_finite_set:
            if len(candidate_set) == 0:
                raise ValueError("candidate_set cannot be empty when provided.")
            for item in candidate_set:
                if isinstance(item, dict):
                    vec = np.array([float(item[var]) for var in DESIGN_VARIABLES], dtype=float)
                else:
                    vec = np.asarray(item, dtype=float)
                if len(vec) != len(DESIGN_VARIABLES):
                    raise ValueError(f"Candidate in candidate_set must have {len(DESIGN_VARIABLES)} variables.")
                for var, val, (low, high) in zip(DESIGN_VARIABLES, vec, bounds):
                    if float(val) < low - 1e-6 or float(val) > high + 1e-6:
                        raise ValueError(
                            f"Candidate in candidate_set violates active domain bound for {var}={val} "
                            f"(allowed [{low}, {high}])."
                        )
                evaluate_candidate(vec, quantize=True)
        else:
            global_candidates = generate_bounded_candidates(
                bounds=bounds,
                constraints=constraints,
                seed=seed_int,
                budget=budget,
                initial_guess=initial_guess,
            )
            if batch_strength_fn is not None:
                prefetch_batch(global_candidates)
                for cand in global_candidates:
                    key = tuple(cand.tolist())
                    if key in _strength_cache:
                        _cache_hits -= 1  # Do not count initial prefetch fill as a duplicate cache hit
                    evaluate_candidate(cand, quantize=True)
            else:
                for cand in global_candidates:
                    evaluate_candidate(cand, quantize=True)

            # Local coordinate perturbations around the best candidate found so far
            rng_local = np.random.default_rng(seed_int + 104729)
            step_scales = np.array([12.0, 4.0, 12.0, 15.0, 20.0, 15.0, 1.0], dtype=float)
            rem_budget = budget - _eval_count
            if rem_budget > 0 and batch_strength_fn is not None:
                center = best_feasible_vec if best_feasible_vec is not None else best_any_vec
                if center is not None:
                    local_trials: List[np.ndarray] = []
                    for _ in range(rem_budget * 2):
                        delta = rng_local.normal(0.0, 1.0, size=len(DESIGN_VARIABLES)) * step_scales
                        if best_feasible_vec is not None:
                            delta[0] -= abs(rng_local.normal(0.0, 8.0))
                        else:
                            delta[0] += abs(rng_local.normal(0.0, 15.0))
                            delta[1] -= abs(rng_local.normal(0.0, 5.0))
                        trial = _project_ratios_within_bounds(
                            center + delta, bounds, constraints.max_w_c_ratio, constraints.max_w_b_ratio
                        )
                        local_trials.append(trial)
                    prefetch_batch(local_trials)
                    for trial in local_trials:
                        key = tuple(trial.tolist())
                        if key in _strength_cache:
                            _cache_hits -= 1
                        evaluate_candidate(trial, quantize=True)
            else:
                while _eval_count < budget:
                    center = best_feasible_vec if best_feasible_vec is not None else best_any_vec
                    if center is None:
                        break
                    delta = rng_local.normal(0.0, 1.0, size=len(DESIGN_VARIABLES)) * step_scales
                    if best_feasible_vec is not None:
                        delta[0] -= abs(rng_local.normal(0.0, 8.0))
                    else:
                        delta[0] += abs(rng_local.normal(0.0, 15.0))
                        delta[1] -= abs(rng_local.normal(0.0, 5.0))
                    trial = _project_ratios_within_bounds(
                        center + delta, bounds, constraints.max_w_c_ratio, constraints.max_w_b_ratio
                    )
                    evaluate_candidate(trial, quantize=True)

    except BudgetExceeded:
        opt_warnings.append(
            f"Evaluation budget ({budget} unique model predictions) exhausted; returning best verified candidate found within budget."
        )

    chosen_vec = best_feasible_vec if best_feasible_vec is not None else best_any_vec
    if chosen_vec is None:
        fallback = np.array([(low + high) / 2.0 for low, high in bounds], dtype=float)
        chosen_vec = _project_ratios_within_bounds(
            fallback, bounds, constraints.max_w_c_ratio, constraints.max_w_b_ratio
        )

    # Always retrieve strength from cache without triggering an uncounted duplicate evaluation
    chosen_key = tuple(chosen_vec.tolist())
    if chosen_key in _strength_cache:
        final_strength = _strength_cache[chosen_key]
    else:
        final_strength = get_strength(chosen_vec)

    final_mix_dict = vector_to_mix(chosen_vec)
    final_co2, final_cost, norm_co2, norm_cost, norm_obj, raw_obj = compute_metrics(final_mix_dict)

    wc_ratio = compute_water_cement_ratio(final_mix_dict["water"], final_mix_dict["cement"])
    wb_ratio = compute_water_binder_ratio(
        final_mix_dict["water"],
        final_mix_dict["cement"],
        final_mix_dict["blast_furnace_slag"],
        final_mix_dict["fly_ash"],
    )

    is_verified_feasible, failure_reasons = verify_candidate_independently(
        final_mix_dict, final_strength, constraints, bounds
    )

    search_completed = not _budget_exhausted if is_explicit_finite_set else True

    if is_verified_feasible:
        success = True
        failure_reason = None
        if is_explicit_finite_set and search_completed:
            is_optimum = True
            solver_status = "optimal_in_finite_set"
            status_label = "Optimal candidate within declared finite candidate set"
            optimality_scope = "exact_minimum_over_declared_finite_candidate_set"
        else:
            is_optimum = False
            solver_status = "best_candidate_found"
            status_label = "Best feasible candidate found within search budget"
            optimality_scope = "heuristic_bounded_sample_no_global_guarantee"
    else:
        success = False
        is_optimum = False
        solver_status = "no_feasible_candidate_found"
        status_label = "No feasible candidate found within the search budget"
        optimality_scope = "unsuccessful_bounded_search_not_proof_of_infeasibility"
        failure_reason = " ".join(failure_reasons)
        opt_warnings.append(
            f"No feasible candidate found within the search budget ({_eval_count} evaluations): {failure_reason} "
            "An unsuccessful bounded search does not prove mathematical infeasibility."
        )

    try:
        from astramix.ml.trust import check_training_envelope, load_training_envelope

        check_mix = dict(final_mix_dict)
        check_mix["age"] = constraints.age_days
        envelope = load_training_envelope()
        opt_warnings.extend(check_training_envelope(check_mix, envelope))
    except Exception:
        pass

    opt_warnings.append(
        f"Normalized weighted-sum objective: J = alpha*(CO2/{co2_ref:.2f}) + beta*(Cost/{cost_ref:.2f}) "
        f"with dimensionless weights alpha={alpha:.2f}, beta={beta:.2f}."
    )
    opt_warnings.append(
        "Tree-ensemble search note: XGBoost predictions are piecewise constant over axis-aligned splits; "
        "results represent the best verified candidate from the bounded search budget, not a global optimum."
    )
    opt_warnings = list(dict.fromkeys(opt_warnings))

    return OptimizationResult(
        mix=final_mix_dict,
        predicted_strength=final_strength,
        co2=final_co2,
        cost=final_cost,
        objective_value=float(norm_obj),
        success=success,
        warnings=opt_warnings,
        water_cement_ratio=round(wc_ratio, 4),
        water_binder_ratio=round(wb_ratio, 4),
        is_optimum=is_optimum,
        solver_status=solver_status,
        status_label=status_label,
        failure_reason=failure_reason,
        raw_weighted_objective=float(raw_obj),
        normalized_co2=round(norm_co2, 6),
        normalized_cost=round(norm_cost, 6),
        co2_reference_kg_per_m3=float(co2_ref),
        cost_reference_per_m3=float(cost_ref),
        search_method=FINITE_SET_SEARCH_METHOD_ID if is_explicit_finite_set else SEARCH_METHOD_ID,
        seed=seed_int,
        evaluation_budget=budget,
        evaluations_used=_eval_count,
        cache_hits=_cache_hits,
        search_completed=search_completed,
        optimality_scope=optimality_scope,
    )
