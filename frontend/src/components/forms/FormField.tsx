"use client";

import React, { useEffect, useState } from "react";

interface FormFieldProps {
  id?: string;
  label: string;
  unit?: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  isInteger?: boolean;
  presets?: number[];
  helpText?: string;
  error?: string;
}

function countDecimals(n: number): number {
  if (!Number.isFinite(n)) return 0;
  const s = String(n);
  const idx = s.indexOf(".");
  return idx === -1 ? 0 : s.length - idx - 1;
}

/**
 * Compute a slider step that cleanly hits both `min`, `max`, and regular `step`
 * values without snapping decimal boundaries (e.g., water 121.75–247.0 with step 0.5
 * uses slider step 0.25 so 121.75, 175.0, and 247.0 are all exact).
 */
function computeSliderStep(min: number, max: number, step: number, isInteger: boolean): number {
  if (isInteger) return Math.max(1, Math.round(step));
  const decimals = Math.max(countDecimals(min), countDecimals(max), countDecimals(step));
  if (decimals === 0) return step;
  if (decimals === 1) return Math.min(step, 0.1);
  // Check if min, max, and step are all multiples of 0.25 (e.g. water: 121.75, 247.0, 0.5)
  const isQuarterMultiple = (x: number) => Math.abs(Math.round(x * 4) - x * 4) < 1e-6;
  if (isQuarterMultiple(min) && isQuarterMultiple(max) && isQuarterMultiple(step)) {
    return Math.min(step, 0.25);
  }
  return Number(Math.pow(10, -Math.min(decimals, 2)).toFixed(2));
}

export function FormField({
  id,
  label,
  unit,
  value,
  onChange,
  min = 0,
  max = 1000,
  step = 1,
  isInteger = false,
  presets,
  helpText,
  error,
}: FormFieldProps) {
  const [rawText, setRawText] = useState<string>(
    Number.isFinite(value) ? String(value) : ""
  );

  const precision = isInteger
    ? 0
    : Math.max(countDecimals(min), countDecimals(max), countDecimals(step));
  const sliderStep = computeSliderStep(min, max, step, isInteger);

  useEffect(() => {
    if (Number.isFinite(value)) {
      setRawText((prev) => {
        const parsedCurrent = prev.trim() === "" ? NaN : Number(prev);
        return parsedCurrent !== value ? String(value) : prev;
      });
    }
  }, [value]);

  const handleTextChange = (text: string) => {
    setRawText(text);
    const trimmed = text.trim();
    if (trimmed === "") {
      onChange(NaN);
      return;
    }
    const num = Number(trimmed);
    onChange(num);
  };

  const handleStep = (delta: number) => {
    const base = Number.isFinite(value) ? value : min;
    const nextRaw = base + delta;
    const clamped = Math.min(max, Math.max(min, nextRaw));
    const next = isInteger ? Math.round(clamped) : Number(clamped.toFixed(precision));
    setRawText(String(next));
    onChange(next);
  };

  const sliderVal = Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : min;

  const atMin = Number.isFinite(value) && value <= min + 1e-9;
  const atMax = Number.isFinite(value) && value >= max - 1e-9;

  return (
    <div className="flex flex-col gap-1.5 rounded-md border border-[#D8DFDF] bg-[#FFFFFF] p-3">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs font-semibold text-[#172D44]">
          {label}
          {unit && (
            <span className="ml-1 font-mono text-[11px] font-normal text-[#536574]">
              ({unit})
            </span>
          )}
        </label>
        <span className="font-mono text-[11px] tabular-nums text-[#536574]">
          {min}–{max} {unit}
        </span>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => handleStep(-step)}
          disabled={atMin}
          className="h-8 w-8 shrink-0 rounded border border-[#D8DFDF] bg-[#F7F5EF] font-mono text-sm font-semibold text-[#172D44] hover:bg-[#EFECE4] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          aria-label={`Decrease ${label} by ${step}`}
        >
          −
        </button>
        <input
          id={id}
          name={id}
          type="text"
          inputMode={isInteger ? "numeric" : "decimal"}
          value={rawText}
          onChange={(e) => handleTextChange(e.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : helpText ? `${id}-help` : undefined}
          className={`h-8 w-full rounded border px-2.5 font-mono text-sm tabular-nums focus:outline-none focus:ring-2 ${
            error
              ? "border-[#B42318] bg-[#FCE9E7]/40 text-[#B42318] focus:border-[#B42318] focus:ring-[#B42318]/25"
              : "border-[#D8DFDF] bg-[#FFFFFF] text-[#172D44] focus:border-[#176B65] focus:ring-[#176B65]/20"
          }`}
        />
        <button
          type="button"
          onClick={() => handleStep(step)}
          disabled={atMax}
          className="h-8 w-8 shrink-0 rounded border border-[#D8DFDF] bg-[#F7F5EF] font-mono text-sm font-semibold text-[#172D44] hover:bg-[#EFECE4] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          aria-label={`Increase ${label} by ${step}`}
        >
          +
        </button>
      </div>

      <input
        type="range"
        min={min}
        max={max}
        step={sliderStep}
        value={sliderVal}
        onChange={(e) => {
          const raw = Number(e.target.value);
          const v = isInteger ? Math.round(raw) : Number(raw.toFixed(precision));
          setRawText(String(v));
          onChange(v);
        }}
        aria-label={`${label} slider`}
        className="h-1.5 w-full cursor-pointer accent-[#176B65]"
      />

      {presets && presets.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 pt-0.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#536574] mr-1">
            Age:
          </span>
          {presets.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => {
                setRawText(String(p));
                onChange(p);
              }}
              className={`rounded px-1.5 py-0.5 font-mono text-[11px] tabular-nums transition-colors ${
                value === p
                  ? "bg-[#176B65] text-white font-semibold"
                  : "bg-[#EFECE4] text-[#172D44] hover:bg-[#D8DFDF]"
              }`}
            >
              {p}d
            </button>
          ))}
        </div>
      )}

      {error ? (
        <span id={`${id}-error`} role="alert" className="text-xs font-semibold text-[#B42318]">
          {error}
        </span>
      ) : helpText ? (
        <span id={`${id}-help`} className="text-[11px] text-[#536574]">
          {helpText}
        </span>
      ) : null}
    </div>
  );
}
