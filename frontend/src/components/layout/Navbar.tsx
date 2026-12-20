"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { AstraMixLogo } from "@/components/layout/AstraMixLogo";

interface NavItem {
  href: string;
  label: string;
  isActive: (pathname: string) => boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "Overview",
    isActive: (p) => p === "/",
  },
  {
    href: "/mix-lab",
    label: "Mix Lab",
    isActive: (p) =>
      p === "/mix-lab" ||
      p.startsWith("/mix-lab/") ||
      p === "/predict" ||
      p === "/optimize",
  },
  {
    href: "/materials-market",
    label: "Materials Market",
    isActive: (p) => p === "/materials-market" || p.startsWith("/materials-market/"),
  },
  {
    href: "/report",
    label: "Reports",
    isActive: (p) => p === "/report" || p.startsWith("/report/"),
  },
  {
    href: "/research",
    label: "Research",
    isActive: (p) =>
      p === "/research" ||
      p.startsWith("/research/") ||
      p === "/projects/astramix" ||
      p === "/about" ||
      p === "/compare",
  },
];

export function Navbar() {
  const pathname = usePathname() || "/";
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Close mobile menu on route change or Escape key
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  return (
    <header className="sticky top-0 z-50 border-b border-[#D8DFDF] bg-[#FFFFFF]/95 backdrop-blur-sm no-print">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex items-center focus-visible:outline-2 focus-visible:outline-[#176B65] rounded-sm"
          aria-label="AstraMix AI Home"
        >
          <AstraMixLogo iconSize={30} showTagline={false} />
        </Link>

        {/* Desktop Navigation */}
        <nav
          className="hidden md:flex items-center gap-1"
          aria-label="Primary navigation"
        >
          {NAV_ITEMS.map((item) => {
            const active = item.isActive(pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`relative px-3.5 py-2 text-sm font-medium whitespace-nowrap rounded-md transition-colors ${
                  active
                    ? "bg-[#E8F3F1] text-[#176B65] font-semibold"
                    : "text-[#536574] hover:text-[#172D44] hover:bg-[#F7F5EF]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Mobile Menu Button */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          className="md:hidden inline-flex items-center justify-center rounded-md border border-[#D8DFDF] bg-[#F7F5EF] p-2 text-[#172D44] hover:bg-[#EFECE4] transition-colors"
          aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={mobileMenuOpen}
          aria-controls="mobile-nav-drawer"
        >
          {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <nav
          id="mobile-nav-drawer"
          aria-label="Mobile navigation"
          className="md:hidden border-t border-[#D8DFDF] bg-[#FFFFFF] px-4 py-3 space-y-1"
        >
          {NAV_ITEMS.map((item) => {
            const active = item.isActive(pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                onClick={() => setMobileMenuOpen(false)}
                className={`block rounded-md px-3 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-[#E8F3F1] text-[#176B65] font-semibold"
                    : "text-[#172D44] hover:bg-[#F7F5EF]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      )}
    </header>
  );
}
