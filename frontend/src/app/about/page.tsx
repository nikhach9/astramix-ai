import type { Metadata } from "next";
import { ResearchDocument } from "@/components/research/ResearchDocument";

export const metadata: Metadata = {
  title: "About & Research",
  description:
    "About AstraMix AI, founded and developed by Nikolay Khachatryan, including model validation, optimization methodology, and procurement data standards.",
  alternates: {
    canonical: "https://astramix-ai.com/research",
  },
};

export default function AboutPage() {
  return <ResearchDocument />;
}
