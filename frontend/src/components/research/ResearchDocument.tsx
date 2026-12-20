import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

const INPUT_CONTRACT = [
  { feature: "Cement", range: "102.0 – 540.0", unit: "kg/m³", role: "Primary hydraulic binder (> 0 required for w/c)" },
  { feature: "Blast furnace slag", range: "0.0 – 359.4", unit: "kg/m³", role: "Supplementary cementitious material (included in w/b)" },
  { feature: "Fly ash", range: "0.0 – 200.1", unit: "kg/m³", role: "Supplementary cementitious material (included in w/b)" },
  { feature: "Mixing water", range: "121.75 – 247.0", unit: "kg/m³", role: "Full 1,030-row UCI empirical bounds; enforces 0.20 ≤ w/b ≤ 1.00" },
  { feature: "Superplasticizer", range: "0.0 – 32.2", unit: "kg/m³", role: "High-range water-reducing admixture dosage" },
  { feature: "Coarse aggregate", range: "801.0 – 1145.0", unit: "kg/m³", role: "Crushed stone or gravel skeleton" },
  { feature: "Fine aggregate", range: "594.0 – 992.6", unit: "kg/m³", role: "Natural or manufactured concrete sand" },
  { feature: "Curing age", range: "1 – 365 (integer)", unit: "days", role: "Elapsed moist-curing age before cylinder break test" },
];

const MODEL_BENCHMARKS = [
  {
    model: "Linear Regression (StandardScaler + OLS)",
    cvRmse: "10.33 MPa",
    testRmse: "10.72 MPa",
    testMae: "8.48 MPa",
    testR2: "0.637",
    selected: false,
  },
  {
    model: "Gradient Boosting",
    cvRmse: "6.01 MPa",
    testRmse: "6.59 MPa",
    testMae: "4.69 MPa",
    testR2: "0.863",
    selected: false,
  },
  {
    model: "XGBoost (Default)",
    cvRmse: "5.91 MPa",
    testRmse: "6.23 MPa",
    testMae: "4.25 MPa",
    testR2: "0.877",
    selected: false,
  },
  {
    model: "Random Forest (200 trees)",
    cvRmse: "6.05 MPa",
    testRmse: "5.99 MPa",
    testMae: "4.16 MPa",
    testR2: "0.887",
    selected: false,
  },
  {
    model: "XGBoost Tuned — Active Model (v0.2-grouped)",
    cvRmse: "5.59 MPa",
    testRmse: "5.75 MPa",
    testMae: "4.04 MPa",
    testR2: "0.896",
    selected: true,
  },
];

const SECTION_LINKS = [
  { id: "motivation", label: "Research motivation" },
  { id: "concrete-problem", label: "Concrete design problem" },
  { id: "dataset-methodology", label: "Dataset & methodology" },
  { id: "model-evaluation", label: "Model evaluation" },
  { id: "optimization", label: "Optimization approach" },
  { id: "procurement", label: "Procurement methodology" },
  { id: "limitations", label: "Limitations" },
  { id: "history", label: "Development history" },
  { id: "founder", label: "Founder & lead developer" },
  { id: "references", label: "References" },
];

