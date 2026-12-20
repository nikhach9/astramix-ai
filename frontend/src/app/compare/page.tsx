import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/PageHeader";

export const metadata: Metadata = {
  title: "Model Benchmarks",
  description:
    "Reproducible 5-fold GroupKFold CV and grouped unseen-recipe test benchmarks across Linear Regression, Gradient Boosting, Random Forest, and XGBoost.",
  alternates: {
    canonical: "https://astramix-ai.com/research#model-evaluation",
  },
};

const BENCHMARK_ROWS = [
  { model: "Linear Regression (StandardScaler + OLS)", cvRmse: "10.33", testRmse: "10.72", testMae: "8.48", testR2: "0.637", selected: false },
  { model: "Gradient Boosting", cvRmse: "6.01", testRmse: "6.59", testMae: "4.69", testR2: "0.863", selected: false },
  { model: "XGBoost (Default)", cvRmse: "5.91", testRmse: "6.23", testMae: "4.25", testR2: "0.877", selected: false },
  { model: "Random Forest", cvRmse: "6.05", testRmse: "5.99", testMae: "4.16", testR2: "0.887", selected: false },
  { model: "XGBoost Tuned (Active v0.2-grouped)", cvRmse: "5.59", testRmse: "5.75", testMae: "4.04", testR2: "0.896", selected: true },
];

export default function ModelComparisonPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-10 space-y-6">
      <PageHeader
        eyebrow="Validation Artifacts"
        title="Model Evaluation Benchmarks"
        subtitle="Verified results from 5-fold GroupKFold cross-validation (341 recipes) and an untouched 20% grouped unseen-recipe test set (86 recipes, 0 recipe overlap)."
      />

      <div className="rounded-lg border border-[#D8DFDF] bg-[#FFFFFF] overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-[#F7F5EF] border-b border-[#D8DFDF] text-[#536574]">
            <tr>
              <th className="py-2.5 px-4 font-semibold">Model</th>
              <th className="py-2.5 px-4 font-semibold font-mono">CV RMSE (MPa)</th>
              <th className="py-2.5 px-4 font-semibold font-mono">Test RMSE (MPa)</th>
              <th className="py-2.5 px-4 font-semibold font-mono">Test MAE (MPa)</th>
              <th className="py-2.5 px-4 font-semibold font-mono">Test R²</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFECE4] font-mono">
            {BENCHMARK_ROWS.map((r) => (
              <tr
                key={r.model}
                className={r.selected ? "bg-[#E8F3F1] font-semibold text-[#172D44]" : "text-[#536574]"}
              >
                <td className="py-2.5 px-4 font-sans text-[#172D44]">{r.model}</td>
                <td className="py-2.5 px-4">{r.cvRmse}</td>
                <td className="py-2.5 px-4">{r.testRmse}</td>
                <td className="py-2.5 px-4">{r.testMae}</td>
                <td className="py-2.5 px-4">{r.testR2}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-[#536574]">
        Full protocol details, duplicate provenance, and comparison with the historical v0.1 random
        row split are documented in{" "}
        <Link href="/research#model-evaluation" className="font-semibold text-[#176B65] underline">
          Research &amp; Methodology
        </Link>
        .
      </p>
    </div>
  );
}
