import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

const TRAINING_BOUNDS_SUMMARY = [
  { name: "Cement", range: "102.0 – 540.0 kg/m³" },
  { name: "Blast Furnace Slag", range: "0.0 – 359.4 kg/m³" },
  { name: "Fly Ash", range: "0.0 – 200.1 kg/m³" },
  { name: "Mixing Water", range: "121.75 – 247.0 kg/m³" },
  { name: "Superplasticizer", range: "0.0 – 32.2 kg/m³" },
  { name: "Coarse Aggregate", range: "801.0 – 1145.0 kg/m³" },
  { name: "Fine Aggregate", range: "594.0 – 992.6 kg/m³" },
  { name: "Curing Age", range: "1 – 365 whole days" },
];

export default function MixLabHubPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="border-b border-[#D8DFDF] pb-6 space-y-2">
        <p className="font-mono text-xs uppercase tracking-wider text-[#176B65]">
          Mix Lab
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#172D44]">
          Concrete Strength Prediction &amp; Mix Optimization
        </h1>
        <p className="text-sm text-[#536574] max-w-3xl leading-relaxed">
          Evaluate a known 1 m³ concrete composition or search for feasible constituent proportions
          under explicit strength, water-to-cement (w/c), and water-to-binder (w/b) constraints.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
        <div className="flex flex-col justify-between rounded-lg border border-[#D8DFDF] bg-[#FFFFFF] p-6 space-y-6">
          <div className="space-y-3">
            <p className="font-mono text-xs uppercase tracking-wider text-[#176B65]">
              Workflow 1 · Known Recipe
            </p>
            <h2 className="text-xl font-bold text-[#172D44]">
              Strength Prediction
            </h2>
            <p className="text-sm text-[#536574] leading-relaxed">
              Enter constituent quantities per m³ and curing age to estimate laboratory cylinder
              compressive strength (MPa), ingredient cost, and cradle-to-gate embodied carbon.
            </p>
            <ul className="space-y-2 pt-2 border-t border-[#EFECE4] text-xs text-[#172D44]">
              <li>
                Active XGBoost model (v0.2-grouped) with held-out unseen-recipe validation RMSE
                5.75 MPa and MAE 4.04 MPa.
              </li>
              <li>
                Separate w/c and w/b tracking with expandable per-ingredient cost and CO₂e
                breakdowns.
              </li>
              <li>
                Direct recipe transfer to Materials Market and printable session Reports.
              </li>
            </ul>
          </div>

          <div className="pt-4 border-t border-[#D8DFDF]">
            <Link
              href="/mix-lab/predict"
              className="inline-flex items-center gap-2 rounded-md bg-[#176B65] hover:bg-[#10564F] text-white px-4 py-2.5 text-xs font-semibold transition-colors"
            >
              <span>Open Strength Prediction</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-lg border border-[#D8DFDF] bg-[#FFFFFF] p-6 space-y-6">
          <div className="space-y-3">
            <p className="font-mono text-xs uppercase tracking-wider text-[#A65429]">
              Workflow 2 · Target &amp; Constraints
            </p>
            <h2 className="text-xl font-bold text-[#172D44]">
              Constrained Mix Optimization
            </h2>
            <p className="text-sm text-[#536574] leading-relaxed">
              Specify target compressive strength, curing age, maximum w/c and w/b ratios, and
              normalized cost/carbon weights to search for a feasible candidate mix inside the
              validated model domain.
            </p>
            <ul className="space-y-2 pt-2 border-t border-[#EFECE4] text-xs text-[#172D44]">
              <li>
                Deterministic seeded bounded search minimizing normalized CO₂ and ingredient cost
                within UCI dataset bounds.
              </li>
              <li>
                Distinguishes feasible search candidates from global optima and reports explicit
                diagnostics when no feasible mix is found.
              </li>
              <li>
                Transfers returned candidates directly into Strength Prediction, Materials Market,
                and Reports.
              </li>
            </ul>
          </div>

          <div className="pt-4 border-t border-[#D8DFDF]">
            <Link
              href="/mix-lab/optimize"
              className="inline-flex items-center gap-2 rounded-md bg-[#A65429] hover:bg-[#8B431E] text-white px-4 py-2.5 text-xs font-semibold transition-colors"
            >
              <span>Open Mix Optimization</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-[#D8DFDF] bg-[#FFFFFF] p-6 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#172D44]">
            Supported Model Input Bounds (1,030-Mix UCI Envelope)
          </h2>
          <Link
            href="/research#dataset-methodology"
            className="text-xs font-medium text-[#176B65] hover:underline"
          >
            Full schema &amp; methodology
          </Link>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {TRAINING_BOUNDS_SUMMARY.map((item) => (
            <div
              key={item.name}
              className="rounded-md border border-[#D8DFDF] bg-[#F7F5EF] p-3"
            >
              <div className="text-xs font-medium text-[#172D44]">{item.name}</div>
              <div className="mt-1 font-mono text-xs text-[#176B65]">
                {item.range}
              </div>
            </div>
          ))}
        </div>
        <p className="text-xs text-[#536574]">
          These bounds define the univariate training range of the prediction model, not structural
          code compliance limits. All candidate mixes require laboratory trial batching and testing.
        </p>
      </div>
    </div>
  );
}
