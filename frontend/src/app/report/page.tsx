"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { Printer, ArrowRight } from "lucide-react";
import { useReport } from "@/lib/context/ReportContext";
import { formatNumber, formatCurrency } from "@/lib/utils/formatUnits";
import { MIX_FIELD_LABELS, MIX_FIELD_ORDER, MIX_FIELD_UNITS } from "@/types/mix";
import {
  computeWaterBinderRatio,
  computeWaterCementRatio,
} from "@/lib/constants/mixDefaults";

export default function ReportPreviewPage() {
  const { report, hydrated, refreshFromStorage, clearReport } = useReport();

  // Always sync from sessionStorage on mount so client-side navigation reflects the latest Mix Lab run.
  useEffect(() => {
    refreshFromStorage();
  }, [refreshFromStorage]);

  const hasAnything = Boolean(
    report.strength || report.co2 || report.cost || report.optimized
  );
  const activeMix =
    report.strength?.mix ??
    report.optimized?.mix ??
    report.cost?.mix ??
    report.co2?.mix;
  const prov = report.provenance;

  const wcRatio =
    prov?.water_cement_ratio ??
    (activeMix ? computeWaterCementRatio(activeMix.water, activeMix.cement) : null);
  const wbRatio =
    prov?.water_binder_ratio ??
    (activeMix
      ? computeWaterBinderRatio(
          activeMix.water,
          activeMix.cement,
          activeMix.blastFurnaceSlag,
          activeMix.flyAsh
        )
      : null);

  const totalBinder = activeMix
    ? activeMix.cement + activeMix.blastFurnaceSlag + activeMix.flyAsh
    : null;
  const totalMass = activeMix
    ? activeMix.cement +
      activeMix.blastFurnaceSlag +
      activeMix.flyAsh +
      activeMix.water +
      activeMix.superplasticizer +
      activeMix.coarseAggregate +
      activeMix.fineAggregate
    : null;

  const evaluatedTimestamp = prov?.evaluated_at || report.savedAt || null;
  let formattedTimestamp = "Not recorded";
  if (evaluatedTimestamp) {
    try {
      const parsedDate = new Date(evaluatedTimestamp);
      formattedTimestamp = Number.isNaN(parsedDate.getTime())
        ? evaluatedTimestamp
        : parsedDate.toLocaleString("en-US", {
            dateStyle: "medium",
            timeStyle: "long",
          });
    } catch {
      formattedTimestamp = evaluatedTimestamp;
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-10 space-y-8">
      {/* Header & Print Controls */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 border-b border-[#D8DFDF] pb-5">
        <div className="space-y-1.5">
          <p className="font-mono text-xs uppercase tracking-wider text-[#176B65]">
            Mix Evaluation Record
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#172D44]">
            Concrete Mix Engineering Report
          </h1>
          <p className="text-sm text-[#536574]">
            Printable snapshot of the most recent Mix Lab prediction or constrained optimization
            from this browser session.
          </p>
        </div>

        {hasAnything && (
          <div className="flex flex-wrap items-center gap-2 no-print shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#176B65] hover:bg-[#10564F] text-white px-4 py-2 text-xs font-semibold transition-colors"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Print / Save PDF</span>
            </button>
            <button
              type="button"
              onClick={clearReport}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D8DFDF] bg-[#FFFFFF] hover:bg-[#EFECE4] px-3 py-2 text-xs font-medium text-[#536574] transition-colors"
            >
              Clear session
            </button>
          </div>
        )}
      </div>

      {!hydrated ? (
        <div className="rounded-lg border border-[#D8DFDF] bg-[#FFFFFF] p-6 text-sm text-[#536574]">
          Loading session report...
        </div>
      ) : !hasAnything ? (
        <div className="rounded-lg border border-[#D8DFDF] bg-[#FFFFFF] p-8 space-y-4">
          <h2 className="text-base font-semibold text-[#172D44]">
            No Mix Evaluation Recorded in This Session
          </h2>
          <p className="text-sm text-[#536574] max-w-xl leading-relaxed">
            Run a strength prediction or constrained mix optimization in Mix Lab. The evaluated
            recipe, model outputs, breakdowns, and provenance metadata will populate this report
            automatically.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href="/mix-lab/predict"
              className="inline-flex items-center gap-1.5 rounded-md bg-[#176B65] hover:bg-[#10564F] text-white px-4 py-2 text-xs font-semibold transition-colors"
            >
              <span>Open Strength Prediction</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <Link
              href="/mix-lab/optimize"
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D8DFDF] bg-[#F7F5EF] hover:bg-[#EFECE4] text-[#172D44] px-4 py-2 text-xs font-semibold transition-colors"
            >
              <span>Open Mix Optimization</span>
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Document Metadata Strip */}
          <div className="rounded-lg border border-[#D8DFDF] bg-[#FFFFFF] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs print-avoid-break">
            <div>
              <span className="text-[#536574] block">Evaluated timestamp</span>
              <span className="font-mono font-medium text-[#172D44]">{formattedTimestamp}</span>
            </div>
            <div>
              <span className="text-[#536574] block">Active strength model</span>
              <span className="font-mono font-medium text-[#172D44]">
                {prov?.model_version ?? report.strength?.modelUsed ?? "v0.2-grouped"} (XGBoost)
              </span>
            </div>
            <div>
              <span className="text-[#536574] block">Input schema / Platform</span>
              <span className="font-mono font-medium text-[#172D44]">
                v{prov?.schema_version ?? "1.0.0"} · AstraMix AI
              </span>
            </div>
          </div>

          {/* 1. Primary Results Summary */}
          <section className="space-y-3 print-avoid-break">
            <h2 className="font-mono text-xs uppercase tracking-wider text-[#536574]">
              1. Evaluated Performance &amp; Factor Estimates (per 1 m³)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-lg border border-[#D8DFDF] bg-[#FFFFFF] p-4 space-y-1">
                <p className="text-xs text-[#536574]">Predicted Compressive Strength</p>
                <p className="font-mono text-2xl font-bold text-[#172D44]">
                  {report.strength
                    ? `${formatNumber(report.strength.predictedStrengthMPa, 2)} MPa`
                    : "Not recorded"}
                </p>
                <p className="text-[11px] text-[#536574]">
                  {activeMix ? `At ${activeMix.ageDays} days curing · ` : ""}
                  {report.strength?.estimatedErrorRMSEMPa != null
                    ? `Aggregate test RMSE: ${report.strength.estimatedErrorRMSEMPa} MPa`
                    : "Laboratory cylinder basis"}
                </p>
              </div>

              <div className="rounded-lg border border-[#D8DFDF] bg-[#FFFFFF] p-4 space-y-1">
                <p className="text-xs text-[#536574]">
                  {report.cost?.isComplete === false
                    ? "Ingredient Cost (Incomplete Subtotal)"
                    : "Estimated Ingredient Cost"}
                </p>
                <p className="font-mono text-2xl font-bold text-[#172D44]">
                  {report.cost
                    ? `${formatCurrency(report.cost.totalCostPerM3, report.cost.currency)} / m³`
                    : "Not recorded"}
                </p>
                <p className="text-[11px] text-[#536574]">
                  Reference factor estimate only (not a merchant quote)
                </p>
              </div>

              <div className="rounded-lg border border-[#D8DFDF] bg-[#FFFFFF] p-4 space-y-1">
                <p className="text-xs text-[#536574]">
                  {report.co2?.isComplete === false
                    ? "Embodied Carbon (Incomplete Subtotal)"
                    : "Estimated Embodied Carbon"}
                </p>
                <p className="font-mono text-2xl font-bold text-[#172D44]">
                  {report.co2
                    ? `${formatNumber(report.co2.totalCO2KgPerM3, 2)} kg CO₂e/m³`
                    : "Not recorded"}
                </p>
                <p className="text-[11px] text-[#536574]">
                  Cradle-to-gate (A1–A3) constituent materials
                </p>
              </div>
            </div>
          </section>

          {/* 2. Evaluated Concrete Recipe & Ratios */}
          {activeMix && (
            <section className="space-y-3 print-avoid-break">
              <h2 className="font-mono text-xs uppercase tracking-wider text-[#536574]">
                2. Mix Proportions (1 m³) &amp; Water-Binder Ratios
              </h2>
              <div className="rounded-lg border border-[#D8DFDF] bg-[#FFFFFF] overflow-hidden">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-[#F7F5EF] border-b border-[#D8DFDF] text-[#536574]">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">Constituent / Parameter</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Value</th>
                      <th className="py-2.5 px-4 font-semibold">Unit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE4]">
                    {MIX_FIELD_ORDER.map((field) => (
                      <tr key={field}>
                        <td className="py-2 px-4 font-medium text-[#172D44]">
                          {MIX_FIELD_LABELS[field]}
                        </td>
                        <td className="py-2 px-4 font-mono text-right text-[#172D44]">
                          {activeMix[field] !== undefined ? activeMix[field] : "Not recorded"}
                        </td>
                        <td className="py-2 px-4 font-mono text-[#536574]">
                          {MIX_FIELD_UNITS[field]}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-t border-[#D8DFDF] bg-[#F7F5EF] p-4 text-xs">
                  <div>
                    <span className="text-[#536574] block">w/c (water / cement)</span>
                    <span className="font-mono font-semibold text-[#172D44]">
                      {wcRatio !== null ? wcRatio.toFixed(4) : "Not recorded"}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#536574] block">w/b (water / binder)</span>
                    <span className="font-mono font-semibold text-[#172D44]">
                      {wbRatio !== null ? wbRatio.toFixed(4) : "Not recorded"}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#536574] block">Total binder</span>
                    <span className="font-mono font-semibold text-[#172D44]">
                      {totalBinder !== null ? `${totalBinder.toFixed(2)} kg/m³` : "Not recorded"}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#536574] block">Total constituent mass</span>
                    <span className="font-mono font-semibold text-[#172D44]">
                      {totalMass !== null ? `${totalMass.toFixed(1)} kg/m³` : "Not recorded"}
                    </span>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* 3. Cost & Carbon Breakdowns */}
          {((report.cost?.lineItems && report.cost.lineItems.length > 0) ||
            (report.co2?.lineItems && report.co2.lineItems.length > 0)) && (
            <section className="space-y-3 print-avoid-break">
              <h2 className="font-mono text-xs uppercase tracking-wider text-[#536574]">
                3. Constituent Cost &amp; Embodied Carbon Breakdown
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {report.cost?.lineItems && report.cost.lineItems.length > 0 && (
                  <div className="rounded-lg border border-[#D8DFDF] bg-[#FFFFFF] overflow-hidden">
                    <div className="border-b border-[#D8DFDF] bg-[#F7F5EF] px-4 py-2.5 text-xs font-semibold text-[#172D44]">
                      Ingredient Cost Estimate ({report.cost.currency}/m³)
                    </div>
                    <table className="w-full text-left text-xs border-collapse">
                      <tbody className="divide-y divide-[#EFECE4]">
                        {report.cost.lineItems.map((li) => (
                          <tr key={li.material}>
                            <td className="py-2 px-4 text-[#172D44]">
                              {li.label}{" "}
                              <span className="font-mono text-[11px] text-[#536574]">
                                ({li.quantity_kg_per_m3} kg)
                              </span>
                            </td>
                            <td className="py-2 px-4 font-mono text-right text-[#172D44]">
                              {li.status === "missing_price" ? (
                                <span className="text-[#805700]">Missing price</span>
                              ) : (
                                `${Number(li.cost_per_m3 ?? 0).toFixed(2)} ${report.cost?.currency ?? "USD"}`
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {report.co2?.lineItems && report.co2.lineItems.length > 0 && (
                  <div className="rounded-lg border border-[#D8DFDF] bg-[#FFFFFF] overflow-hidden">
                    <div className="border-b border-[#D8DFDF] bg-[#F7F5EF] px-4 py-2.5 text-xs font-semibold text-[#172D44]">
                      Embodied Carbon Estimate (kg CO₂e/m³)
                    </div>
                    <table className="w-full text-left text-xs border-collapse">
                      <tbody className="divide-y divide-[#EFECE4]">
                        {report.co2.lineItems.map((li) => (
                          <tr key={li.material}>
                            <td className="py-2 px-4 text-[#172D44]">
                              {li.label}{" "}
                              <span className="font-mono text-[11px] text-[#536574]">
                                ({li.quantity_kg_per_m3} kg)
                              </span>
                            </td>
                            <td className="py-2 px-4 font-mono text-right text-[#172D44]">
                              {li.status === "missing_factor" ? (
                                <span className="text-[#805700]">Missing factor</span>
                              ) : (
                                `${Number(li.co2_kg_per_m3 ?? 0).toFixed(2)} kg CO₂e`
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* 4. Optimization Search Record (if run) */}
          {report.optimized && (
            <section className="space-y-3 print-avoid-break">
              <h2 className="font-mono text-xs uppercase tracking-wider text-[#536574]">
                4. Constrained Search &amp; Optimization Record
              </h2>
              <div className="rounded-lg border border-[#D8DFDF] bg-[#FFFFFF] p-5 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFECE4] pb-2.5">
                  <span className="font-semibold text-[#172D44]">
                    {report.optimized.statusLabel ??
                      (report.optimized.success
                        ? "Best feasible candidate found within search budget"
                        : "No feasible candidate found within search budget")}
                  </span>
                  <span className="font-mono text-[11px] rounded bg-[#F7F5EF] border border-[#D8DFDF] px-2 py-0.5 text-[#172D44]">
                    {report.optimized.solverStatus ?? "not_recorded"} · is_optimum=
                    {String(Boolean(report.optimized.isOptimum))}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono text-[11px] text-[#536574]">
                  <div>
                    Normalized objective J: {report.optimized.objectiveValue.toFixed(4)}
                  </div>
                  <div>
                    Search method: {report.optimized.searchMethod ?? "seeded_stratified_bounded_search_v1"}
                  </div>
                  <div>
                    Seed &amp; evaluations: seed={report.optimized.seed ?? 42},{" "}
                    {report.optimized.evaluationsUsed ?? "—"} /{" "}
                    {report.optimized.evaluationBudget ?? "—"}
                  </div>
                  <div>
                    Normalization refs: CO₂={report.optimized.co2ReferenceKgPerM3 ?? 352.8025} kg/m³,
                    Cost={report.optimized.costReferencePerM3 ?? 83.0} USD/m³
                  </div>
                  {prov?.target_strength_mpa !== undefined && (
                    <div>
                      Constraints: f&apos;c ≥ {prov.target_strength_mpa} MPa, max w/c ≤{" "}
                      {prov.max_w_c_ratio ?? "—"}
                      {prov.max_w_b_ratio != null ? `, max w/b ≤ ${prov.max_w_b_ratio}` : ""}
                    </div>
                  )}
                  {prov?.alpha_weight !== undefined && (
                    <div>
                      Preference weights: α={prov.alpha_weight}, β={prov.beta_weight}
                    </div>
                  )}
                </div>

                {report.optimized.failureReason && (
                  <p className="text-[#B42318] font-medium">
                    Failure diagnostic: {report.optimized.failureReason}
                  </p>
                )}
              </div>
            </section>
          )}

          {/* 5. Assumptions, Data Sources & Provenance */}
          <section className="space-y-3 print-avoid-break">
            <h2 className="font-mono text-xs uppercase tracking-wider text-[#536574]">
              5. Calculation Provenance &amp; Data Sources
            </h2>
            <div className="rounded-lg border border-[#D8DFDF] bg-[#FFFFFF] p-5 space-y-4 text-xs">
              {prov ? (
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 font-mono text-[11px]">
                  <div className="flex justify-between gap-2 border-b border-[#EFECE4] py-1">
                    <dt className="text-[#536574]">Model ID</dt>
                    <dd className="text-[#172D44]">{prov.model_id ?? "Not recorded"}</dd>
                  </div>
                  <div className="flex justify-between gap-2 border-b border-[#EFECE4] py-1">
                    <dt className="text-[#536574]">Model Version</dt>
                    <dd className="text-[#172D44]">{prov.model_version ?? "Not recorded"}</dd>
                  </div>
                  <div className="flex justify-between gap-2 border-b border-[#EFECE4] py-1">
                    <dt className="text-[#536574]">Price Factor Set</dt>
                    <dd className="text-[#172D44]">
                      {prov.price_source_id ?? "Not recorded"} ({prov.currency ?? "USD"})
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2 border-b border-[#EFECE4] py-1">
                    <dt className="text-[#536574]">Emission Factor Set</dt>
                    <dd className="text-[#172D44]">
                      {prov.emission_factor_set_id ?? "Not recorded"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2 border-b border-[#EFECE4] py-1">
                    <dt className="text-[#536574]">System Boundary</dt>
                    <dd className="text-[#172D44]">
                      {prov.system_boundary ?? "Cradle-to-Gate (A1–A3)"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2 border-b border-[#EFECE4] py-1">
                    <dt className="text-[#536574]">Comparison Basis</dt>
                    <dd className="text-[#172D44]">
                      {prov.reference_label ?? prov.comparison_mode ?? "Not recorded"}
                    </dd>
                  </div>
                </dl>
              ) : (
                <p className="text-[#536574]">
                  Detailed provenance metadata was not present on this session record. Re-run an
                  evaluation in Mix Lab to attach complete provenance.
                </p>
              )}

              {/* Explicit Separation: Ingredient Estimates vs Confirmed Quotations */}
              <div className="rounded border border-[#A65429]/30 bg-[#F5E7DB]/50 p-3.5 text-[#172D44] space-y-1">
                <p className="font-semibold">
                  Distinction between ingredient estimates and commercial quotations
                </p>
                <p className="text-[#536574] leading-relaxed">
                  The cost figures in this report are preliminary per-m³ ingredient estimates
                  computed from reference unit factors. They exclude batching plant overhead,
                  delivery, pumping, VAT/sales tax, and local market fluctuations. Use{" "}
                  <Link
                    href="/materials-market"
                    className="font-semibold text-[#176B65] underline"
                  >
                    Materials Market
                  </Link>{" "}
                  and request written quotations directly from local suppliers before procurement.
                </p>
              </div>
            </div>
          </section>

          {/* 6. Engineering Limitations */}
          <section className="space-y-2 print-avoid-break border-t border-[#D8DFDF] pt-5">
            <h2 className="font-mono text-xs uppercase tracking-wider text-[#536574]">
              6. Engineering Limitations
            </h2>
            <ul className="list-disc pl-5 space-y-1 text-xs text-[#536574] leading-relaxed">
              <li>
                Compressive strength predictions reflect laboratory cylinder test behavior from the
                1,030-mix UCI dataset (aggregate unseen-recipe test RMSE 5.75 MPa, MAE 4.04 MPa; not
                a calibrated per-recipe confidence interval).
              </li>
              <li>
                The model does not evaluate workability/slump, air content, aggregate grading,
                durability/exposure classes, fiber reinforcement, or cement brand chemistry.
              </li>
              <li>
                Satisfying model constraints does not certify structural compliance under ACI 318,
                EN 206, GOST 27006, or local building codes. Physical trial batches and certified
                compressive tests are mandatory prior to structural placement.
              </li>
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
