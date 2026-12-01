import { Calendar, FolderKanban, Repeat, Sparkles, Target } from "lucide-react";

const ICONS = { calendar: Calendar, projects: FolderKanban, goals: Target, habits: Repeat, assistant: Sparkles } as const;

/** Honest placeholder for screens that aren't built yet (mandate §18 rule 9). */
export function ComingSoon({ title, icon, planned, description }: {
  title: string;
  icon: keyof typeof ICONS;
  planned: string;
  description: string;
}) {
  const Icon = ICONS[icon];
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <div className="mt-8 rounded-2xl border border-dashed border-border px-6 py-12 text-center">
        <div className="mx-auto mb-4 grid size-12 place-items-center rounded-full bg-surface-2 text-muted">
          <Icon className="size-5" />
        </div>
        <p className="font-medium">Not built yet</p>
        <p className="mx-auto mt-1 max-w-md text-sm text-muted">{description}</p>
        <p className="mt-4 inline-block rounded-full bg-accent-soft px-3 py-1 text-xs font-medium text-accent">Planned: {planned}</p>
      </div>
    </div>
  );
}
