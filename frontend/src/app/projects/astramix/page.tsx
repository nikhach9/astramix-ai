import type { Metadata } from "next";
import { ResearchDocument } from "@/components/research/ResearchDocument";

export const metadata: Metadata = {
  title: "Research & Methodology",
  description:
    "AstraMix AI methodology, grouped unseen-recipe model validation, bounded mix optimization, procurement data rules, and founder Nikolay Khachatryan.",
  alternates: {
    canonical: "https://astramix-ai.com/research",
  },
};

export default function AstraMixResearchLegacyRoutePage() {
  return <ResearchDocument />;
}
