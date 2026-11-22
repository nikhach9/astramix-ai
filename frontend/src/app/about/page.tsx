import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";

export default function AboutResearchPage() {
  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <PageHeader
        eyebrow="Reference"
        title="About Research"
        subtitle="How AstraMix AI's four models fit together."
      />

      <div className="flex flex-col gap-6">
        <Card>
          <h2 className="text-sm font-semibold text-ink">Strength prediction</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            Given a mix design (cement, slag, fly ash, water, superplasticizer,
            aggregates, and curing age), the backend model predicts compressive
            strength in MPa. The model identifier returned with each prediction
            is shown alongside the result so predictions stay traceable to the
            model version that produced them.
          </p>
        </Card>

        <Card>
          <h2 className="text-sm font-semibold text-ink">CO₂ and cost estimation</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            CO₂ output and material cost are estimated per m³ from the same mix
            design, using a per-material breakdown so it is possible to see
            which components of a mix contribute most to emissions or cost.
          </p>
        </Card>

        <Card>
          <h2 className="text-sm font-semibold text-ink">Mix optimization (Bounded Candidate Search)</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            The optimizer executes a deterministic seeded bounded candidate
            search within the validated UCI training domain: it normalizes
            embodied CO₂ and ingredient cost against fixed reference values
            (352.8025 kg CO₂e/m³ and 83.00 USD/m³) before applying user weights,
            enforces hard target strength, w/c, and w/b constraints, and
            separates feasibility from global optimality claims.
          </p>
        </Card>

        <Card>
          <h2 className="text-sm font-semibold text-ink">Model Comparison</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            The Model Comparison page is reserved for benchmarking prediction
            models against each other (RMSE, MAE, R²). It stays empty until a
            comparison endpoint exists on the backend, rather than showing
            placeholder figures.
          </p>
        </Card>
      </div>
    </div>
  );
}
