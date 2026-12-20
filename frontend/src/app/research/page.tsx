import type { Metadata } from "next";
import { ResearchDocument } from "@/components/research/ResearchDocument";

export const metadata: Metadata = {
  title: "Research & Methodology",
  description:
    "Concrete compressive strength dataset, grouped unseen-recipe model evaluation (RMSE 5.75 MPa, R² 0.896), bounded optimization approach, procurement methodology, and founder background of Nikolay Khachatryan.",
  alternates: {
    canonical: "https://astramix-ai.com/research",
  },
};

export default function ResearchPage() {
  return <ResearchDocument />;
}
