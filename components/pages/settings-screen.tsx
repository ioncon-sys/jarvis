"use client";

import { LogOut, Monitor, Moon, Sun } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { applyTheme } from "@/components/shell/theme";
import { useAuth } from "@/lib/auth/auth-context";
import { useData } from "@/lib/data/data-context";
import { db } from "@/lib/firebase/client";
import { cn } from "@/lib/utils";
import { updateProfile, type Theme } from "@/services/profile-service";
import { Section } from "./section";

const TIMEZONES: string[] = (() => {
  try {
    return Intl.supportedValuesOf("timeZone");
  } catch {
    return ["America/Vancouver"];
  }
})();

export function SettingsScreen() {
  const { user, signOut } = useAuth();
  const { uid, profile, profileReady } = useData();
  const [saving, setSaving] = useState(false);

  async function save(change: Parameters<typeof updateProfile>[2]) {
    setSaving(true);
    try {
      await updateProfile(db, uid, change, profile);
      toast.success("Settings saved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save settings.");
    } finally {
      setSaving(false);
    }
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void save({
      displayName: String(f.get("displayName") ?? "").trim().slice(0, 100) || null,
      timezone: String(f.get("timezone")),
      preferences: { assistantName: String(f.get("assistantName") ?? "").trim().slice(0, 40) || "Atlas" },
    });
  }

  const setTheme = (theme: Theme) => {
    applyTheme(theme);
    void save({ preferences: { theme } });
  };

  const themes: { id: Theme; label: string; icon: typeof Sun }[] = [
    { id: "system", label: "System", icon: Monitor },
    { id: "light", label: "Light", icon: Sun },
    { id: "dark", label: "Dark", icon: Moon },
  ];

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Settings</h1>

      {profileReady && (
        <form key={`${profile.displayName}-${profile.timezone}-${profile.preferences.assistantName}`} onSubmit={onSubmit}>
          <Section title="Profile">
            <div className="grid gap-4 rounded-2xl border border-border bg-surface p-5 sm:grid-cols-2">
              <Field label="Your name" htmlFor="displayName">
                <Input id="displayName" name="displayName" defaultValue={profile.displayName ?? ""} maxLength={100} />
              </Field>
              <Field label="Time zone" htmlFor="timezone" hint="Decides what “today” means and when briefings arrive.">
                <Select id="timezone" name="timezone" defaultValue={profile.timezone}>
                  {TIMEZONES.map((tz) => <option key={tz} value={tz}>{tz.replaceAll("_", " ")}</option>)}
                </Select>
              </Field>
              <Field label="Assistant name" htmlFor="assistantName">
                <Input id="assistantName" name="assistantName" defaultValue={profile.preferences.assistantName} maxLength={40} />
              </Field>
              <div className="flex items-end justify-end sm:col-span-2">
                <Button type="submit" variant="primary" disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
              </div>
            </div>
          </Section>
        </form>
      )}

      <Section title="Appearance">
        <div role="radiogroup" aria-label="Theme" className="inline-flex rounded-xl border border-border bg-surface p-1">
          {themes.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={profile.preferences.theme === id}
              onClick={() => setTheme(id)}
              className={cn(
                "flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm outline-none focus-visible:ring-4 focus-visible:ring-ring",
                profile.preferences.theme === id ? "bg-accent-soft font-medium text-accent" : "text-muted hover:text-fg",
              )}
            >
              <Icon className="size-4" /> {label}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Coming later">
        <ul className="space-y-1 text-sm text-muted">
          <li>Notifications, morning briefing and evening review — Phase 4</li>
          <li>Assistant memory — Phase 2</li>
          <li>Apple Calendar connection — Phase 5</li>
          <li>Data export and “delete all my data” — Phase 1, milestone 1.7</li>
        </ul>
      </Section>

      <Section title="Account">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-5">
          <p className="text-sm">
            Signed in as <span className="font-medium">{user?.email ?? user?.displayName ?? "you"}</span>
          </p>
          <Button variant="secondary" onClick={() => void signOut()}>
            <LogOut className="size-4" /> Sign out
          </Button>
        </div>
      </Section>
    </div>
  );
}
