import { expect, test } from "@playwright/test";

test.describe("HireFlow Milestone 2 workflows", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("verifies Leave, Tasks, Automations Run Now, Reports CSV, and Guided Tour", async ({
    page,
  }) => {
    test.setTimeout(120_000);

    // 1. Launch demo workspace & verify Explore Features Guided Tour
    await page.goto("/login");
    await page.getByRole("button", { name: "Explore Live Demo" }).click();
    await page.waitForURL("**/dashboard", { timeout: 30_000 });

    await page.getByRole("button", { name: "Explore Features" }).click();
    const tourDialog = page.getByRole("dialog");
    await expect(tourDialog).toBeVisible();
    await expect(tourDialog).toContainText("Add an Employee");
    await tourDialog.getByRole("button", { name: "Next" }).click();
    await expect(tourDialog).toContainText(/Duplicate/i);
    await page.keyboard.press("Escape");
    await expect(tourDialog).toBeHidden();

    // 2. Leave Management (/leave)
    await page.goto("/leave");
    await expect(
      page.getByRole("heading", { name: /Leave Management/i }),
    ).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("Usman Qureshi").first()).toBeVisible({
      timeout: 15_000,
    });

    // 3. HR Tasks (/tasks)
    await page.goto("/tasks");
    await expect(
      page.getByRole("heading", { name: /HR Tasks|Tasks/i }).first(),
    ).toBeVisible({ timeout: 15_000 });

    // 4. Workflow Automations (/settings/automations) + real Run Now
    await page.goto("/settings/automations");
    await expect(
      page.getByRole("heading", { name: /Workflow Automation/i }),
    ).toBeVisible({ timeout: 15_000 });
    await page.getByRole("button", { name: /Run Now/i }).click();
    await expect(page.locator("[data-sonner-toast]").first()).toBeVisible({
      timeout: 15_000,
    });

    // 5. Reports (/reports) + CSV export
    await page.goto("/reports");
    await expect(
      page.getByRole("heading", { name: /Reports & Analytics|Reports/i }),
    ).toBeVisible({ timeout: 15_000 });
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: /Export CSV/i }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.csv$/i);
  });
});
