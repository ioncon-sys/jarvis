import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Section({ title, count, tone, action, children, className }: {
  title: string;
  count?: number;
  tone?: "danger" | "warn";
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const id = `section-${title.toLowerCase().replace(/\W+/g, "-")}`;
  return (
    <section aria-labelledby={id} className={cn("mt-8", className)}>
      <div className="mb-2 flex items-center gap-2">
        <h2
          id={id}
          className={cn("text-xs font-semibold uppercase tracking-wider text-muted", tone === "danger" && "text-danger", tone === "warn" && "text-warn")}
        >
          {title}
        </h2>
        {count !== undefined && <span className="text-xs tabular-nums text-muted">{count}</span>}
        {action && <div className="ml-auto">{action}</div>}
      </div>
      {children}
    </section>
  );
}
