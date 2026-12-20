"use client";

import {
  ConcreteMixInput,
  MIX_FIELD_LABELS,
  MIX_FIELD_ORDER,
  MIX_FIELD_UNITS,
} from "@/types/mix";
import {
  MIX_FIELD_CONSTRAINTS,
  computeWaterBinderRatio,
  computeWaterCementRatio,
  validateConcreteMix,
} from "@/lib/constants/mixDefaults";
import { FormField } from "./FormField";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";

interface MixInputFormProps {
  value: ConcreteMixInput;
  onChange: (value: ConcreteMixInput) => void;
  onSubmit: () => void;
  errors?: Record<string, string>;
  onClearFieldError?: (field: string) => void;
  submitLabel?: string;
  loading?: boolean;
}

const INPUT_GROUPS: Array<{
  title: string;
  description: string;
  fields: Array<keyof ConcreteMixInput>;
}> = [
  {
    title: "Cementitious materials",
    description: "Portland cement and supplementary cementitious binders per 1 m³.",
    fields: ["cement", "blastFurnaceSlag", "flyAsh"],
  },
  {
    title: "Water and admixtures",
    description: "Mixing water mass and high-range water-reducing admixture dosage.",
    fields: ["water", "superplasticizer"],
  },
  {
    title: "Aggregates",
    description: "Coarse stone/gravel skeleton and fine concrete sand.",
    fields: ["coarseAggregate", "fineAggregate"],
  },
  {
    title: "Curing conditions",
    description: "Elapsed moist-curing age in whole days prior to compressive cylinder testing.",
    fields: ["ageDays"],
  },
];

export function MixInputForm({
  value,
  onChange,
  onSubmit,
  errors = {},
  onClearFieldError,
  submitLabel = "Evaluate mix",
  loading = false,
}: MixInputFormProps) {
  const wcRatio = computeWaterCementRatio(value.water, value.cement);
  const wbRatio = computeWaterBinderRatio(
    value.water,
    value.cement,
    value.blastFurnaceSlag,
    value.flyAsh
  );
  const totalBinder =
    (Number.isFinite(value.cement) ? value.cement : 0) +
    (Number.isFinite(value.blastFurnaceSlag) ? value.blastFurnaceSlag : 0) +
    (Number.isFinite(value.flyAsh) ? value.flyAsh : 0);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validationErrors = validateConcreteMix(value);
    const firstInvalidField = MIX_FIELD_ORDER.find(
      (f) => validationErrors[f] || errors[f]
    );
    if (firstInvalidField) {
      document.getElementById(firstInvalidField)?.focus();
    }
    onSubmit();
  };

  return (
    <form onSubmit={handleFormSubmit} noValidate className="flex flex-col gap-5">
      <div className="rounded-md border border-[#D8DFDF] bg-[#FFFFFF] px-3.5 py-2.5 text-xs text-[#536574] leading-relaxed">
        <span className="font-semibold text-[#172D44]">Training-data bounds:</span>{" "}
        Input limits reflect the empirical UCI dataset envelope (1,030 laboratory concrete mixes).
        Out-of-range values are rejected rather than silently clamped. Passing these bounds does not
        verify structural code compliance or workability.
      </div>

      {INPUT_GROUPS.map((group) => (
        <fieldset key={group.title} className="space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-0.5 border-b border-[#D8DFDF] pb-1.5">
            <legend className="text-xs font-semibold uppercase tracking-wider text-[#172D44]">
              {group.title}
            </legend>
            <span className="text-[11px] text-[#536574]">{group.description}</span>
          </div>

          <div
            className={`grid grid-cols-1 gap-3 ${
              group.fields.length === 1 ? "sm:grid-cols-1" : "sm:grid-cols-2"
            }`}
          >
            {group.fields.map((field) => {
              const constraint = MIX_FIELD_CONSTRAINTS[field];
              return (
                <FormField
                  key={field}
                  id={field}
                  label={MIX_FIELD_LABELS[field]}
                  unit={MIX_FIELD_UNITS[field]}
                  value={value[field]}
                  min={constraint.min}
                  max={constraint.max}
                  step={constraint.step}
                  isInteger={constraint.isInteger}
                  presets={constraint.presets}
                  error={errors[field]}
                  onChange={(v) => {
                    onChange({ ...value, [field]: v });
                    if (errors[field] && onClearFieldError) {
                      onClearFieldError(field);
                    }
                  }}
                />
              );
            })}
          </div>
        </fieldset>
      ))}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-md border border-[#D8DFDF] bg-[#FFFFFF] p-3 text-xs">
        <div>
          <span className="text-[#536574] block">Water / cement (w/c)</span>
          <span className="font-mono text-sm font-semibold tabular-nums text-[#172D44]">
            {wcRatio > 0 ? wcRatio.toFixed(3) : "—"}
          </span>
        </div>
        <div>
          <span className="text-[#536574] block">Water / binder (w/b)</span>
          <span
            className={`font-mono text-sm font-semibold tabular-nums ${
              wbRatio >= 0.2 && wbRatio <= 1.0 ? "text-[#146C43]" : "text-[#B42318]"
            }`}
          >
            {wbRatio > 0 ? wbRatio.toFixed(3) : "—"}
          </span>
          <span className="ml-1 text-[11px] text-[#536574]">(0.20–1.00)</span>
        </div>
        <div>
          <span className="text-[#536574] block">Total binder</span>
          <span className="font-mono text-sm font-semibold tabular-nums text-[#172D44]">
            {totalBinder.toFixed(1)} kg/m³
          </span>
        </div>
      </div>

      <Button type="submit" disabled={loading} className="w-full sm:w-auto">
        {loading && <Spinner />}
        {loading ? "Evaluating..." : submitLabel}
      </Button>
    </form>
  );
}
