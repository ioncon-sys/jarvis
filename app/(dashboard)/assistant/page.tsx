import type { Metadata } from "next";
import { ComingSoon } from "@/components/pages/coming-soon";

// Rendered after client-side Firebase Auth resolves; see app/(dashboard)/layout.tsx.
export const instant = false;

export const metadata: Metadata = { title: "Assistant" };

export default function Page() {
  return <ComingSoon title="Assistant" icon="assistant" planned="Phase 2 (chat) · Phase 3 (voice)" description="Talk to your assistant by text or voice to capture, review and update tasks." />;
}
