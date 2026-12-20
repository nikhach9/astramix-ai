import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

const REFERENCE_MIX_PREVIEW = [
  { label: "Cement", value: "350.0 kg/m³" },
  { label: "Water", value: "175.0 kg/m³" },
  { label: "Superplasticizer", value: "3.5 kg/m³" },
  { label: "Coarse / Fine Agg.", value: "1020 / 760 kg/m³" },
  { label: "Curing Age", value: "28 days" },
  { label: "w/c · w/b Ratio", value: "0.500 · 0.500" },
];

export default function HomePage() {
  return (
    <div className="bg-[#F7F5EF] text-[#172D44]">
      {/* Hero */}
      <section className="border-b border-[#D8DFDF] bg-[#FFFFFF]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            <div className="lg:col-span-7 space-y-5">
              <p className="font-mono text-xs uppercase tracking-wider text-[#176B65]">
                Civil Engineering &amp; Materials Procurement
              </p>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[#172D44] leading-[1.12]">
                Concrete mix design and material procurement.
              </h1>

              <p className="text-base sm:text-lg text-[#536574] leading-relaxed max-w-2xl">
                AstraMix AI combines two focused tools for preliminary concrete mixture work:{" "}
                <strong className="font-semibold text-[#172D44]">Mix Lab</strong> estimates
                compressive strength, ingredient cost, and embodied carbon or searches for
                constraint-satisfying proportions, and{" "}
                <strong className="font-semibold text-[#172D44]">Materials Market</strong>{" "}
                compares cement, aggregates, and ready-mixed concrete suppliers with verified
                pricing provenance.
              </p>

              <div className="pt-2 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3">
                <Link
                  href="/mix-lab"
                  className="inline-flex items-center justify-center gap-2 rounded-md bg-[#176B65] hover:bg-[#10564F] text-white px-5 py-3 text-sm font-semibold transition-colors"
                >
                  <span>Design or evaluate a concrete mix</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>

                <Link
                  href="/materials-market"
                  className="inline-flex items-center justify-center gap-2 rounded-md border border-[#A65429] bg-[#FFFFFF] hover:bg-[#F5E7DB] text-[#A65429] px-5 py-3 text-sm font-semibold transition-colors"
                >
                  <span>Find materials and compare prices</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>

              <div className="pt-4 border-t border-[#D8DFDF] flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#536574]">
                <span>
                  Founded &amp; developed by{" "}
                  <Link
                    href="/research#founder"
                    className="font-semibold text-[#172D44] underline decoration-[#B8C4C4] underline-offset-4 hover:text-[#176B65]"
                  >
                    Nikolay Khachatryan
                  </Link>
                </span>
                <span>Grouped test RMSE: 5.75 MPa (R² = 0.896)</span>
                <Link
                  href="/research"
                  className="text-[#176B65] font-medium hover:underline"
                >
                  Read methodology &amp; model card
                </Link>
              </div>
            </div>

            {/* Authentic Product Specimen Preview (clean technical panel pending owner lab photography) */}
            <div className="lg:col-span-5">
              <div className="rounded-lg border border-[#D8DFDF] bg-[#F7F5EF] p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-[#D8DFDF] pb-3">
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-wider text-[#536574]">
                      Verified Reference Evaluation
                    </p>
                    <p className="text-sm font-semibold text-[#172D44] mt-0.5">
                      Standard 28-day Mix · Model v0.2-grouped
                    </p>
                  </div>
                  <Link
                    href="/mix-lab/predict"
                    className="text-xs font-semibold text-[#176B65] hover:underline whitespace-nowrap"
                  >
                    Open in Mix Lab
                  </Link>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-md border border-[#D8DFDF] bg-[#FFFFFF] p-3">
                    <div className="text-[11px] text-[#536574]">Compressive Strength</div>
                    <div className="mt-1 font-mono text-xl font-bold text-[#172D44]">
                      49.09
                    </div>
                    <div className="font-mono text-[11px] text-[#536574]">MPa @ 28d</div>
                  </div>
                  <div className="rounded-md border border-[#D8DFDF] bg-[#FFFFFF] p-3">
                    <div className="text-[11px] text-[#536574]">Ingredient Cost</div>
                    <div className="mt-1 font-mono text-xl font-bold text-[#172D44]">
                      $81.60
                    </div>
                    <div className="font-mono text-[11px] text-[#536574]">USD / m³</div>
                  </div>
                  <div className="rounded-md border border-[#D8DFDF] bg-[#FFFFFF] p-3">
                    <div className="text-[11px] text-[#536574]">Embodied Carbon</div>
                    <div className="mt-1 font-mono text-xl font-bold text-[#146C43]">
                      326.4
                    </div>
                    <div className="font-mono text-[11px] text-[#536574]">kg CO₂e/m³</div>
                  </div>
                </div>

                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-[#D8DFDF] pt-3 text-xs">
                  {REFERENCE_MIX_PREVIEW.map((row) => (
                    <div key={row.label} className="flex items-baseline justify-between gap-2">
                      <dt className="text-[#536574]">{row.label}</dt>
                      <dd className="font-mono font-medium text-[#172D44]">{row.value}</dd>
                    </div>
                  ))}
                </dl>

                <p className="text-[11px] text-[#536574] leading-relaxed border-t border-[#D8DFDF] pt-3">
                  Outputs reflect the active XGBoost model evaluated on held-out unseen UCI recipes
                  (aggregate test RMSE 5.75 MPa, MAE 4.04 MPa). Ingredient cost and cradle-to-gate
                  carbon are linear factor estimates per m³.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Two Core Products */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Mix Lab */}
          <div className="rounded-lg border border-[#D8DFDF] bg-[#FFFFFF] p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <p className="font-mono text-xs uppercase tracking-wider text-[#176B65]">
                01 · Mix Lab
              </p>
              <h2 className="text-xl sm:text-2xl font-bold text-[#172D44]">
                Strength Prediction &amp; Constrained Mix Optimization
              </h2>
              <p className="text-sm text-[#536574] leading-relaxed">
                Evaluate a known 1 m³ recipe for laboratory cylinder compressive strength,
                ingredient cost, and cradle-to-gate CO₂e emissions, or search for feasible
                proportions meeting target strength and separate water-to-cement (w/c) and
                water-to-binder (w/b) limits.
              </p>
              <ul className="space-y-2 pt-2 text-xs text-[#172D44] border-t border-[#EFECE4]">
                <li>
                  Strict univariate bounds from the 1,030-mix UCI dataset; out-of-range values are
                  rejected rather than clamped.
                </li>
                <li>
                  Deterministic seeded bounded search with normalized cost and carbon weights,
                  explicitly separating feasibility from global optimality.
                </li>
                <li>
                  One-click transfer of evaluated or candidate mixes to Materials Market and
                  printable engineering Reports.
                </li>
              </ul>
            </div>

            <div className="pt-4 border-t border-[#D8DFDF] flex flex-wrap items-center gap-3">
              <Link
                href="/mix-lab/predict"
                className="inline-flex items-center gap-1.5 rounded-md bg-[#176B65] hover:bg-[#10564F] text-white px-4 py-2 text-xs font-semibold transition-colors"
              >
                <span>Strength Prediction</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <Link
                href="/mix-lab/optimize"
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D8DFDF] bg-[#F7F5EF] hover:bg-[#EFECE4] text-[#172D44] px-4 py-2 text-xs font-semibold transition-colors"
              >
                <span>Mix Optimization</span>
              </Link>
            </div>
          </div>

          {/* Materials Market */}
          <div className="rounded-lg border border-[#D8DFDF] bg-[#FFFFFF] p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <p className="font-mono text-xs uppercase tracking-wider text-[#A65429]">
                02 · Materials Market
              </p>
              <h2 className="text-xl sm:text-2xl font-bold text-[#172D44]">
                Regional Material Pricing &amp; Supplier Directory
              </h2>
              <p className="text-sm text-[#536574] leading-relaxed">
                Convert a Mix Lab recipe into batch ingredient quantities or compare standalone
                orders for cement, dry mixes, aggregates, and ready-mixed concrete across indexed
                countries and GeoNames localities.
              </p>
              <ul className="space-y-2 pt-2 text-xs text-[#172D44] border-t border-[#EFECE4]">
                <li>
                  Whole-bag rounding with purchased mass and surplus reporting, unit conversions
                  (kg, tonnes, bags, lb, m³, yd³), and ready-mix truckload calculations.
                </li>
                <li>
                  Strict category filtering separating cement, dry concrete, aggregates, mortar, and
                  ready-mixed concrete.
                </li>
                <li>
                  Explicit provenance distinguishing published price snapshots, quote-required
                  suppliers, regional benchmarks, and missing cost components.
                </li>
              </ul>
            </div>

            <div className="pt-4 border-t border-[#D8DFDF] flex flex-wrap items-center gap-3">
              <Link
                href="/materials-market"
                className="inline-flex items-center gap-1.5 rounded-md bg-[#A65429] hover:bg-[#8B431E] text-white px-4 py-2 text-xs font-semibold transition-colors"
              >
                <span>Open Materials Market</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <Link
                href="/report"
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D8DFDF] bg-[#F7F5EF] hover:bg-[#EFECE4] text-[#172D44] px-4 py-2 text-xs font-semibold transition-colors"
              >
                <span>Session Report</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Essential Engineering Scope & Limitations */}
      <section className="border-t border-[#D8DFDF] bg-[#FFFFFF]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10">
          <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-6">
            <div className="space-y-2 max-w-3xl">
              <h2 className="font-mono text-xs uppercase tracking-wider text-[#A65429]">
                Engineering Scope &amp; Limitations
              </h2>
              <p className="text-sm text-[#172D44] leading-relaxed">
                AstraMix AI estimates laboratory cylinder compressive strength from seven standard
                concrete constituents and curing age (1–365 days). It does not model slump or
                workability, durability, fiber reinforcement, aggregate gradation, or site curing
                conditions.
              </p>
              <p className="text-xs text-[#536574] leading-relaxed">
                Model validation error (RMSE 5.75 MPa, MAE 4.04 MPa on held-out grouped recipes) is
                an aggregate benchmark, not a per-mix confidence interval. Every concrete design
                must be verified through physical trial batching and standard strength testing under
                applicable codes (ACI 318, EN 206, GOST 27006) before field placement.
              </p>
            </div>

            <div className="shrink-0 flex flex-col gap-2">
              <Link
                href="/research"
                className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#D8DFDF] bg-[#F7F5EF] hover:bg-[#EFECE4] px-4 py-2.5 text-xs font-semibold text-[#172D44] transition-colors"
              >
                <span>Training bounds &amp; research documentation</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
