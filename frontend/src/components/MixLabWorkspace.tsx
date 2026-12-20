"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  Info,
} from "lucide-react";
import { ConcreteMixInput, MIX_FIELD_ORDER } from "@/types/mix";
import {
  DEFAULT_MIX,
  computeWaterBinderRatio,
  computeWaterCementRatio,
  validateConcreteMix,
} from "@/lib/constants/mixDefaults";
import { MixInputForm } from "@/components/forms/MixInputForm";
import { ApiError, apiGet, apiPost } from "@/lib/api/client";
import { saveLastReport } from "@/lib/utils/reportStorage";

interface MixLabWorkspaceProps {
  initialMode?: "predict" | "optimize";
}

const COLOR_STYLES: Record<
  string,
  {
    border: string;
    badgeBg: string;
    badgeText: string;
    valueText: string;
  }
> = {
  green: {
    border: "border-[#146C43]/35",
    badgeBg: "bg-[#E6F4EC]",
    badgeText: "text-[#146C43]",
    valueText: "text-[#146C43]",
  },
  yellow: {
    border: "border-[#805700]/35",
    badgeBg: "bg-[#FFF3CD]",
    badgeText: "text-[#805700]",
    valueText: "text-[#805700]",
  },
  red: {
    border: "border-[#B42318]/35",
    badgeBg: "bg-[#FCE9E7]",
    badgeText: "text-[#B42318]",
    valueText: "text-[#B42318]",
  },
  neutral: {
    border: "border-[#D8DFDF]",
    badgeBg: "bg-[#EDF0F2]",
    badgeText: "text-[#536574]",
    valueText: "text-[#172D44]",
  },
};

function toCanonicalMixPayload(mix: ConcreteMixInput) {
  return {
    cement: Number(mix.cement),
    blast_furnace_slag: Number(mix.blastFurnaceSlag),
    fly_ash: Number(mix.flyAsh),
    water: Number(mix.water),
    superplasticizer: Number(mix.superplasticizer),
    coarse_aggregate: Number(mix.coarseAggregate),
    fine_aggregate: Number(mix.fineAggregate),
    age: Number(mix.ageDays),
  };
}

function fromCanonicalMixPayload(raw: Record<string, number>): ConcreteMixInput {
  return {
    cement: Number(raw.cement ?? 350),
    blastFurnaceSlag: Number(raw.blast_furnace_slag ?? 0),
    flyAsh: Number(raw.fly_ash ?? 0),
    water: Number(raw.water ?? 175),
    superplasticizer: Number(raw.superplasticizer ?? 3.5),
    coarseAggregate: Number(raw.coarse_aggregate ?? 1020),
    fineAggregate: Number(raw.fine_aggregate ?? 760),
    ageDays: Number(raw.age ?? 28),
  };
}

