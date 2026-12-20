import React from "react";
import Link from "next/link";
import { AstraMixLogo } from "@/components/layout/AstraMixLogo";

export function Footer() {
  return (
    <footer className="border-t border-[#D8DFDF] bg-[#FFFFFF] text-[#172D44] no-print">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-8 border-b border-[#D8DFDF]">
          <div className="md:col-span-5 space-y-3">
            <Link href="/" className="inline-flex">
              <AstraMixLogo iconSize={28} />
            </Link>
            <p className="text-xs text-[#536574] max-w-md leading-relaxed">
              Concrete mix design and materials procurement software. Predictions and optimization
              outputs are preliminary engineering tools and do not replace laboratory trial batches,
              cylinder break tests, or structural code review.
            </p>
            <p className="text-xs text-[#172D44]">
              <span className="font-semibold">Nikolay Khachatryan</span>{" "}
              <span className="text-[#536574]">— Founder &amp; Lead Developer</span>
            </p>
          </div>

          <div className="md:col-span-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#536574] mb-3">
              Platform
            </h2>
            <ul className="space-y-2 text-xs text-[#172D44]">
              <li>
                <Link href="/mix-lab" className="hover:text-[#176B65] transition-colors">
                  Mix Lab — Prediction &amp; Optimization
                </Link>
              </li>
              <li>
                <Link href="/materials-market" className="hover:text-[#176B65] transition-colors">
                  Materials Market — Supplier Directory
                </Link>
              </li>
              <li>
                <Link href="/report" className="hover:text-[#176B65] transition-colors">
                  Reports — Printable Mix Summary
                </Link>
              </li>
              <li>
                <Link href="/research" className="hover:text-[#176B65] transition-colors">
                  Research — Methodology &amp; Validation
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#536574] mb-3">
              Documentation
            </h2>
            <ul className="space-y-2 text-xs text-[#172D44]">
              <li>
                <Link href="/research#model-evaluation" className="hover:text-[#176B65] transition-colors">
                  Model Evaluation &amp; Bounds
                </Link>
              </li>
              <li>
                <Link href="/research#limitations" className="hover:text-[#176B65] transition-colors">
                  Engineering Limitations
                </Link>
              </li>
              <li>
                <Link href="/research#founder" className="hover:text-[#176B65] transition-colors">
                  Founder &amp; Development History
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-[#536574]">
          <p>
            &copy; {new Date().getFullYear()} AstraMix AI · Founded and developed by Nikolay Khachatryan.
          </p>
          <p className="font-mono text-[11px] tabular-nums">
            Model v0.2-grouped (XGBoost, UCI 1,030-mix domain) · Schema v1.0.0
          </p>
        </div>
      </div>
    </footer>
  );
}