export function ResearchDocument() {
  return (
    <div className="bg-[#F7F5EF] text-[#172D44]">
      {/* Page Header */}
      <header className="border-b border-[#D8DFDF] bg-[#FFFFFF]">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-12 space-y-4">
          <p className="font-mono text-xs uppercase tracking-wider text-[#176B65]">
            Research &amp; Engineering Documentation
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#172D44]">
            AstraMix AI: Methodology, Validation &amp; Provenance
          </h1>
          <p className="text-sm sm:text-base text-[#536574] max-w-3xl leading-relaxed">
            Technical documentation for the concrete compressive strength prediction model,
            constrained mix search algorithm, and materials procurement directory. Maintained by{" "}
            <strong className="font-semibold text-[#172D44]">Nikolay Khachatryan</strong>, Founder
            &amp; Lead Developer.
          </p>

          {/* Table of contents */}
          <nav aria-label="Research sections" className="pt-3 flex flex-wrap gap-2">
            {SECTION_LINKS.map((s) => (
              <a
                key={s.id}
                href={`#${s.id}`}
                className="rounded border border-[#D8DFDF] bg-[#F7F5EF] hover:bg-[#EFECE4] px-2.5 py-1 text-xs font-medium text-[#172D44] transition-colors"
              >
                {s.label}
              </a>
            ))}
          </nav>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-12 space-y-14">
        {/* 1. Research Motivation */}
        <section id="motivation" className="scroll-mt-24 space-y-3">
          <p className="font-mono text-xs uppercase tracking-wider text-[#176B65]">01</p>
          <h2 className="text-2xl font-bold text-[#172D44]">Research Motivation</h2>
          <div className="space-y-3 text-sm text-[#536574] leading-relaxed max-w-3xl">
            <p>
              Portland cement production accounts for roughly 7–8% of global anthropogenic CO₂
              emissions. Reducing clinker content through supplementary cementitious materials
              (blast furnace slag and fly ash) and water-reducing admixtures lowers embodied carbon,
              but introduces non-linear hydration behavior that is difficult to evaluate with
              classical empirical tables alone.
            </p>
            <p>
              AstraMix AI was created to connect two steps that are normally handled in disconnected
              spreadsheets: preliminary computational mix evaluation (strength, constituent cost,
              and embodied carbon) and regional material procurement with explicit pricing
              provenance. Rather than hiding model uncertainty or fabricating unavailable supplier
              prices, the platform is designed around verifiable calculation boundaries.
            </p>
          </div>
        </section>

        {/* 2. The Concrete Design Problem */}
        <section id="concrete-problem" className="scroll-mt-24 space-y-3 border-t border-[#D8DFDF] pt-10">
          <p className="font-mono text-xs uppercase tracking-wider text-[#176B65]">02</p>
          <h2 className="text-2xl font-bold text-[#172D44]">The Concrete Design Problem</h2>
          <div className="space-y-3 text-sm text-[#536574] leading-relaxed max-w-3xl">
            <p>
              Proportioning a 1 m³ concrete mixture requires balancing competing engineering,
              economic, and environmental objectives:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-[#172D44]">
              <li>
                <strong className="font-semibold">Compressive strength at curing age:</strong>{" "}
                Governed strongly by water-to-cement ratio (w/c), water-to-binder ratio (w/b), total
                binder mass, supplementary binder reactivity, and curing duration.
              </li>
              <li>
                <strong className="font-semibold">Embodied carbon (A1–A3):</strong> Ordinary
                Portland cement (~0.90 kg CO₂e/kg) dominates cradle-to-gate emissions compared with
                slag (~0.07 kg CO₂e/kg), fly ash (~0.02 kg CO₂e/kg), and aggregates (~0.005 kg
                CO₂e/kg).
              </li>
              <li>
                <strong className="font-semibold">Constituent cost &amp; procurement reality:</strong>{" "}
                Unit material prices vary substantially by region, bag vs. bulk delivery, and
                minimum order quantities. High superplasticizer dosage can offset savings from lower
                cement mass.
              </li>
            </ul>
            <p>
              AstraMix explicitly separates <code className="font-mono text-xs text-[#172D44]">w/c = water / cement</code>{" "}
              from <code className="font-mono text-xs text-[#172D44]">w/b = water / (cement + slag + fly ash)</code>{" "}
              because structural durability specifications frequently constrain these ratios
              differently when supplementary binders are present.
            </p>
          </div>
        </section>

        {/* 3. Dataset and Methodology */}
        <section id="dataset-methodology" className="scroll-mt-24 space-y-4 border-t border-[#D8DFDF] pt-10">
          <p className="font-mono text-xs uppercase tracking-wider text-[#176B65]">03</p>
          <h2 className="text-2xl font-bold text-[#172D44]">Dataset &amp; Input Contract</h2>
          <div className="space-y-3 text-sm text-[#536574] leading-relaxed max-w-3xl">
            <p>
              The strength prediction regressor is trained on the UCI Concrete Compressive Strength
              dataset (Yeh, 1998): 1,030 raw laboratory observations across seven constituent
              quantities (kg/m³), curing age (days), and measured cylinder compressive strength
              (MPa, observed range 2.33–82.60 MPa).
            </p>
            <p>
              Audit of the raw 1,030 rows identified 25 exact 9-column duplicates (identical 8 inputs
              and identical measured strength) and 13 legitimate repeated laboratory tests
              (identical 8 inputs with distinct measured strengths). Under the{" "}
              <code className="font-mono text-xs text-[#172D44]">v0.2-grouped</code> protocol,
              exact 9-column duplicates are removed while repeated laboratory measurements are
              preserved, yielding <strong className="text-[#172D44]">1,005 rows across 427 unique 7-ingredient recipes</strong>.
            </p>
          </div>

          <div className="rounded-lg border border-[#D8DFDF] bg-[#FFFFFF] overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#F7F5EF] border-b border-[#D8DFDF] text-[#536574]">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Feature</th>
                  <th className="py-2.5 px-4 font-semibold font-mono">Allowed Range</th>
                  <th className="py-2.5 px-4 font-semibold">Unit</th>
                  <th className="py-2.5 px-4 font-semibold">Validation &amp; Domain Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4]">
                {INPUT_CONTRACT.map((row) => (
                  <tr key={row.feature}>
                    <td className="py-2.5 px-4 font-semibold text-[#172D44]">{row.feature}</td>
                    <td className="py-2.5 px-4 font-mono text-[#172D44]">{row.range}</td>
                    <td className="py-2.5 px-4 font-mono text-[#536574]">{row.unit}</td>
                    <td className="py-2.5 px-4 text-[#536574]">{row.role}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-[#536574]">
            Input schema v1.0.0 rejects out-of-range inputs rather than silently clamping them,
            because decision-tree ensembles cannot extrapolate reliably beyond observed training
            thresholds.
          </p>
        </section>

        {/* 4. Model Evaluation */}
        <section id="model-evaluation" className="scroll-mt-24 space-y-4 border-t border-[#D8DFDF] pt-10">
          <p className="font-mono text-xs uppercase tracking-wider text-[#176B65]">04</p>
          <h2 className="text-2xl font-bold text-[#172D44]">Model Evaluation</h2>
          <div className="space-y-3 text-sm text-[#536574] leading-relaxed max-w-3xl">
            <p>
              To measure true generalization to <strong className="text-[#172D44]">unseen concrete recipes</strong>,
              all rows sharing the same 7-ingredient proportions are grouped before splitting: 80%
              of recipe groups form the development partition (800 rows, 341 recipes) and 20% form
              an untouched grouped test set (205 rows, 86 recipes, 0 recipe overlap). Candidate
              algorithms are selected strictly by 5-fold{" "}
              <code className="font-mono text-xs text-[#172D44]">GroupKFold</code> cross-validation
              RMSE inside the development partition.
            </p>
          </div>

          <div className="rounded-lg border border-[#D8DFDF] bg-[#FFFFFF] overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#F7F5EF] border-b border-[#D8DFDF] text-[#536574]">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Model Candidate</th>
                  <th className="py-2.5 px-4 font-semibold font-mono">5-Fold GroupKFold CV RMSE</th>
                  <th className="py-2.5 px-4 font-semibold font-mono">Grouped Test RMSE</th>
                  <th className="py-2.5 px-4 font-semibold font-mono">Grouped Test MAE</th>
                  <th className="py-2.5 px-4 font-semibold font-mono">Grouped Test R²</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4] font-mono">
                {MODEL_BENCHMARKS.map((m) => (
                  <tr
                    key={m.model}
                    className={m.selected ? "bg-[#E8F3F1] font-semibold text-[#172D44]" : "text-[#536574]"}
                  >
                    <td className="py-2.5 px-4 font-sans text-[#172D44]">{m.model}</td>
                    <td className="py-2.5 px-4">{m.cvRmse}</td>
                    <td className="py-2.5 px-4">{m.testRmse}</td>
                    <td className="py-2.5 px-4">{m.testMae}</td>
                    <td className="py-2.5 px-4">{m.testR2}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Transparent Reconciliation with Historical v0.1 Random-Split Metrics */}
          <div className="rounded-lg border border-[#D8DFDF] bg-[#FFFFFF] p-5 space-y-2 text-xs text-[#536574]">
            <h3 className="font-semibold text-[#172D44]">
              Comparison with historical v0.1 random-split evaluation
            </h3>
            <p className="leading-relaxed">
              The earlier AstraMix v0.1 release reported random 80/20 row-split test metrics of{" "}
              <span className="font-mono text-[#172D44]">RMSE 4.62 MPa</span>,{" "}
              <span className="font-mono text-[#172D44]">MAE 3.03 MPa</span>, and{" "}
              <span className="font-mono text-[#172D44]">R² = 0.917</span> (exact reproduced artifact:
              RMSE 4.61 MPa, MAE 3.00 MPa, R² = 0.918). Audit of that split showed that 150 of 206
              test rows shared their exact 7 constituent quantities with training rows evaluated at
              other curing ages. Grouping by recipe eliminates that curing-age leakage, yielding the
              more conservative and realistic unseen-recipe test metrics reported above (RMSE 5.75
              MPa, MAE 4.04 MPa, R² = 0.896).
            </p>
            <p className="leading-relaxed">
              The native PHP inference engine (<code className="font-mono text-[#172D44]">xgboost_native.json</code>,
              250 trees, max depth 4) is verified against Python XGBoost across 13 reference mixes
              with maximum floating-point deviation ≤ 2.2 × 10⁻⁵ MPa.
            </p>
          </div>
        </section>

        {/* 5. Optimization Approach */}
        <section id="optimization" className="scroll-mt-24 space-y-3 border-t border-[#D8DFDF] pt-10">
          <p className="font-mono text-xs uppercase tracking-wider text-[#176B65]">05</p>
          <h2 className="text-2xl font-bold text-[#172D44]">Optimization Approach</h2>
          <div className="space-y-3 text-sm text-[#536574] leading-relaxed max-w-3xl">
            <p>
              Because boosted decision trees form piecewise-constant, non-differentiable response
              surfaces, gradient-based local solvers (such as SLSQP used in early prototypes) can
              stall on flat tree plateaus or behave inconsistently across starting points. AstraMix
              replaced SLSQP with a deterministic seeded bounded candidate search (
              <code className="font-mono text-xs text-[#172D44]">seeded_stratified_bounded_search_v1</code>
              ) combining domain anchor recipes, stratified cement/SCM grid sweeps, seeded bounded
              sampling, and local coordinate refinement within a fixed 120-evaluation budget.
            </p>
            <div className="rounded-md border border-[#D8DFDF] bg-[#FFFFFF] p-4 font-mono text-xs text-[#172D44] space-y-1">
              <p>Minimize: J = α · (CO₂ / 352.8025 kg/m³) + β · (Cost / 83.00 USD/m³)</p>
              <p className="text-[#536574]">
                Subject to: f&apos;c(x, age) ≥ target_strength · w/c ≤ max_w_c · 0.20 ≤ w/b ≤ max_w_b · x ∈ UCI bounds
              </p>
            </div>
            <p>
              Normalizing CO₂ and cost by the fixed baseline OPC 380 kg/m³ reference mix places both
              terms on a dimensionless unit scale so user preferences α and β are directly
              comparable. Every candidate undergoes independent post-search constraint verification.
              A feasible returned mix is explicitly labeled{" "}
              <code className="font-mono text-xs text-[#172D44]">best_candidate_found</code> (not a
              guaranteed global optimum and not a Pareto frontier); optimality is only asserted over
              an exhaustively evaluated finite candidate set (
              <code className="font-mono text-xs text-[#172D44]">optimal_in_finite_set</code>).
            </p>
            <p>
              <strong className="text-[#172D44]">Python vs. PHP runtime note:</strong> While strength
              prediction and candidate evaluation match across the canonical Python FastAPI backend
              and the cPanel PHP backend (maximum tree-ensemble deviation ≤ 2.2 × 10⁻⁵ MPa), the
              bounded search draws pseudo-random candidates using each runtime&apos;s native
              deterministic PRNG (NumPy PCG64 in Python vs. deterministic PHP PRNG). Consequently,
              each backend is reproducible within its own runtime for a given seed, and both enforce
              identical constraints and normalized objectives, but the two runtimes can return
              different feasible candidates rather than identical optimization vectors.
            </p>
          </div>
        </section>

        {/* 6. Procurement Data Methodology */}
        <section id="procurement" className="scroll-mt-24 space-y-3 border-t border-[#D8DFDF] pt-10">
          <p className="font-mono text-xs uppercase tracking-wider text-[#176B65]">06</p>
          <h2 className="text-2xl font-bold text-[#172D44]">Procurement Data Methodology</h2>
          <div className="space-y-3 text-sm text-[#536574] leading-relaxed max-w-3xl">
            <p>
              Materials Market organizes regional supplier data under strict provenance and
              data-integrity rules:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-[#172D44]">
              <li>
                <strong className="font-semibold">Strict category separation:</strong> Cement,
                bagged dry concrete, masonry cement, repair mortar, aggregates, and ready-mixed
                concrete are filtered strictly so unrelated suppliers are never listed as confirmed
                sellers of an unmatched material.
              </li>
              <li>
                <strong className="font-semibold">Honest pricing states:</strong> Published price
                snapshots (with source URL and observation date), official regional cost schedules,
                quote-required supplier contacts, and ambiguous packaging units are visually and
                computationally separated. Missing prices, delivery fees, VAT, and stock levels are
                never fabricated or defaulted to zero.
              </li>
              <li>
                <strong className="font-semibold">Quantity &amp; packaging arithmetic:</strong>{" "}
                Bagged products round up to whole bags, reporting required mass, purchased mass, and
                surplus mass in exact decimal arithmetic. Ready-mix orders compute truckload counts
                and fees without double-counting.
              </li>
              <li>
                <strong className="font-semibold">Locality indexing:</strong> Country-scoped city
                autocomplete uses GeoNames (CC BY 4.0) locality data. Supplier map coordinates are
                shown only for verified physical branches.
              </li>
            </ul>
          </div>
        </section>

        {/* 7. Limitations */}
        <section id="limitations" className="scroll-mt-24 space-y-3 border-t border-[#D8DFDF] pt-10">
          <p className="font-mono text-xs uppercase tracking-wider text-[#A65429]">07</p>
          <h2 className="text-2xl font-bold text-[#172D44]">Engineering Limitations</h2>
          <div className="rounded-lg border border-[#A65429]/30 bg-[#FFFFFF] p-5">
            <ul className="list-disc pl-5 space-y-2 text-xs sm:text-sm text-[#536574] leading-relaxed">
              <li>
                <strong className="text-[#172D44]">Compressive strength only:</strong> The model
                predicts laboratory cylinder compressive strength from seven standard ingredients
                and curing age. It does not predict slump/workability, air entrainment, shrinkage,
                chloride permeability, freeze-thaw durability, flexural strength, or fiber
                reinforcement effects (such as basalt or steel fibers).
              </li>
              <li>
                <strong className="text-[#172D44]">Aggregate validation error, not prediction intervals:</strong>{" "}
                The reported RMSE (5.75 MPa) and MAE (4.04 MPa) summarize aggregate performance on
                held-out recipes; they do not represent statistically calibrated per-mix confidence
                intervals.
              </li>
              <li>
                <strong className="text-[#172D44]">Univariate vs. joint distribution bounds:</strong>{" "}
                Enforcing per-ingredient min/max ranges prevents univariate extrapolation, but does
                not prove that a particular multi-ingredient combination lies in a densely sampled
                region of the 8-dimensional training space.
              </li>
              <li>
                <strong className="text-[#172D44]">Reference factors vs. confirmed quotes:</strong>{" "}
                Mix Lab cost and carbon estimates use fixed reference factors per kg. Real batching
                costs require direct merchant quotations including freight, taxes, and plant
                overhead.
              </li>
              <li>
                <strong className="text-[#172D44]">No structural certification:</strong> Satisfying
                software constraints never replaces laboratory trial mixes, certified break tests,
                or licensed structural engineering review under ACI 318, EN 206, or GOST 27006.
              </li>
            </ul>
          </div>
        </section>

        {/* 8. Development History */}
        <section id="history" className="scroll-mt-24 space-y-3 border-t border-[#D8DFDF] pt-10">
          <p className="font-mono text-xs uppercase tracking-wider text-[#176B65]">08</p>
          <h2 className="text-2xl font-bold text-[#172D44]">Development History</h2>
          <ol className="space-y-3 text-sm text-[#536574] border-l-2 border-[#D8DFDF] pl-5">
            <li>
              <strong className="text-[#172D44]">Initial release (v0.1):</strong> Built the
              FastAPI + Next.js full-stack concrete strength prediction prototype on the UCI dataset
              with linear cost/carbon factor estimation and initial SLSQP constrained optimization.
            </li>
            <li>
              <strong className="text-[#172D44]">Materials Market &amp; cPanel parity backend:</strong>{" "}
              Added the SQLite-backed international supplier directory, GeoNames city index,
              whole-bag and ready-mix pricing engine, and a pure PHP 8.2+ parity API with native
              XGBoost JSON tree inference verified against Python.
            </li>
            <li>
              <strong className="text-[#172D44]">Grouped evaluation &amp; deterministic search (v0.2-grouped):</strong>{" "}
              Audited recipe leakage across curing ages, implemented deduplicated 7-ingredient
              GroupKFold evaluation, replaced conditional SLSQP with deterministic seeded bounded
              search and normalized objectives, and enforced incomplete-factor safeguards.
            </li>
          </ol>
        </section>

        {/* 9. Founder & Lead Developer */}
        <section id="founder" className="scroll-mt-24 space-y-4 border-t border-[#D8DFDF] pt-10">
          <p className="font-mono text-xs uppercase tracking-wider text-[#176B65]">09</p>
          <h2 className="text-2xl font-bold text-[#172D44]">Founder &amp; Lead Developer</h2>

          <div className="rounded-lg border border-[#D8DFDF] bg-[#FFFFFF] p-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
            <div className="md:col-span-4 rounded-md border border-dashed border-[#B8C4C4] bg-[#F7F5EF] p-5 flex flex-col justify-between min-h-[180px]">
              <div className="space-y-1">
                <p className="font-mono text-[11px] uppercase tracking-wider text-[#176B65]">
                  Nikolay Khachatryan
                </p>
                <p className="text-xs font-semibold text-[#172D44]">
                  Founder &amp; Lead Developer, AstraMix AI
                </p>
              </div>
              <p className="text-[11px] text-[#536574] leading-relaxed pt-4">
                Portrait and laboratory photography space reserved for approved owner-supplied
                images.
              </p>
            </div>

            <div className="md:col-span-8 space-y-3 text-sm text-[#536574] leading-relaxed">
              <h3 className="text-lg font-bold text-[#172D44]">Nikolay Khachatryan</h3>
              <p>
                Nikolay Khachatryan is the Founder and Lead Developer of AstraMix AI. He designed
                and built the platform at the intersection of concrete materials research, applied
                machine learning, and full-stack engineering software.
              </p>
              <p>
                His work on AstraMix focuses on making computational concrete mix evaluation
                transparent and disciplined — combining grouped machine learning validation,
                explicit physical and domain bounds, deterministic constrained search, and verified
                materials procurement records without overstating what statistical models can prove
                in place of laboratory testing.
              </p>
              <div className="pt-2 flex flex-wrap gap-3 text-xs">
                <Link
                  href="/mix-lab"
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#176B65] hover:bg-[#10564F] text-white px-3.5 py-2 font-semibold transition-colors"
                >
                  <span>Explore Mix Lab</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <Link
                  href="/materials-market"
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#D8DFDF] bg-[#F7F5EF] hover:bg-[#EFECE4] text-[#172D44] px-3.5 py-2 font-semibold transition-colors"
                >
                  <span>Explore Materials Market</span>
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* 10. References */}
        <section id="references" className="scroll-mt-24 space-y-3 border-t border-[#D8DFDF] pt-10">
          <p className="font-mono text-xs uppercase tracking-wider text-[#176B65]">10</p>
          <h2 className="text-2xl font-bold text-[#172D44]">References</h2>
          <ol className="list-decimal pl-5 space-y-2 text-xs sm:text-sm text-[#536574] leading-relaxed">
            <li>
              Yeh, I.-C. (1998). Modeling of strength of high-performance concrete using artificial
              neural networks. <em>Cement and Concrete Research</em>, 28(12), 1797–1808. UCI Machine
              Learning Repository Concrete Compressive Strength Dataset.
            </li>
            <li>
              Chen, T., &amp; Guestrin, C. (2016). XGBoost: A scalable tree boosting system.{" "}
              <em>Proceedings of the 22nd ACM SIGKDD International Conference on Knowledge Discovery and Data Mining</em>.
            </li>
            <li>
              Jones, C., &amp; Hammond, G. (2019). <em>Inventory of Carbon &amp; Energy (ICE) Database v3.0</em>.
              Circular Ecology — Cradle-to-gate (A1–A3) embodied carbon coefficients.
            </li>
            <li>
              ACI Committee 211 &amp; 318 (<em>Standard Practice for Selecting Proportions for Normal,
              Heavyweight, and Mass Concrete</em>; <em>Building Code Requirements for Structural Concrete</em>),
              EN 206 (<em>Concrete — Specification, performance, production and conformity</em>), and
              GOST 27006.
            </li>
            <li>
              GeoNames Geographical Database (CC BY 4.0) —{" "}
              <a
                href="https://www.geonames.org/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#176B65] underline"
              >
                https://www.geonames.org/
              </a>
              .
            </li>
          </ol>
        </section>
      </div>
    </div>
  );
}
