import type { Metadata } from "next";
import { InboxScreen } from "@/components/pages/inbox-screen";

// Rendered after client-side Firebase Auth resolves; see app/(dashboard)/layout.tsx.
export const instant = false;

export const metadata: Metadata = { title: "Inbox" };

export default function InboxPage() {
  return <InboxScreen />;
}
