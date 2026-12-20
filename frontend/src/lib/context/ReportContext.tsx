"use client";

import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from "react";
import { StrengthPrediction, CO2Estimate, CostEstimate, OptimizedMixResult } from "@/types/predictions";
import {
  REPORT_STORAGE_KEY,
  REPORT_UPDATED_EVENT,
  ReportLineItem,
  ReportProvenance,
  readStoredReport,
} from "@/lib/utils/reportStorage";

export interface ReportData {
  savedAt?: string;
  provenance?: ReportProvenance;
  strength?: StrengthPrediction & { comparisonSummary?: string };
  co2?: CO2Estimate & {
    isComplete?: boolean;
    lineItems?: ReportLineItem[];
    comparisonSummary?: string;
  };
  cost?: CostEstimate & {
    isComplete?: boolean;
    lineItems?: ReportLineItem[];
    comparisonSummary?: string;
  };
  optimized?: OptimizedMixResult;
}

interface ReportContextValue {
  report: ReportData;
  hydrated: boolean;
  setReportSection: <K extends keyof ReportData>(key: K, value: ReportData[K]) => void;
  refreshFromStorage: () => void;
  clearReport: () => void;
}

const ReportContext = createContext<ReportContextValue | null>(null);

export function ReportProvider({ children }: { children: ReactNode }) {
  const [report, setReport] = useState<ReportData>({});
  const [hydrated, setHydrated] = useState(false);

  const refreshFromStorage = useCallback(() => {
    setReport(readStoredReport() as ReportData);
    setHydrated(true);
  }, []);

  useEffect(() => {
    refreshFromStorage();

    const handleCustomUpdate = (e: Event) => {
      const custom = e as CustomEvent<ReportData>;
      if (custom.detail && typeof custom.detail === "object") {
        setReport(custom.detail);
        setHydrated(true);
      } else {
        refreshFromStorage();
      }
    };

    const handleStorageEvent = (e: StorageEvent) => {
      if (e.key === REPORT_STORAGE_KEY) {
        refreshFromStorage();
      }
    };

    window.addEventListener(REPORT_UPDATED_EVENT, handleCustomUpdate);
    window.addEventListener("storage", handleStorageEvent);
    return () => {
      window.removeEventListener(REPORT_UPDATED_EVENT, handleCustomUpdate);
      window.removeEventListener("storage", handleStorageEvent);
    };
  }, [refreshFromStorage]);

  const setReportSection: ReportContextValue["setReportSection"] = useCallback((key, value) => {
    setReport((prev) => {
      const next = { ...prev, [key]: value };
      try {
        window.sessionStorage.setItem(REPORT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Non-fatal: in-memory state still works for the current session.
      }
      return next;
    });
  }, []);

  const clearReport = useCallback(() => {
    setReport({});
    try {
      window.sessionStorage.removeItem(REPORT_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  return (
    <ReportContext.Provider
      value={{ report, hydrated, setReportSection, refreshFromStorage, clearReport }}
    >
      {children}
    </ReportContext.Provider>
  );
}

export function useReport(): ReportContextValue {
  const ctx = useContext(ReportContext);
  if (!ctx) {
    throw new Error("useReport must be used within a ReportProvider");
  }
  return ctx;
}