export function MixLabWorkspace({ initialMode = "predict" }: MixLabWorkspaceProps) {
  const router = useRouter();
  const isOptimizePage = initialMode === "optimize";

  const [mix, setMix] = useState<ConcreteMixInput>(DEFAULT_MIX);
  const [transferredBanner, setTransferredBanner] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Advanced comparison & target context (expandable in Predict mode)
  const [showAdvancedComparison, setShowAdvancedComparison] = useState(false);
  const [targetStrengthText, setTargetStrengthText] = useState<string>("");
  const [targetClass, setTargetClass] = useState<string>("");
  const [comparisonMode, setComparisonMode] = useState<"selected_reference" | "market_cohort">(
    "selected_reference"
  );
  const [tolerancePct, setTolerancePct] = useState<number>(5.0);

  // Optimizer parameters
  const [optTargetMpa, setOptTargetMpa] = useState<string>("40");
  const [optAgeDays, setOptAgeDays] = useState<string>("28");
  const [optMaxWc, setOptMaxWc] = useState<string>("0.55");
  const [optMaxWb, setOptMaxWb] = useState<string>("0.48");
  const [optAlpha, setOptAlpha] = useState<string>("1.0");
  const [optBeta, setOptBeta] = useState<string>("1.0");
  const [optErrors, setOptErrors] = useState<Record<string, string>>({});

  // Results state
  const [evalResult, setEvalResult] = useState<any | null>(null);
  const [optStatusInfo, setOptStatusInfo] = useState<any | null>(null);
  const [expandedCard, setExpandedCard] = useState<Record<string, boolean>>({
    strength: false,
    cost: false,
    emissions: false,
    provenance: false,
  });

  // Materials Market transfer volume
  const [projectVolumeM3, setProjectVolumeM3] = useState<string>("5.0");
  const [schemaInfo, setSchemaInfo] = useState<any | null>(null);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    apiGet("/schema/mix-input", { signal: controller.signal })
      .then((data) => {
        if (!cancelled) setSchemaInfo(data);
      })
      .catch(() => null);

    if (!isOptimizePage) {
      let initialMixToEval = DEFAULT_MIX;
      let initialTargetMpa: number | null = null;
      let usedTransfer = false;

      if (typeof window !== "undefined") {
        const transferredRaw = window.sessionStorage.getItem(
          "astramix_predict_candidate_transfer"
        );
        if (transferredRaw) {
          try {
            const parsed = JSON.parse(transferredRaw);
            if (parsed?.mix) {
              initialMixToEval = fromCanonicalMixPayload(parsed.mix);
              usedTransfer = true;
              setMix(initialMixToEval);
              if (parsed.target_strength_mpa) {
                setTargetStrengthText(String(parsed.target_strength_mpa));
                initialTargetMpa = Number(parsed.target_strength_mpa);
                setShowAdvancedComparison(true);
              }
              setTransferredBanner(
                "Loaded candidate mix from Mix Optimization. Displaying full evaluation below."
              );
            }
          } catch {
            // ignore malformed transfer payload
          }
        }
      }

      setLoading(true);
      apiPost<any>(
        "/mix-lab/evaluate",
        {
          mix: toCanonicalMixPayload(initialMixToEval),
          target_strength_mpa: initialTargetMpa,
          comparison_mode: "selected_reference",
          tolerance_pct: 5.0,
          currency: "USD",
        },
        { signal: controller.signal }
      )
        .then((data) => {
          if (cancelled) return;
          setEvalResult(data);
          persistEvaluationToReport(data, initialMixToEval);
          if (usedTransfer && typeof window !== "undefined") {
            window.sessionStorage.removeItem("astramix_predict_candidate_transfer");
          }
        })
        .catch(() => null)
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [isOptimizePage]);

  function persistEvaluationToReport(data: any, evaluatedMix: ConcreteMixInput) {
    if (!data?.cards) return;
    const strCard = data.cards.predicted_strength ?? data.cards.strength;
    const co2Card = data.cards.estimated_embodied_emissions ?? data.cards.emissions;
    const costCard = data.cards.estimated_ingredient_cost ?? data.cards.cost;
    if (!strCard || !co2Card || !costCard) return;

    saveLastReport({
      createdAt: new Date().toISOString(),
      mix: evaluatedMix,
      provenance: data.provenance,
      strength: {
        predictedStrengthMPa: Number(strCard.headline_value ?? 0),
        ageDays: Number(strCard.curing_age_days ?? evaluatedMix.ageDays),
        waterCementRatio: Number(data.provenance?.water_cement_ratio ?? 0),
        waterBinderRatio: Number(data.provenance?.water_binder_ratio ?? 0),
        modelVersion: data.provenance?.model_version ?? "v0.2-grouped",
        warnings: strCard.details?.warnings ?? [],
        estimatedErrorRMSEMPa: strCard.details?.estimated_error_rmse_mpa,
        estimatedErrorMAEMPa: strCard.details?.estimated_error_mae_mpa,
        comparisonSummary: strCard.summary,
      },
      co2: {
        totalCo2KgPerM3: Number(
          co2Card.known_subtotal_co2_kg_per_m3 ?? co2Card.headline_value ?? 0
        ),
        breakdownKgPerM3: co2Card.details?.breakdown_kg_per_m3 ?? {},
        lineItems: co2Card.details?.line_items ?? [],
        isComplete: Boolean(co2Card.is_complete ?? true),
        comparisonSummary: co2Card.summary,
      },
      cost: {
        currency: costCard.currency ?? "USD",
        totalCostPerM3: Number(
          costCard.known_subtotal_per_m3 ?? costCard.headline_value ?? 0
        ),
        breakdownPerM3: costCard.details?.breakdown_per_m3 ?? {},
        lineItems: costCard.details?.line_items ?? [],
        isComplete: Boolean(costCard.is_complete ?? true),
        comparisonSummary: costCard.summary,
      },
    });
  }

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleRunEvaluation = async () => {
    setBannerError(null);
    const clientErrors = validateConcreteMix(mix);

    if (targetStrengthText.trim() !== "") {
      const tVal = Number(targetStrengthText.trim());
      if (!Number.isFinite(tVal) || tVal <= 0 || tVal > 150) {
        setBannerError(
          "Target compressive strength must be a finite number between 0 and 150 MPa."
        );
        return;
      }
    }

    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      setBannerError("Correct the highlighted input bounds before running prediction.");
      const firstField = MIX_FIELD_ORDER.find((f) => clientErrors[f]);
      if (firstField) {
        document.getElementById(firstField)?.focus();
      }
      return;
    }

    setFieldErrors({});
    setLoading(true);

    try {
      const payload: Record<string, any> = {
        mix: toCanonicalMixPayload(mix),
        target_strength_mpa:
          targetStrengthText.trim() !== "" ? Number(targetStrengthText.trim()) : null,
        target_strength_class: targetClass || null,
        comparison_mode: comparisonMode,
        tolerance_pct: tolerancePct,
        currency: "USD",
      };

      const data = await apiPost<any>("/mix-lab/evaluate", payload);
      setEvalResult(data);
      persistEvaluationToReport(data, mix);
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(err.fieldErrors);
        setBannerError(err.message);
      } else {
        setBannerError("Unable to evaluate mix. Check the API connection and try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRunOptimization = async (e: React.FormEvent) => {
    e.preventDefault();
    setBannerError(null);
    const errs: Record<string, string> = {};

    const tMpa = Number(optTargetMpa.trim());
    if (optTargetMpa.trim() === "" || !Number.isFinite(tMpa) || tMpa <= 0 || tMpa > 150) {
      errs.target_strength_mpa = "Target strength must be a finite number in (0, 150] MPa.";
    }

    const ageNum = Number(optAgeDays.trim());
    if (
      optAgeDays.trim() === "" ||
      !Number.isFinite(ageNum) ||
      !Number.isInteger(ageNum) ||
      ageNum < 1 ||
      ageNum > 365
    ) {
      errs.age = "Curing age must be a whole integer between 1 and 365 days.";
    }

    const wcNum = Number(optMaxWc.trim());
    if (optMaxWc.trim() === "" || !Number.isFinite(wcNum) || wcNum <= 0 || wcNum > 2.0) {
      errs.max_w_c_ratio = "Max w/c ratio (water / cement) must be in (0.0, 2.0].";
    }

    let wbNum: number | null = null;
    if (optMaxWb.trim() !== "") {
      wbNum = Number(optMaxWb.trim());
      if (!Number.isFinite(wbNum) || wbNum < 0.2 || wbNum > 1.0) {
        errs.max_w_b_ratio = "Max w/b ratio (water / total binder) must be in [0.20, 1.00].";
      }
    }

    const alphaNum = Number(optAlpha.trim());
    const betaNum = Number(optBeta.trim());
    if (optAlpha.trim() === "" || !Number.isFinite(alphaNum) || alphaNum < 0) {
      errs.alpha = "Carbon weight (α) must be a non-negative number.";
    }
    if (optBeta.trim() === "" || !Number.isFinite(betaNum) || betaNum < 0) {
      errs.beta = "Cost weight (β) must be a non-negative number.";
    }
    if (!errs.alpha && !errs.beta && alphaNum === 0 && betaNum === 0) {
      errs.alpha = "Carbon weight (α) and cost weight (β) cannot both be zero.";
    }

    if (Object.keys(errs).length > 0) {
      setOptErrors(errs);
      const firstId = Object.keys(errs)[0];
      document.getElementById(`opt-${firstId}`)?.focus();
      return;
    }

    setOptErrors({});
    setLoading(true);
    try {
      const data = await apiPost<any>("/mix-lab/optimize", {
        constraints: {
          target_strength_mpa: tMpa,
          age: ageNum,
          max_w_c_ratio: wcNum,
          max_w_b_ratio: wbNum,
          alpha: alphaNum,
          beta: betaNum,
        },
        comparison_mode: comparisonMode,
        tolerance_pct: tolerancePct,
      });

      setOptStatusInfo({
        success: Boolean(data.success),
        isOptimum: Boolean(data.is_optimum),
        solverStatus: data.solver_status,
        failureReason: data.failure_reason,
        statusLabel:
          data.status_label ??
          (data.success
            ? "Best feasible candidate found within search budget"
            : "No feasible candidate found within the search budget"),
        warnings: data.warnings ?? [],
        objectiveValue: data.objective_value,
        rawWeightedObjective: data.raw_weighted_objective,
        searchMethod: data.search_method,
        seed: data.seed,
        evaluationBudget: data.evaluation_budget,
        evaluationsUsed: data.evaluations_used,
        co2Reference: data.co2_reference_kg_per_m3,
        costReference: data.cost_reference_per_m3,
      });

      const resolvedMix = data.mix ? fromCanonicalMixPayload(data.mix) : mix;
      if (data.mix) {
        setMix(resolvedMix);
      }
      if (data.cards) {
        setEvalResult({
          success: true,
          mix: data.mix,
          cards: data.cards,
          provenance: data.provenance,
        });
      }

      const strCard = data.cards?.predicted_strength ?? data.cards?.strength;
      const co2Card = data.cards?.estimated_embodied_emissions ?? data.cards?.emissions;
      const costCard = data.cards?.estimated_ingredient_cost ?? data.cards?.cost;

      saveLastReport({
        createdAt: new Date().toISOString(),
        mix: resolvedMix,
        provenance: data.provenance,
        strength: {
          predictedStrengthMPa: Number(data.predicted_strength_mpa ?? strCard?.headline_value ?? 0),
          ageDays: Number(resolvedMix.ageDays),
          waterCementRatio: Number(data.water_cement_ratio ?? 0),
          waterBinderRatio: Number(data.water_binder_ratio ?? 0),
          modelVersion: data.provenance?.model_version ?? "v0.2-grouped",
          warnings: strCard?.details?.warnings ?? data.warnings ?? [],
          estimatedErrorRMSEMPa: strCard?.details?.estimated_error_rmse_mpa,
          estimatedErrorMAEMPa: strCard?.details?.estimated_error_mae_mpa,
          comparisonSummary: strCard?.summary,
        },
        co2: {
          totalCo2KgPerM3: Number(
            data.co2_kg_per_m3 ?? co2Card?.known_subtotal_co2_kg_per_m3 ?? 0
          ),
          breakdownKgPerM3: co2Card?.details?.breakdown_kg_per_m3 ?? {},
          lineItems: co2Card?.details?.line_items ?? [],
          isComplete: Boolean(co2Card?.is_complete ?? true),
          comparisonSummary: co2Card?.summary,
        },
        cost: {
          currency: costCard?.currency ?? "USD",
          totalCostPerM3: Number(data.cost_per_m3 ?? costCard?.known_subtotal_per_m3 ?? 0),
          breakdownPerM3: costCard?.details?.breakdown_per_m3 ?? {},
          lineItems: costCard?.details?.line_items ?? [],
          isComplete: Boolean(costCard?.is_complete ?? true),
          comparisonSummary: costCard?.summary,
        },
        optimized: {
          mix: resolvedMix,
          predictedStrengthMPa: Number(data.predicted_strength_mpa ?? 0),
          co2KgPerM3: Number(data.co2_kg_per_m3 ?? 0),
          costPerM3: Number(data.cost_per_m3 ?? 0),
          objectiveValue: Number(data.objective_value ?? 0),
          rawWeightedObjective: Number(data.raw_weighted_objective ?? 0),
          co2ReferenceKgPerM3: Number(data.co2_reference_kg_per_m3 ?? 352.8025),
          costReferencePerM3: Number(data.cost_reference_per_m3 ?? 83.0),
          waterCementRatio: Number(data.water_cement_ratio ?? 0),
          waterBinderRatio: Number(data.water_binder_ratio ?? 0),
          success: Boolean(data.success),
          isOptimum: Boolean(data.is_optimum),
          solverStatus: data.solver_status,
          statusLabel: data.status_label,
          failureReason: data.failure_reason,
          searchMethod: data.search_method,
          seed: data.seed,
          evaluationBudget: data.evaluation_budget,
          evaluationsUsed: data.evaluations_used,
          warnings: data.warnings ?? [],
        },
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setBannerError(err.message);
      } else {
        setBannerError("Optimization request failed. Check the API connection and try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleUseCandidateInPrediction = () => {
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem(
        "astramix_predict_candidate_transfer",
        JSON.stringify({
          mix: toCanonicalMixPayload(mix),
          target_strength_mpa: Number(optTargetMpa) || null,
        })
      );
    }
    router.push("/mix-lab/predict");
  };

  const handleUseMixInMarket = () => {
    const vol = Number(projectVolumeM3);
    if (!Number.isFinite(vol) || vol <= 0) {
      setBannerError("Enter a positive batch volume in m³ before transferring to Materials Market.");
      return;
    }
    const transferPayload = {
      mix: toCanonicalMixPayload(mix),
      project_volume_m3: vol,
      predicted_strength_mpa:
        evalResult?.cards?.predicted_strength?.headline_value ?? null,
    };
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem(
        "astramix_market_basket_transfer",
        JSON.stringify(transferPayload)
      );
    }
    router.push(`/materials-market?fromMixLab=1&volume=${encodeURIComponent(String(vol))}`);
  };

  const cards = evalResult?.cards;
  const provenance = evalResult?.provenance;

  const hasCustomComparison =
    targetStrengthText.trim() !== "" ||
    targetClass !== "" ||
    comparisonMode !== "selected_reference" ||
    tolerancePct !== 5.0;

  const activeWc = computeWaterCementRatio(mix.water, mix.cement);
  const activeWb = computeWaterBinderRatio(
    mix.water,
    mix.cement,
    mix.blastFurnaceSlag,
    mix.flyAsh
  );

  // Explicit state classification for optimization recipe readout (Section 6)
  const optimizationStateLabel = !optStatusInfo
    ? {
        badge: "Starting recipe",
        tone: "bg-[#EDF0F2] text-[#536574] border-[#D8DFDF]",
        note: "Default reference mix shown before optimization. Run constrained optimization above to generate a search candidate.",
      }
    : optStatusInfo.success && optStatusInfo.isOptimum
    ? {
        badge: "Optimum within finite set",
        tone: "bg-[#E6F4EC] text-[#146C43] border-[#146C43]/35",
        note: "Exhaustively verified optimum over the declared finite candidate set. Still requires laboratory trial batching.",
      }
    : optStatusInfo.success
    ? {
        badge: "Feasible candidate found",
        tone: "bg-[#E6F4EC] text-[#146C43] border-[#146C43]/35",
        note: "Best feasible candidate found within the deterministic search budget. Not a guaranteed global optimum and not a substitute for structural code verification or laboratory testing.",
      }
    : {
        badge: "No feasible candidate found",
        tone: "bg-[#FCE9E7] text-[#B42318] border-[#B42318]/35",
        note: "No candidate within the search budget satisfied every constraint simultaneously. The closest evaluated candidate is shown for diagnostic inspection only.",
      };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Workspace Header & Sub-Navigation */}
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 border-b border-[#D8DFDF] pb-5">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs text-[#536574]">
            <Link href="/mix-lab" className="hover:text-[#176B65] font-medium">
              Mix Lab
            </Link>
            <span aria-hidden="true">/</span>
            <span className="font-mono text-[#176B65]">
              {isOptimizePage ? "Optimization" : "Prediction"}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#172D44]">
            {isOptimizePage
              ? "Constrained Mix Optimization"
              : "Concrete Strength Prediction"}
          </h1>
          <p className="text-sm text-[#536574] max-w-2xl">
            {isOptimizePage
              ? "Set target compressive strength, curing age, water-ratio limits, and carbon/cost weights to search for feasible constituent proportions."
              : "Enter a 1 m³ concrete recipe and curing age to estimate compressive strength, ingredient cost, and cradle-to-gate embodied carbon."}
          </p>
        </div>

        {/* Mode Switcher */}
        <div
          role="tablist"
          aria-label="Mix Lab workflow"
          className="inline-flex rounded-md border border-[#D8DFDF] bg-[#EFECE4] p-1 self-start"
        >
          <Link
            href="/mix-lab/predict"
            role="tab"
            aria-selected={!isOptimizePage}
            className={`rounded px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              !isOptimizePage
                ? "bg-[#FFFFFF] text-[#176B65] shadow-xs"
                : "text-[#536574] hover:text-[#172D44]"
            }`}
          >
            Strength Prediction
          </Link>
          <Link
            href="/mix-lab/optimize"
            role="tab"
            aria-selected={isOptimizePage}
            className={`rounded px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              isOptimizePage
                ? "bg-[#FFFFFF] text-[#A65429] shadow-xs"
                : "text-[#536574] hover:text-[#172D44]"
            }`}
          >
            Mix Optimization
          </Link>
        </div>
      </div>

      {transferredBanner && (
        <div className="flex items-center justify-between gap-3 rounded-md border border-[#146C43]/30 bg-[#E6F4EC] px-4 py-2.5 text-xs font-medium text-[#146C43]">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{transferredBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setTransferredBanner(null)}
            className="text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {bannerError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-md border border-[#B42318]/40 bg-[#FCE9E7] px-4 py-3 text-xs font-medium text-[#B42318]"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{bannerError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Inputs */}
        <div className="lg:col-span-6 space-y-5">
          {!isOptimizePage ? (
            <>
              {/* Mix Proportions Form (4 logical engineering groups) */}
              <div className="rounded-lg border border-[#D8DFDF] bg-[#EFECE4]/60 p-5">
                <MixInputForm
                  value={mix}
                  onChange={setMix}
                  onSubmit={handleRunEvaluation}
                  errors={fieldErrors}
                  onClearFieldError={clearFieldError}
                  submitLabel="Predict Strength & Evaluate Mix"
                  loading={loading}
                />
              </div>

              {/* Expandable Comparison & Target Settings */}
              <div className="rounded-lg border border-[#D8DFDF] bg-[#FFFFFF]">
                <button
                  type="button"
                  onClick={() => setShowAdvancedComparison((prev) => !prev)}
                  aria-expanded={showAdvancedComparison}
                  className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-[#172D44] hover:bg-[#F7F5EF] transition-colors rounded-lg"
                >
                  <span className="flex items-center gap-2">
                    <span>Comparison &amp; target settings</span>
                    {hasCustomComparison && (
                      <span className="rounded bg-[#E8F3F1] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#176B65]">
                        Active
                      </span>
                    )}
                  </span>
                  {showAdvancedComparison ? (
                    <ChevronUp className="h-4 w-4 text-[#536574]" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-[#536574]" aria-hidden="true" />
                  )}
                </button>

                {showAdvancedComparison && (
                  <div className="border-t border-[#D8DFDF] p-4 space-y-3.5">
                    <p className="text-xs text-[#536574]">
                      Optional comparison context for evaluating predicted strength against a target
                      grade, and cost/carbon against either the baseline OPC 380 mix or a market
                      cohort.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="target-strength-input"
                          className="block text-xs font-semibold text-[#172D44] mb-1"
                        >
                          Target strength (MPa, optional)
                        </label>
                        <input
                          id="target-strength-input"
                          type="text"
                          inputMode="decimal"
                          placeholder="Leave blank for distribution context"
                          value={targetStrengthText}
                          onChange={(e) => setTargetStrengthText(e.target.value)}
                          className="h-9 w-full rounded border border-[#D8DFDF] bg-[#FFFFFF] px-2.5 font-mono text-xs text-[#172D44]"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="target-class-select"
                          className="block text-xs font-semibold text-[#172D44] mb-1"
                        >
                          Reference strength class
                        </label>
                        <select
                          id="target-class-select"
                          value={targetClass}
                          onChange={(e) => {
                            const code = e.target.value;
                            setTargetClass(code);
                            const found = schemaInfo?.strength_classes?.find(
                              (sc: any) => sc.code === code
                            );
                            if (found) {
                              setTargetStrengthText(String(found.cylinder_mpa));
                            }
                          }}
                          className="h-9 w-full rounded border border-[#D8DFDF] bg-[#FFFFFF] px-2 text-xs text-[#172D44]"
                        >
                          <option value="">No preset class</option>
                          <option value="C20/25">EN 206 C20/25 (20 MPa cyl / 25 MPa cube @ 28d)</option>
                          <option value="C25/30">EN 206 C25/30 (25 MPa cyl / 30 MPa cube @ 28d)</option>
                          <option value="C30/37">EN 206 C30/37 (30 MPa cyl / 37 MPa cube @ 28d)</option>
                          <option value="C35/45">EN 206 C35/45 (35 MPa cyl / 45 MPa cube @ 28d)</option>
                          <option value="C40/50">EN 206 C40/50 (40 MPa cyl / 50 MPa cube @ 28d)</option>
                          <option value="ACI-3000psi">ACI 3000 psi (20.7 MPa cyl @ 28d)</option>
                          <option value="ACI-4000psi">ACI 4000 psi (27.6 MPa cyl @ 28d)</option>
                          <option value="ACI-5000psi">ACI 5000 psi (34.5 MPa cyl @ 28d)</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="comparison-mode-select"
                          className="block text-xs font-semibold text-[#172D44] mb-1"
                        >
                          Cost &amp; carbon comparison basis
                        </label>
                        <select
                          id="comparison-mode-select"
                          value={comparisonMode}
                          onChange={(e) =>
                            setComparisonMode(
                              e.target.value as "selected_reference" | "market_cohort"
                            )
                          }
                          className="h-9 w-full rounded border border-[#D8DFDF] bg-[#FFFFFF] px-2 text-xs text-[#172D44]"
                        >
                          <option value="selected_reference">
                            OPC 380 kg/m³ reference mix
                          </option>
                          <option value="market_cohort">
                            Market cohort percentiles (requires ≥ 10 obs)
                          </option>
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor="tolerance-pct-input"
                          className="block text-xs font-semibold text-[#172D44] mb-1"
                        >
                          Reference tolerance band (±%)
                        </label>
                        <input
                          id="tolerance-pct-input"
                          type="number"
                          min={0}
                          max={50}
                          step={0.5}
                          value={tolerancePct}
                          onChange={(e) => setTolerancePct(Number(e.target.value) || 5.0)}
                          className="h-9 w-full rounded border border-[#D8DFDF] bg-[#FFFFFF] px-2.5 font-mono text-xs text-[#172D44]"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              {/* Optimization Constraints Form */}
              <form
                onSubmit={handleRunOptimization}
                noValidate
                className="rounded-lg border border-[#D8DFDF] bg-[#FFFFFF] p-5 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D8DFDF] pb-3">
                  <h2 className="text-sm font-semibold text-[#172D44]">
                    Design Constraints &amp; Objective Preferences
                  </h2>
                  <span className="font-mono text-[11px] text-[#536574]">
                    UCI bounds enforced
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="opt-target_strength_mpa"
                      className="block text-xs font-semibold text-[#172D44] mb-1"
                    >
                      Target strength (MPa){" "}
                      <span className="font-mono font-normal text-[11px] text-[#536574]">
                        2.33–82.60
                      </span>
                    </label>
                    <input
                      id="opt-target_strength_mpa"
                      type="text"
                      inputMode="decimal"
                      value={optTargetMpa}
                      onChange={(e) => setOptTargetMpa(e.target.value)}
                      className="h-9 w-full rounded border border-[#D8DFDF] bg-[#F7F5EF] px-2.5 font-mono text-sm text-[#172D44]"
                    />
                    {optErrors.target_strength_mpa && (
                      <p role="alert" className="mt-1 text-xs font-medium text-[#B42318]">
                        {optErrors.target_strength_mpa}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="opt-age"
                      className="block text-xs font-semibold text-[#172D44] mb-1"
                    >
                      Curing age (days){" "}
                      <span className="font-mono font-normal text-[11px] text-[#536574]">
                        1–365 integer
                      </span>
                    </label>
                    <input
                      id="opt-age"
                      type="text"
                      inputMode="numeric"
                      value={optAgeDays}
                      onChange={(e) => setOptAgeDays(e.target.value)}
                      className="h-9 w-full rounded border border-[#D8DFDF] bg-[#F7F5EF] px-2.5 font-mono text-sm text-[#172D44]"
                    />
                    {optErrors.age && (
                      <p role="alert" className="mt-1 text-xs font-medium text-[#B42318]">
                        {optErrors.age}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="opt-max_w_c_ratio"
                      className="block text-xs font-semibold text-[#172D44] mb-1"
                    >
                      Max water/cement ratio (w/c)
                    </label>
                    <input
                      id="opt-max_w_c_ratio"
                      type="text"
                      inputMode="decimal"
                      value={optMaxWc}
                      onChange={(e) => setOptMaxWc(e.target.value)}
                      className="h-9 w-full rounded border border-[#D8DFDF] bg-[#F7F5EF] px-2.5 font-mono text-sm text-[#172D44]"
                    />
                    <span className="text-[11px] text-[#536574]">
                      water / Portland cement
                    </span>
                    {optErrors.max_w_c_ratio && (
                      <p role="alert" className="mt-1 text-xs font-medium text-[#B42318]">
                        {optErrors.max_w_c_ratio}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="opt-max_w_b_ratio"
                      className="block text-xs font-semibold text-[#172D44] mb-1"
                    >
                      Max water/binder ratio (w/b)
                    </label>
                    <input
                      id="opt-max_w_b_ratio"
                      type="text"
                      inputMode="decimal"
                      value={optMaxWb}
                      onChange={(e) => setOptMaxWb(e.target.value)}
                      className="h-9 w-full rounded border border-[#D8DFDF] bg-[#F7F5EF] px-2.5 font-mono text-sm text-[#172D44]"
                    />
                    <span className="text-[11px] text-[#536574]">
                      water / (cement + slag + fly ash), 0.20–1.00
                    </span>
                    {optErrors.max_w_b_ratio && (
                      <p role="alert" className="mt-1 text-xs font-medium text-[#B42318]">
                        {optErrors.max_w_b_ratio}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="opt-alpha"
                      className="block text-xs font-semibold text-[#172D44] mb-1"
                    >
                      Carbon preference weight (α ≥ 0)
                    </label>
                    <input
                      id="opt-alpha"
                      type="text"
                      inputMode="decimal"
                      value={optAlpha}
                      onChange={(e) => setOptAlpha(e.target.value)}
                      className="h-9 w-full rounded border border-[#D8DFDF] bg-[#F7F5EF] px-2.5 font-mono text-sm text-[#172D44]"
                    />
                    {optErrors.alpha && (
                      <p role="alert" className="mt-1 text-xs font-medium text-[#B42318]">
                        {optErrors.alpha}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="opt-beta"
                      className="block text-xs font-semibold text-[#172D44] mb-1"
                    >
                      Cost preference weight (β ≥ 0)
                    </label>
                    <input
                      id="opt-beta"
                      type="text"
                      inputMode="decimal"
                      value={optBeta}
                      onChange={(e) => setOptBeta(e.target.value)}
                      className="h-9 w-full rounded border border-[#D8DFDF] bg-[#F7F5EF] px-2.5 font-mono text-sm text-[#172D44]"
                    />
                    {optErrors.beta && (
                      <p role="alert" className="mt-1 text-xs font-medium text-[#B42318]">
                        {optErrors.beta}
                      </p>
                    )}
                  </div>
                </div>

                {/* Clear Mathematical Interpretation of Normalized Objective */}
                <div className="rounded-md border border-[#D8DFDF] bg-[#F7F5EF] p-3 text-xs text-[#536574] space-y-1">
                  <p className="font-semibold text-[#172D44]">
                    Normalized weighted-sum objective
                  </p>
                  <p className="font-mono text-[11px] text-[#172D44]">
                    J = α · (CO₂ / 352.80 kg/m³) + β · (Cost / 83.00 USD/m³)
                  </p>
                  <p className="leading-relaxed">
                    Both objectives are normalized against the baseline OPC 380 kg/m³ mix so α and β
                    act as dimensionless weights. The solver executes a deterministic seeded bounded
                    search (120 evaluations) — it returns the best feasible candidate found rather
                    than a guaranteed global optimum or Pareto frontier.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-md bg-[#176B65] hover:bg-[#10564F] disabled:opacity-50 text-white py-2.5 px-4 text-sm font-semibold transition-colors"
                >
                  {loading ? "Running bounded search..." : "Run Constrained Mix Optimization"}
                </button>
              </form>

              {/* Recipe Readout (explicitly distinguishing starting recipe vs returned candidate) */}
              <div className="rounded-lg border border-[#D8DFDF] bg-[#FFFFFF] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D8DFDF] pb-3">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-[#172D44]">
                      Mix Proportions (1 m³)
                    </h3>
                    <span
                      className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${optimizationStateLabel.tone}`}
                    >
                      {optimizationStateLabel.badge}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleUseCandidateInPrediction}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#A65429] bg-[#FFFFFF] hover:bg-[#F5E7DB] text-[#A65429] px-3 py-1.5 text-xs font-semibold transition-colors"
                  >
                    <span>Evaluate in Strength Prediction</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                <p className="text-xs text-[#536574] leading-relaxed">
                  {optimizationStateLabel.note}
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="rounded border border-[#D8DFDF] bg-[#F7F5EF] p-2.5">
                    <div className="text-[#536574]">Cement</div>
                    <div className="font-mono font-semibold text-[#172D44] mt-0.5">
                      {mix.cement} kg/m³
                    </div>
                  </div>
                  <div className="rounded border border-[#D8DFDF] bg-[#F7F5EF] p-2.5">
                    <div className="text-[#536574]">Slag</div>
                    <div className="font-mono font-semibold text-[#172D44] mt-0.5">
                      {mix.blastFurnaceSlag} kg/m³
                    </div>
                  </div>
                  <div className="rounded border border-[#D8DFDF] bg-[#F7F5EF] p-2.5">
                    <div className="text-[#536574]">Fly Ash</div>
                    <div className="font-mono font-semibold text-[#172D44] mt-0.5">
                      {mix.flyAsh} kg/m³
                    </div>
                  </div>
                  <div className="rounded border border-[#D8DFDF] bg-[#F7F5EF] p-2.5">
                    <div className="text-[#536574]">Water</div>
                    <div className="font-mono font-semibold text-[#172D44] mt-0.5">
                      {mix.water} kg/m³
                    </div>
                  </div>
                  <div className="rounded border border-[#D8DFDF] bg-[#F7F5EF] p-2.5">
                    <div className="text-[#536574]">Superplasticizer</div>
                    <div className="font-mono font-semibold text-[#172D44] mt-0.5">
                      {mix.superplasticizer} kg/m³
                    </div>
                  </div>
                  <div className="rounded border border-[#D8DFDF] bg-[#F7F5EF] p-2.5">
                    <div className="text-[#536574]">Coarse Agg.</div>
                    <div className="font-mono font-semibold text-[#172D44] mt-0.5">
                      {mix.coarseAggregate} kg/m³
                    </div>
                  </div>
                  <div className="rounded border border-[#D8DFDF] bg-[#F7F5EF] p-2.5">
                    <div className="text-[#536574]">Fine Agg.</div>
                    <div className="font-mono font-semibold text-[#172D44] mt-0.5">
                      {mix.fineAggregate} kg/m³
                    </div>
                  </div>
                  <div className="rounded border border-[#D8DFDF] bg-[#F7F5EF] p-2.5">
                    <div className="text-[#536574]">Curing Age</div>
                    <div className="font-mono font-semibold text-[#172D44] mt-0.5">
                      {mix.ageDays} days
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-[#536574] pt-1 border-t border-[#EFECE4]">
                  <span>w/c = {activeWc.toFixed(3)}</span>
                  <span>w/b = {activeWb.toFixed(3)}</span>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Right Column: Three Primary Metrics + Provenance + Workflow Transfers */}
        <div className="lg:col-span-6 space-y-5">
          {/* Optimizer Solver Status Banner */}
          {isOptimizePage && optStatusInfo && (
            <div
              className={`rounded-lg border p-4 text-xs space-y-1.5 ${
                optStatusInfo.success
                  ? "border-[#146C43]/35 bg-[#E6F4EC] text-[#146C43]"
                  : "border-[#B42318]/35 bg-[#FCE9E7] text-[#B42318]"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold text-sm">
                  {optStatusInfo.success ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{optStatusInfo.statusLabel}</span>
                </div>
                <span className="font-mono text-[11px] bg-[#FFFFFF]/80 px-2 py-0.5 rounded border border-current/20">
                  {optStatusInfo.solverStatus}
                </span>
              </div>

              {optStatusInfo.failureReason && (
                <p className="font-medium">Diagnostic: {optStatusInfo.failureReason}</p>
              )}

              <p className="text-[#172D44]/80 font-mono text-[11px]">
                Normalized J = {optStatusInfo.objectiveValue} · Method:{" "}
                {optStatusInfo.searchMethod ?? "seeded_stratified_bounded_search_v1"} (seed{" "}
                {optStatusInfo.seed ?? 42}, {optStatusInfo.evaluationsUsed ?? 0}/
                {optStatusInfo.evaluationBudget ?? 120} evaluations)
              </p>
            </div>
          )}

          {!cards ? (
            <div className="rounded-lg border border-dashed border-[#B8C4C4] bg-[#FFFFFF] p-8 text-center space-y-2">
              <h3 className="text-sm font-semibold text-[#172D44]">
                {loading
                  ? "Evaluating concrete mix..."
                  : isOptimizePage
                  ? "Ready to run constrained optimization"
                  : "Ready to evaluate your mix"}
              </h3>
              <p className="text-xs text-[#536574] max-w-md mx-auto">
                {isOptimizePage
                  ? "Set target strength, curing age, and water-ratio limits on the left, then run constrained optimization."
                  : "Submit your 1 m³ proportions on the left to compute strength, ingredient cost, and embodied carbon."}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* 1. Compressive Strength */}
              {(() => {
                const c = cards.predicted_strength ?? cards.strength;
                if (!c) return null;
                const st = COLOR_STYLES[c.color] ?? COLOR_STYLES.neutral;
                return (
                  <div
                    className={`rounded-lg border ${st.border} bg-[#FFFFFF] p-5 space-y-3`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-mono text-[11px] uppercase tracking-wider text-[#536574]">
                          1 · Compressive Strength
                        </p>
                        <h3 className="text-xs text-[#536574] mt-0.5">{c.age_label}</h3>
                      </div>
                      <span
                        className={`rounded px-2.5 py-0.5 text-xs font-semibold ${st.badgeBg} ${st.badgeText}`}
                      >
                        {c.badge}
                      </span>
                    </div>

                    <div className="flex items-baseline gap-2">
                      <span className={`font-mono text-3xl font-bold ${st.valueText}`}>
                        {Number(c.headline_value ?? 0).toFixed(2)}
                      </span>
                      <span className="font-mono text-sm font-medium text-[#536574]">
                        {c.unit} at {c.curing_age_days} days
                      </span>
                    </div>

                    <p className="text-xs text-[#172D44] leading-relaxed">{c.summary}</p>

                    <div className="rounded border border-[#D8DFDF] bg-[#F7F5EF] px-3 py-2 text-[11px] text-[#536574] space-y-1">
                      <p>
                        <strong className="text-[#172D44]">Specimen basis:</strong>{" "}
                        {c.specimen_convention_note}
                      </p>
                      <p>
                        <strong className="text-[#172D44]">Error context:</strong> Held-out grouped
                        test RMSE is {c.details.estimated_error_rmse_mpa} MPa (MAE{" "}
                        {c.details.estimated_error_mae_mpa} MPa). This is an aggregate validation
                        metric, not a calibrated prediction interval for an individual mix.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedCard((p) => ({ ...p, strength: !p.strength }))
                      }
                      aria-expanded={expandedCard.strength}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#176B65] hover:underline"
                    >
                      <span>
                        {expandedCard.strength
                          ? "Hide ratios and model notes"
                          : "Show w/c, w/b ratios and model notes"}
                      </span>
                      {expandedCard.strength ? (
                        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>

                    {expandedCard.strength && (
                      <div className="rounded border border-[#D8DFDF] bg-[#F7F5EF] p-3 text-xs space-y-1.5 font-mono text-[#172D44]">
                        <div>w/c (water / cement): {c.details.water_cement_ratio}</div>
                        <div>w/b (water / total binder): {c.details.water_binder_ratio}</div>
                        <div>Model version: {c.details.model_version ?? "v0.2-grouped"}</div>
                        {c.details.warnings && c.details.warnings.length > 0 && (
                          <ul className="font-sans text-[11px] text-[#805700] list-disc pl-4 pt-1 space-y-0.5">
                            {c.details.warnings.map((w: string, i: number) => (
                              <li key={i}>{w}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* 2. Estimated Ingredient Cost */}
              {(() => {
                const c = cards.estimated_ingredient_cost ?? cards.cost;
                if (!c) return null;
                const st = COLOR_STYLES[c.color] ?? COLOR_STYLES.neutral;
                return (
                  <div
                    className={`rounded-lg border ${st.border} bg-[#FFFFFF] p-5 space-y-3`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-mono text-[11px] uppercase tracking-wider text-[#536574]">
                          2 · Estimated Ingredient Cost
                        </p>
                        <h3 className="text-xs text-[#536574] mt-0.5">{c.scope_label}</h3>
                      </div>
                      <span
                        className={`rounded px-2.5 py-0.5 text-xs font-semibold ${st.badgeBg} ${st.badgeText}`}
                      >
                        {c.badge}
                      </span>
                    </div>

                    <div className="flex items-baseline gap-2">
                      {c.is_complete ? (
                        <>
                          <span className={`font-mono text-3xl font-bold ${st.valueText}`}>
                            {Number(c.headline_value ?? 0).toFixed(2)}
                          </span>
                          <span className="font-mono text-sm font-medium text-[#536574]">
                            {c.unit}
                          </span>
                        </>
                      ) : (
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="font-mono text-xl font-bold text-[#172D44]">
                            Known subtotal: {Number(c.known_subtotal_per_m3 ?? 0).toFixed(2)}{" "}
                            {c.unit}
                          </span>
                          <span className="rounded bg-[#FFF3CD] px-2 py-0.5 font-mono text-xs text-[#805700]">
                            {Number((c.coverage?.priced_mass_coverage_ratio ?? 1) * 100).toFixed(1)}%
                            mass priced
                          </span>
                        </div>
                      )}
                    </div>

                    <p className="text-xs text-[#172D44] leading-relaxed">{c.summary}</p>

                    <button
                      type="button"
                      onClick={() => setExpandedCard((p) => ({ ...p, cost: !p.cost }))}
                      aria-expanded={expandedCard.cost}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#176B65] hover:underline"
                    >
                      <span>
                        {expandedCard.cost
                          ? "Hide cost factor breakdown"
                          : "Show per-ingredient cost breakdown"}
                      </span>
                      {expandedCard.cost ? (
                        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>

                    {expandedCard.cost && c.details?.line_items && (
                      <div className="rounded border border-[#D8DFDF] bg-[#F7F5EF] p-3 text-xs space-y-1">
                        {c.details.line_items.map((li: any) => (
                          <div
                            key={li.material}
                            className="flex items-center justify-between gap-2 py-1 border-b last:border-b-0 border-[#D8DFDF]"
                          >
                            <span className="text-[#172D44]">
                              {li.label}{" "}
                              <span className="font-mono text-[11px] text-[#536574]">
                                ({li.quantity_kg_per_m3} kg/m³
                                {li.unit_price_per_kg != null
                                  ? ` × ${li.unit_price_per_kg} ${c.currency}/kg`
                                  : ""}
                                )
                              </span>
                            </span>
                            <span className="font-mono font-semibold text-[#172D44] shrink-0">
                              {li.status === "missing_price" ? (
                                <span className="text-[#805700]">Missing unit price</span>
                              ) : (
                                `${Number(li.cost_per_m3 ?? 0).toFixed(2)} ${c.currency}`
                              )}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* 3. Estimated Embodied Carbon */}
              {(() => {
                const c = cards.estimated_embodied_emissions ?? cards.emissions;
                if (!c) return null;
                const st = COLOR_STYLES[c.color] ?? COLOR_STYLES.neutral;
                return (
                  <div
                    className={`rounded-lg border ${st.border} bg-[#FFFFFF] p-5 space-y-3`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-mono text-[11px] uppercase tracking-wider text-[#536574]">
                          3 · Estimated Embodied Carbon
                        </p>
                        <h3 className="text-xs text-[#536574] mt-0.5">{c.scope_label}</h3>
                      </div>
                      <span
                        className={`rounded px-2.5 py-0.5 text-xs font-semibold ${st.badgeBg} ${st.badgeText}`}
                      >
                        {c.badge}
                      </span>
                    </div>

                    <div className="flex items-baseline gap-2">
                      {c.is_complete ? (
                        <>
                          <span className={`font-mono text-3xl font-bold ${st.valueText}`}>
                            {Number(c.headline_value ?? 0).toFixed(2)}
                          </span>
                          <span className="font-mono text-sm font-medium text-[#536574]">
                            {c.unit}
                          </span>
                        </>
                      ) : (
                        <span className="font-mono text-xl font-bold text-[#172D44]">
                          Known subtotal: {Number(c.known_subtotal_co2_kg_per_m3 ?? 0).toFixed(2)}{" "}
                          {c.unit}
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-[#172D44] leading-relaxed">{c.summary}</p>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedCard((p) => ({ ...p, emissions: !p.emissions }))
                      }
                      aria-expanded={expandedCard.emissions}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#176B65] hover:underline"
                    >
                      <span>
                        {expandedCard.emissions
                          ? "Hide carbon factor breakdown"
                          : "Show per-ingredient CO₂e breakdown"}
                      </span>
                      {expandedCard.emissions ? (
                        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>

                    {expandedCard.emissions && c.details?.line_items && (
                      <div className="rounded border border-[#D8DFDF] bg-[#F7F5EF] p-3 text-xs space-y-1">
                        {c.details.line_items.map((li: any) => (
                          <div
                            key={li.material}
                            className="flex items-center justify-between gap-2 py-1 border-b last:border-b-0 border-[#D8DFDF]"
                          >
                            <span className="text-[#172D44]">
                              {li.label}{" "}
                              <span className="font-mono text-[11px] text-[#536574]">
                                ({li.quantity_kg_per_m3} kg/m³
                                {li.factor_kg_co2e_per_kg != null
                                  ? ` × ${li.factor_kg_co2e_per_kg} kg/kg`
                                  : ""}
                                )
                              </span>
                            </span>
                            <span className="font-mono font-semibold text-[#172D44] shrink-0">
                              {li.status === "missing_factor" ? (
                                <span className="text-[#805700]">Missing factor</span>
                              ) : (
                                `${Number(li.co2_kg_per_m3 ?? 0).toFixed(2)} kg CO₂e`
                              )}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Provenance Drawer */}
              {provenance && (
                <div className="rounded-lg border border-[#D8DFDF] bg-[#FFFFFF] p-4 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedCard((p) => ({ ...p, provenance: !p.provenance }))
                    }
                    aria-expanded={expandedCard.provenance}
                    className="flex w-full items-center justify-between font-semibold text-[#172D44]"
                  >
                    <span className="flex items-center gap-1.5">
                      <Info className="h-4 w-4 text-[#176B65]" aria-hidden="true" />
                      <span>Calculation provenance &amp; factor sets</span>
                    </span>
                    {expandedCard.provenance ? (
                      <ChevronUp className="h-4 w-4 text-[#536574]" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-[#536574]" aria-hidden="true" />
                    )}
                  </button>
                  {expandedCard.provenance && (
                    <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 border-t border-[#D8DFDF] pt-3 font-mono text-[11px] text-[#536574]">
                      <div>Schema: {provenance.schema_version}</div>
                      <div>
                        Model: {provenance.model_id} ({provenance.model_version})
                      </div>
                      <div>Curing age: {provenance.curing_age_days} days</div>
                      <div>w/c ratio: {provenance.water_cement_ratio}</div>
                      <div>w/b ratio: {provenance.water_binder_ratio}</div>
                      <div>Price factor set: {provenance.price_source_id}</div>
                      <div>Emission factors: {provenance.emission_factor_set_id}</div>
                      <div>Boundary: {provenance.system_boundary}</div>
                      <div>Comparison basis: {provenance.reference_label}</div>
                      <div>Tolerance band: ±{provenance.tolerance_pct}%</div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Transfer Recipe to Materials Market & Report */}
          <div className="rounded-lg border border-[#D8DFDF] bg-[#FFFFFF] p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[#172D44]">
              Procurement &amp; Report Transfer
            </h3>
            <p className="text-xs text-[#536574] leading-relaxed">
              Scale this 1 m³ recipe by your batch volume to calculate whole-bag ingredient orders
              in Materials Market, or open the printable engineering Report for this session.
            </p>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
              <div className="sm:w-36">
                <label
                  htmlFor="project-volume-m3-input"
                  className="block text-xs font-semibold text-[#172D44] mb-1"
                >
                  Batch volume (m³)
                </label>
                <input
                  id="project-volume-m3-input"
                  type="text"
                  inputMode="decimal"
                  value={projectVolumeM3}
                  onChange={(e) => setProjectVolumeM3(e.target.value)}
                  className="h-9 w-full rounded border border-[#D8DFDF] bg-[#F7F5EF] px-2.5 font-mono text-sm font-semibold text-[#172D44]"
                />
              </div>
              <button
                type="button"
                onClick={handleUseMixInMarket}
                className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#176B65] hover:bg-[#10564F] text-white px-4 h-9 text-xs font-semibold transition-colors"
              >
                <span>Open in Materials Market</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => router.push("/report")}
                className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#D8DFDF] bg-[#F7F5EF] hover:bg-[#EFECE4] px-3.5 h-9 text-xs font-semibold text-[#172D44] transition-colors"
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                <span>View Report</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
