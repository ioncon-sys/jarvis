import { expect, test } from "@playwright/test";
import { quickCapture, resetEmulators, signIn } from "./helpers";

test.beforeEach(async () => {
  await resetEmulators();
});

test("signed-out visitors are sent to sign-in", async ({ page }) => {
  await page.goto("/today");
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("capture a task for today, complete it, and undo", async ({ page }) => {
  await signIn(page);
  await quickCapture(page, "Renew passport", "Today");

  const todaySection = page.getByRole("list", { name: "Today" });
  await expect(todaySection.getByText("Renew passport")).toBeVisible();

  await todaySection.getByRole("checkbox", { name: 'Complete "Renew passport"' }).click();
  await expect(page.getByRole("img", { name: "1 of 1 done today" })).toBeVisible();
  await expect(todaySection).toHaveCount(0);

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("list", { name: "Today" }).getByText("Renew passport")).toBeVisible();
  await expect(page.getByRole("img", { name: "0 of 1 done today" })).toBeVisible();
});

test("inbox capture, then plan it for today", async ({ page }) => {
  await signIn(page);
  await quickCapture(page, "Research standing desks");
  await page.goto("/inbox");
  const inbox = page.getByRole("list", { name: "Inbox" });
  await expect(inbox.getByText("Research standing desks")).toBeVisible();

  await inbox.getByRole("button", { name: 'Actions for "Research standing desks"' }).click();
  await page.getByRole("menuitem", { name: "Do today" }).click();
  await expect(page.getByText("Inbox zero")).toBeVisible();

  await page.goto("/today");
  await expect(page.getByRole("list", { name: "Today" }).getByText("Research standing desks")).toBeVisible();
});

test("edit a task: deadline separate from plan", async ({ page }) => {
  await signIn(page);
  await quickCapture(page, "Book dentist", "Today");
  await page.getByRole("list", { name: "Today" }).getByRole("button", { name: "Book dentist", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Edit task" });
  await dialog.getByLabel("Title").fill("Book dentist appointment");
  await dialog.getByLabel("Priority").selectOption("high");
  await dialog.getByLabel("Deadline", { exact: true }).fill("2099-01-15");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  const row = page.getByRole("list", { name: "Today" }).getByRole("listitem").filter({ hasText: "Book dentist appointment" });
  await expect(row).toContainText("Due");
  await expect(row).toContainText("2099");
});

test("data persists across sign-out and sign-in", async ({ page }) => {
  await signIn(page);
  await quickCapture(page, "Buy birthday present", "Today");
  await expect(page.getByRole("list", { name: "Today" }).getByText("Buy birthday present")).toBeVisible();
  await page.goto("/settings");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await signIn(page);
  await expect(page.getByRole("list", { name: "Today" }).getByText("Buy birthday present")).toBeVisible();
  await page.waitForTimeout(2500); // allow any delayed profile/listener errors to surface
  await expect(page.getByText(/Firestore refused access|Couldn't load your data/)).toHaveCount(0);
});

test("changes sync live between two devices", async ({ browser }) => {
  const a = await (await browser.newContext()).newPage();
  const b = await (await browser.newContext()).newPage();
  await signIn(a);
  await signIn(b);
  await quickCapture(a, "Synced task", "Today");
  await expect(b.getByRole("list", { name: "Today" }).getByText("Synced task")).toBeVisible();
  await b.getByRole("list", { name: "Today" }).getByRole("checkbox", { name: 'Complete "Synced task"' }).click();
  await expect(a.getByRole("img", { name: "1 of 1 done today" })).toBeVisible();
});
