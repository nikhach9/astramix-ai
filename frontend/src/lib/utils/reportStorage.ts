import { ConcreteMixInput } from "@/types/mix";
import { OptimizedMixResult } from "@/types/predictions";

const STORAGE_KEY = "astramix:report";

export interface ReportProvenance {
  evaluated_at?: string;
  schema_version?: string;
  model_id?: string;
  model_version?: string;
  curing_age_days?: number;
  water_cement_ratio?: number;
  water_binder_ratio?: number;
  price_source_id?: string;
  currency?: string;
  emission_factor_set_id?: string;
  system_boundary?: string;
  comparison_mode?: string;
  tolerance_pct?: number;
  reference_label?: string;
  search_method?: string;
  seed?: number;
  evaluation_budget?: number;
  evaluations_used?: number;
  cache_hits?: number;
  search_completed?: boolean;
  optimality_scope?: string;
  co2_reference_kg_per_m3?: number;
  cost_reference_per_m3?: number;
  alpha_weight?: number;
  beta_weight?: number;
  target_strength_mpa?: number;
  max_w_c_ratio?: number;
  max_w_b_ratio?: number | null;
  missing_cost_fields?: string[];
  missing_emission_fields?: string[];
}

export interface SavedReportPayload {
  createdAt: string;
  mix: ConcreteMixInput;
  provenance?: ReportProvenance;
  strength?: {
    predictedStrengthMPa: number;
    ageDays?: number;
    waterCementRatio?: number;
    waterBinderRatio?: number;
    modelVersion?: string;
    warnings?: string[];
    estimatedErrorRMSEMPa?: number;
    estimatedErrorMAEMPa?: number;
  };
  co2?: {
    totalCo2KgPerM3: number;
    breakdownKgPerM3?: Record<string, number>;
    isComplete?: boolean;
  };
  cost?: {
    currency: string;
    totalCostPerM3: number;
    breakdownPerM3?: Record<string, number>;
    isComplete?: boolean;
  };
  optimized?: OptimizedMixResult;
}

export function saveLastReport(payload: SavedReportPayload): void {
  if (typeof window === "undefined") return;
  try {
    let existing: Record<string, any> = {};
    const rawExisting = window.sessionStorage.getItem(STORAGE_KEY);
    if (rawExisting) {
      try {
        const parsed = JSON.parse(rawExisting);
        if (parsed && typeof parsed === "object") {
          existing = parsed;
        }
      } catch {
        existing = {};
      }
    }

    const reportData: Record<string, any> = {
      ...existing,
      savedAt: payload.createdAt,
      provenance: payload.provenance ?? existing.provenance,
      strength: payload.strength
        ? {
            mix: payload.mix,
            predictedStrengthMPa: payload.strength.predictedStrengthMPa,
            modelUsed: payload.strength.modelVersion ?? "v0.2-grouped",
            warnings: payload.strength.warnings ?? [],
            estimatedErrorRMSEMPa: payload.strength.estimatedErrorRMSEMPa,
            estimatedErrorMAEMPa: payload.strength.estimatedErrorMAEMPa,
          }
        : existing.strength,
      co2: payload.co2
        ? {
            mix: payload.mix,
            totalCO2KgPerM3: payload.co2.totalCo2KgPerM3,
            breakdown: payload.co2.breakdownKgPerM3 ?? {},
            isComplete: payload.co2.isComplete ?? true,
          }
        : existing.co2,
      cost: payload.cost
        ? {
            mix: payload.mix,
            totalCostPerM3: payload.cost.totalCostPerM3,
            currency: payload.cost.currency,
            breakdown: payload.cost.breakdownPerM3 ?? {},
            isComplete: payload.cost.isComplete ?? true,
          }
        : existing.cost,
      optimized: payload.optimized ?? existing.optimized,
    };
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(reportData));
  } catch {
    // ignore storage errors
  }
}
