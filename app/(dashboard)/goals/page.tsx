import type { Metadata } from "next";
import { ComingSoon } from "@/components/pages/coming-soon";

// Rendered after client-side Firebase Auth resolves; see app/(dashboard)/layout.tsx.
export const instant = false;

export const metadata: Metadata = { title: "Goals" };

export default function Page() {
  return <ComingSoon title="Goals" icon="goals" planned="Phase 1 · milestone 1.5" description="Track longer-term objectives with measurable targets, check-ins and milestones." />;
}
