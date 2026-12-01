import { expect, type Page } from "@playwright/test";

const PROJECT = "demo-atlas";

/** Wipe emulator data so each test starts clean. */
export async function resetEmulators() {
  await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: "DELETE" });
  await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJECT}/accounts`, { method: "DELETE" });
}

export async function signIn(page: Page) {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: /local test user/i }).click();
  await expect(page).toHaveURL(/\/today$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/Good (morning|afternoon|evening)|Working late/);
}

export async function quickCapture(page: Page, title: string, when: "Inbox" | "Today" | "Tomorrow" = "Inbox") {
  const isMobile = (page.viewportSize()?.width ?? 1200) < 768;
  if (isMobile) await page.getByRole("button", { name: "New task" }).click();
  else await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "Quick capture" });
  await expect(dialog).toBeVisible();
  await dialog.getByPlaceholder("What needs doing?").fill(title);
  await dialog.getByRole("radio", { name: when }).click();
  await dialog.getByRole("button", { name: "Add task" }).click();
  await expect(dialog).toBeHidden();
}
