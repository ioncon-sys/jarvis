import type { Metadata } from "next";
import { ComingSoon } from "@/components/pages/coming-soon";

// Rendered after client-side Firebase Auth resolves; see app/(dashboard)/layout.tsx.
export const instant = false;

export const metadata: Metadata = { title: "Projects" };

export default function Page() {
  return <ComingSoon title="Projects" icon="projects" planned="Phase 1 · milestone 1.5" description="Group tasks into larger outcomes with milestones, progress and a clear next action." />;
}
