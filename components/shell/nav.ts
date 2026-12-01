import { Calendar, FolderKanban, Inbox, Repeat, Settings, Sparkles, Sun, Target, type LucideIcon } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  mobile?: boolean;
}

export const NAV: NavItem[] = [
  { href: "/today", label: "Today", icon: Sun, mobile: true },
  { href: "/inbox", label: "Inbox", icon: Inbox, mobile: true },
  { href: "/calendar", label: "Calendar", icon: Calendar, mobile: true },
  { href: "/projects", label: "Projects", icon: FolderKanban, mobile: true },
  { href: "/goals", label: "Goals", icon: Target },
  { href: "/habits", label: "Habits", icon: Repeat },
  { href: "/assistant", label: "Assistant", icon: Sparkles },
  { href: "/settings", label: "Settings", icon: Settings },
];
