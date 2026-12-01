import type { Metadata } from "next";
import { ComingSoon } from "@/components/pages/coming-soon";

// Rendered after client-side Firebase Auth resolves; see app/(dashboard)/layout.tsx.
export const instant = false;

export const metadata: Metadata = { title: "Habits" };

export default function Page() {
  return <ComingSoon title="Habits" icon="habits" planned="Phase 1 · milestone 1.5" description="Recurring routines with weekly or monthly targets and streaks." />;
}
