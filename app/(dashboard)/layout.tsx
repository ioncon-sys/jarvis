import { SignedInApp } from "@/components/shell/signed-in-app";

// The signed-in area renders only after Firebase Auth resolves in the browser (there is
// no server session), so it can't be prerendered for instant navigation. Opt out of that
// dev-time validation; the static shell still loads instantly.
export const instant = false;

export default function DashboardLayout({ children }: LayoutProps<"/">) {
  return <SignedInApp>{children}</SignedInApp>;
}
