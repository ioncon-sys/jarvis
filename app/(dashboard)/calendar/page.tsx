import type { Metadata } from "next";
import { ComingSoon } from "@/components/pages/coming-soon";

// Rendered after client-side Firebase Auth resolves; see app/(dashboard)/layout.tsx.
export const instant = false;

export const metadata: Metadata = { title: "Calendar" };

export default function Page() {
  return <ComingSoon title="Calendar" icon="calendar" planned="Phase 1 · milestone 1.5" description="Day, week and month views of your scheduled tasks and deadlines. Apple Calendar events join them in Phase 5." />;
}
