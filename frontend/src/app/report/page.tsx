"use client";

import Link from "next/link";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ResultCard } from "@/components/results/ResultCard";
import { ResultSummaryGrid } from "@/components/results/ResultSummaryGrid";
import { OptimizedMixSummary } from "@/components/results/OptimizedMixSummary";
import { useReport } from "@/lib/context/ReportContext";
import { formatNumber, formatCurrency } from "@/lib/utils/formatUnits";
import { MIX_FIELD_LABELS, MIX_FIELD_ORDER, MIX_FIELD_UNITS } from "@/types/mix";

export default function ReportPreviewPage() {
  const { report, clearReport } = useReport();

  const hasAnything = Boolean(report.strength || report.co2 || report.cost || report.optimized);
  const activeMix = report.strength?.mix ?? report.optimized?.mix ?? report.cost?.mix ?? report.co2?.mix;
  const prov = report.provenance;

  return (
    <div className="mx-auto max-w-4xl px-6 py-10">
      <PageHeader
        eyebrow="Session"
        title="Report Preview & Reproducibility Record"
        subtitle="A complete snapshot of the most recent prediction and optimization results from this browser session, including mix quantities, model version, factor sets, and search parameters."
      />

      {!hasAnything && (
        <Card className="flex flex-col items-start gap-4">
          <p className="text-sm text-ink-muted">
            Nothing to show yet. Run a prediction or optimization and it will
            appear here with full calculation provenance.
          </p>
          <div className="flex gap-3">
            <Link href="/predict">
              <Button variant="secondary">Go to Predict Strength</Button>
            </Link>
            <Link href="/optimize">
              <Button variant="secondary">Go to Optimize Mix</Button>
            </Link>
          </div>
        </Card>
      )}

      {hasAnything && (
        <div className="flex flex-col gap-10">
          {(report.strength || report.co2 || report.cost) && (
            <section>
              <h2 className="mb-4 font-mono text-xs uppercase tracking-wide2 text-ink-faint">
                Latest evaluation summary
              </h2>
              <ResultSummaryGrid>
                {report.strength && (
                  <ResultCard
                    label="Predicted Strength"
                    value={formatNumber(report.strength.predictedStrengthMPa)}
                    unit="MPa"
                    sublabel={`Model: ${report.strength.modelUsed ?? "v0.2-grouped"}`}
                  />
                )}
                {report.co2 && (
                  <ResultCard
                    label={report.co2.isComplete === false ? "CO₂ (Known Subtotal — Incomplete)" : "Embodied CO₂"}
                    value={formatNumber(report.co2.totalCO2KgPerM3)}
                    unit="kg/m³"
                  />
                )}
                {report.cost && (
                  <ResultCard
                    label={report.cost.isComplete === false ? "Cost (Known Subtotal — Incomplete)" : "Ingredient Cost"}
                    value={formatCurrency(report.cost.totalCostPerM3, report.cost.currency)}
                    unit="/ m³"
                  />
                )}
              </ResultSummaryGrid>
            </section>
          )}

          {activeMix && (
            <section>
              <h2 className="mb-4 font-mono text-xs uppercase tracking-wide2 text-ink-faint">
                Concrete Mix Quantities (1 m³) &amp; Curing Age
              </h2>
              <Card>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  {MIX_FIELD_ORDER.map((field) => (
                    <div key={field} className="rounded border border-line bg-paper p-2.5">
                      <div className="text-ink-muted">{MIX_FIELD_LABELS[field]}</div>
                      <div className="mt-1 font-mono font-bold text-ink">
                        {activeMix[field] ?? "—"} {MIX_FIELD_UNITS[field]}
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </section>
          )}

          {report.optimized && (
            <section>
              <h2 className="mb-4 font-mono text-xs uppercase tracking-wide2 text-ink-faint">
                Latest constrained search result
              </h2>
              <OptimizedMixSummary result={report.optimized} />
            </section>
          )}

          <section>
            <h2 className="mb-4 font-mono text-xs uppercase tracking-wide2 text-ink-faint">
              Reproducibility &amp; Provenance Metadata
            </h2>
            <Card>
              {prov ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 font-mono text-xs text-ink-muted">
                  <div>Schema Version: {prov.schema_version ?? "1.0.0"}</div>
                  <div>Model Version: {prov.model_version ?? report.strength?.modelUsed ?? "v0.2-grouped"}</div>
                  <div>Curing Age: {prov.curing_age_days ?? activeMix?.ageDays ?? "Not recorded"} days</div>
                  <div>w/c Ratio (water/cement): {prov.water_cement_ratio ?? "Not recorded"}</div>
                  <div>w/b Ratio (water/binder): {prov.water_binder_ratio ?? "Not recorded"}</div>
                  <div>Price Source ID: {prov.price_source_id ?? "Not recorded"} ({prov.currency ?? "USD"})</div>
                  <div>Emission Factor Set: {prov.emission_factor_set_id ?? "Not recorded"}</div>
                  <div>System Boundary: {prov.system_boundary ?? "Cradle-to-Gate (A1–A3)"}</div>
                  {prov.search_method && (
                    <>
                      <div>Search Method: {prov.search_method}</div>
                      <div>Search Seed &amp; Budget: seed={prov.seed ?? 42}, budget={prov.evaluations_used ?? 0}/{prov.evaluation_budget ?? 120} evals</div>
                      <div>Normalization References: CO₂={prov.co2_reference_kg_per_m3 ?? 352.8025} kg/m³, Cost={prov.cost_reference_per_m3 ?? 83.0} USD/m³</div>
                      <div>Objective Weights: α={prov.alpha_weight ?? 1.0}, β={prov.beta_weight ?? 1.0}</div>
                      <div>Constraints: target ≥ {prov.target_strength_mpa} MPa, max w/c ≤ {prov.max_w_c_ratio}{prov.max_w_b_ratio ? `, max w/b ≤ ${prov.max_w_b_ratio}` : ""}</div>
                    </>
                  )}
                </div>
              ) : (
                <p className="text-xs text-ink-muted">
                  Legacy session record: detailed provenance metadata was not stored with this earlier entry. Run a fresh evaluation or optimization in Mix Lab to record full provenance.
                </p>
              )}
            </Card>
          </section>

          <div>
            <Button variant="ghost" onClick={clearReport}>
              Clear session report
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
