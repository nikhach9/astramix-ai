import { ConcreteMixInput } from "@/types/mix";
import { OptimizedMixResult } from "@/types/predictions";

export const REPORT_STORAGE_KEY = "astramix:report";
export const REPORT_UPDATED_EVENT = "astramix:report-updated";

export interface ReportLineItem {
  material: string;
  label: string;
  quantity_kg_per_m3: number;
  unit_price_per_kg?: number | null;
  cost_per_m3?: number | null;
  factor_kg_co2e_per_kg?: number | null;
  co2_kg_per_m3?: number | null;
  status: string;
}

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
    comparisonSummary?: string;
  };
  co2?: {
    totalCo2KgPerM3: number;
    breakdownKgPerM3?: Record<string, number>;
    lineItems?: ReportLineItem[];
    isComplete?: boolean;
    comparisonSummary?: string;
  };
  cost?: {
    currency: string;
    totalCostPerM3: number;
    breakdownPerM3?: Record<string, number>;
    lineItems?: ReportLineItem[];
    isComplete?: boolean;
    comparisonSummary?: string;
  };
  optimized?: OptimizedMixResult;
}

export function readStoredReport(): Record<string, any> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.sessionStorage.getItem(REPORT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    try {
      window.sessionStorage.removeItem(REPORT_STORAGE_KEY);
    } catch {
      // ignore
    }
    return {};
  }
}

export function saveLastReport(payload: SavedReportPayload): void {
  if (typeof window === "undefined") return;
  try {
    const existing = readStoredReport();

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
            comparisonSummary: payload.strength.comparisonSummary,
          }
        : existing.strength,
      co2: payload.co2
        ? {
            mix: payload.mix,
            totalCO2KgPerM3: payload.co2.totalCo2KgPerM3,
            breakdown: payload.co2.breakdownKgPerM3 ?? {},
            lineItems: payload.co2.lineItems ?? [],
            isComplete: payload.co2.isComplete ?? true,
            comparisonSummary: payload.co2.comparisonSummary,
          }
        : existing.co2,
      cost: payload.cost
        ? {
            mix: payload.mix,
            totalCostPerM3: payload.cost.totalCostPerM3,
            currency: payload.cost.currency,
            breakdown: payload.cost.breakdownPerM3 ?? {},
            lineItems: payload.cost.lineItems ?? [],
            isComplete: payload.cost.isComplete ?? true,
            comparisonSummary: payload.cost.comparisonSummary,
          }
        : existing.cost,
      optimized: payload.optimized ?? existing.optimized,
    };

    window.sessionStorage.setItem(REPORT_STORAGE_KEY, JSON.stringify(reportData));
    // Notify ReportProvider immediately so client-side navigation to /report never sees stale state.
    window.dispatchEvent(new CustomEvent(REPORT_UPDATED_EVENT, { detail: reportData }));
  } catch {
    // ignore storage errors
  }
}
