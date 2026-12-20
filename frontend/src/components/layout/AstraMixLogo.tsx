"use client";

import React from "react";

interface AstraMixLogoProps {
  /** Icon width/height in pixels. Default: 32 */
  iconSize?: number;
  /** Whether to render the 'AstraMix AI' text alongside the icon. Default: true */
  showText?: boolean;
  /** Whether to show a compact subtitle below the wordmark. Default: false */
  showTagline?: boolean;
  /** Optional extra CSS classes for the outer wrapper */
  className?: string;
  /** Text color theme override: 'light' (dark ink), 'dark' (white), or 'auto' */
  theme?: "light" | "dark" | "auto";
}

/**
 * Official AstraMix AI geometric brand mark.
 */
export function AstraMixIcon({ size = 32, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <polygon points="4,96 50,4 50,38 26,96" fill="#2BC089" />
      <polygon points="50,4 67,38 50,38" fill="#14A08E" />
      <polygon points="50,38 67,38 96,96 74,96" fill="#102B46" />
      <polygon points="50,60 35,96 65,96" fill="#102B46" />
    </svg>
  );
}

export function AstraMixLogo({
  iconSize = 32,
  showText = true,
  showTagline = false,
  className = "",
  theme = "auto",
}: AstraMixLogoProps) {
  const textColorClass = theme === "dark" ? "text-white" : "text-[#102B46]";
  const aiColorClass = theme === "dark" ? "text-[#2BC089]" : "text-[#176B65]";

  return (
    <div className={`flex items-center gap-2.5 shrink-0 ${className}`}>
      <AstraMixIcon size={iconSize} />

      {showText && (
        <div className="flex flex-col leading-none">
          <div className="flex items-baseline gap-1 whitespace-nowrap">
            <span className={`text-lg font-bold tracking-tight ${textColorClass}`}>
              AstraMix
            </span>
            <span className={`text-lg font-semibold tracking-tight ${aiColorClass}`}>
              AI
            </span>
          </div>

          {showTagline && (
            <span className="text-[11px] font-medium text-[#536574] mt-0.5 whitespace-nowrap">
              Concrete Engineering &amp; Procurement
            </span>
          )}
        </div>
      )}
    </div>
  );
}
