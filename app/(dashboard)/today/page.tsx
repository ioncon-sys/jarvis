import type { Metadata } from "next";
import { TodayScreen } from "@/components/pages/today-screen";

// Rendered after client-side Firebase Auth resolves; see app/(dashboard)/layout.tsx.
export const instant = false;

export const metadata: Metadata = { title: "Today" };

export default function TodayPage() {
  return <TodayScreen />;
}
