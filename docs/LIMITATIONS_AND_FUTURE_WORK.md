# Limitations & Future Work — AstraMix AI v0.1

This document provides an honest assessment of the limitations in AstraMix AI v0.1 and outlines the development roadmap for future iterations.

---

## 1. Known Limitations in v0.1

### Dataset & ML Restrictions
- **UCI Dataset Bounds**: The strength prediction model is strictly bounded by the 1,030 samples in the UCI Concrete Compressive Strength dataset. Extrapolating beyond these material proportions will trigger warnings.
- **Testing Standard**: The model is based on standard test specimen data (mostly 150x300mm cylinders). High discrepancies may occur when comparing against different test specimen geometries (e.g. cube breaks).

### Scientific Trust & Scope Limitations
- **Validation Metrics**: Aggregate validation error on held-out grouped unseen recipes is `RMSE = 5.75 MPa`, `MAE = 4.04 MPa`, $R^2 = 0.8957$ (compared against the historical v0.1 random-split baseline `RMSE = 4.61 MPa`, `MAE = 3.00 MPa`, where 150/206 test rows shared recipe ingredients with training rows). This is an aggregate validation reference, not a calibrated per-recipe confidence interval or probability guarantee.
- **Univariate vs. Joint Distribution**: Enforcing min/max feature ranges prevents univariate extrapolation, but passing min/max checks alone does not prove a combination is inside the dense joint training distribution.
- **Physical Exclusions**: The model estimates compressive strength from 7 standard ingredients and curing age only. It does **not** establish basalt-fiber effects, flexural strength, tensile strength, fresh properties (slump/workability), or structural suitability, and it does not replace physical laboratory trial batching.

### Optimizer Limitations
- **Bounded Candidate Search (No Global Optimum Guarantee)**: The optimizer uses a deterministic seeded stratified bounded search (`seeded_stratified_bounded_search_v1`) over normalized cost and carbon (`J = alpha*(CO2/352.8025) + beta*(Cost/83.00)`). It returns the best feasible candidate found within the evaluation budget (`solver_status="best_candidate_found"`, `is_optimum=false`) and only claims `is_optimum=true` when an explicitly supplied finite candidate set is exhaustively evaluated (`solver_status="optimal_in_finite_set"`).
- **Python vs. PHP Optimizer Trajectory Difference**: Strength prediction, cost estimation, and CO₂ estimation match across Python and PHP (`max prediction diff ≤ 2.2e-5 MPa`), and any candidate returned by PHP evaluates identically in Python. However, because Python samples candidates via NumPy's `PCG64` generator (`np.random.default_rng`) while PHP uses a separate deterministic PRNG stream, the two backends can return different feasible candidates for the same constraints and seed. Each runtime is deterministic internally, and neither claims cross-runtime bit-identical optimization outputs.

### Operational & API Limitations
- **Health Check Model Cache Latency**: On server startup, the health check route `/api/v1/health` will report `"model_loaded": false`. This is a non-blocking lifecycle behavior: once the first prediction or optimization call is run, the model cache gets populated and subsequent health queries return `true`.

---

## 2. Future Work Roadmap

1. **Multi-Objective Optimization (v0.2)**:
   - Integrate evolutionary algorithms (e.g. NSGA-II) to compute and display a true multi-objective Pareto frontier of optimal mixes.
2. **Durability & Rheology Models**:
   - Train sibling models to predict concrete slump (workability) and durability metrics to ensure recipes are usable on-site.
3. **Certified Uncertainty Estimation**:
   - Implement Conformal Prediction or Gaussian Process models to output rigorous, mathematically sound confidence intervals for each prediction.
4. **Regional Customization Databases**:
   - Add configurable regional profiles to allow companies to upload custom cement types, local aggregates, and regional cost/carbon indexes.
5. **Production Hardening**:
   - Set up API rate-limiting, user authentication, and exportable PDF mix report generators for structural submittals.
