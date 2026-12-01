"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { CloudOff, Ellipsis, Plus, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useQuickCapture } from "@/components/tasks/quick-capture";
import { useData } from "@/lib/data/data-context";
import { APP_NAME } from "@/lib/brand";
import { isOpen } from "@/lib/tasks/model";
import { cn } from "@/lib/utils";
import { NAV } from "./nav";
import { useOnline } from "./use-online";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { openCapture } = useQuickCapture();
  const { openTasks, error, pendingWrites } = useData();
  const online = useOnline();
  const [moreOpen, setMoreOpen] = useState(false);
  const inboxCount = openTasks.filter((t) => t.status === "inbox" && isOpen(t)).length;

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_1fr]">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-border bg-surface/60 px-3 py-5 md:flex">
        <Link href="/today" className="mb-6 flex items-center gap-2 px-2 text-[0.95rem] font-semibold tracking-tight">
          <span className="grid size-7 place-items-center rounded-lg bg-accent text-sm font-bold text-accent-fg">{APP_NAME[0]}</span>
          {APP_NAME}
        </Link>
        <Button variant="primary" className="mb-5 w-full justify-center" onClick={() => openCapture()}>
          <Plus className="size-4" /> New task
          <kbd className="ml-auto rounded bg-white/15 px-1.5 text-[0.7rem] font-normal">⌘K</kbd>
        </Button>
        <nav aria-label="Main" className="space-y-0.5">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={isActive(href) ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm outline-none transition-colors focus-visible:ring-4 focus-visible:ring-ring",
                isActive(href) ? "bg-accent-soft font-medium text-accent" : "text-muted hover:bg-surface-2 hover:text-fg",
              )}
            >
              <Icon className="size-4" />
              {label}
              {href === "/inbox" && inboxCount > 0 && (
                <span className="ml-auto rounded-full bg-surface-2 px-1.5 text-xs tabular-nums text-muted">{inboxCount}</span>
              )}
            </Link>
          ))}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-col">
        {(error || !online || pendingWrites) && (
          <div
            role="status"
            className={cn(
              "flex items-center gap-2 px-4 py-2 text-sm",
              error ? "bg-danger-soft text-danger" : "bg-warn-soft text-warn",
            )}
          >
            {error ? <TriangleAlert className="size-4 shrink-0" /> : <CloudOff className="size-4 shrink-0" />}
            {error ?? (online ? "Syncing changes…" : "Offline — changes are saved on this device and will sync when you reconnect.")}
          </div>
        )}
        <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-28 pt-6 sm:px-6 md:pb-12 md:pt-10">{children}</main>
      </div>

      {/* Mobile: floating quick capture + bottom navigation */}
      <button
        type="button"
        onClick={() => openCapture()}
        aria-label="New task"
        className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] right-4 z-20 grid size-14 place-items-center rounded-full bg-accent text-accent-fg shadow-lg outline-none focus-visible:ring-4 focus-visible:ring-ring md:hidden"
      >
        <Plus className="size-6" />
      </button>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-5 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        {NAV.filter((n) => n.mobile).map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={isActive(href) ? "page" : undefined}
            className={cn("flex flex-col items-center gap-0.5 py-2.5 text-[0.7rem]", isActive(href) ? "text-accent" : "text-muted")}
          >
            <Icon className="size-5" />
            {label}
          </Link>
        ))}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className={cn(
            "flex flex-col items-center gap-0.5 py-2.5 text-[0.7rem]",
            NAV.some((n) => !n.mobile && isActive(n.href)) ? "text-accent" : "text-muted",
          )}
        >
          <Ellipsis className="size-5" />
          More
        </button>
      </nav>
      <Dialog open={moreOpen} onClose={() => setMoreOpen(false)} title="More">
        <nav aria-label="More" className="grid grid-cols-2 gap-2">
          {NAV.filter((n) => !n.mobile).map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              onClick={() => setMoreOpen(false)}
              className="flex items-center gap-3 rounded-xl border border-border p-3 text-sm hover:bg-surface-2"
            >
              <Icon className="size-4 text-muted" />
              {label}
            </Link>
          ))}
        </nav>
      </Dialog>
    </div>
  );
}
