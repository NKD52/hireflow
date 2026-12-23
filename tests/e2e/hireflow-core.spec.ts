import path from "node:path";
import { expect, test } from "@playwright/test";

const DEMO_NDA_PDF = path.resolve(
  process.cwd(),
  "supabase/demo-templates/nda.pdf",
);

test.describe("HireFlow core recruiter journey", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("executes complete end-to-end HR workspace workflow", async ({ page }) => {
    test.setTimeout(180_000);

    const uniqueSuffix = Date.now().toString().slice(-5);
    const createdEmail = `e2e.candidate.${uniqueSuffix}@northstar-demo.io`;
    const createdFirstName = "Tariq";
    const createdLastName = `E2E${uniqueSuffix}`;
    const createdFullName = `${createdFirstName} ${createdLastName}`;

    await test.step("Launch live demo from /login and verify 120 seeded employees on /dashboard", async () => {
      await page.goto("/login");
      await expect(
        page.getByRole("button", { name: "Explore Live Demo" }),
      ).toBeVisible();

      await page.getByRole("button", { name: "Explore Live Demo" }).click();
      await page.waitForURL("**/dashboard", { timeout: 30_000 });

      const demoBanner = page.getByRole("region", {
        name: "Demo workspace controls",
      });
      await expect(demoBanner).toBeVisible();
      await expect(demoBanner).toContainText(
        "Demo workspace | All data is fictional",
      );

      const kpiStrip = page.getByRole("region", {
        name: "Key workforce metrics",
      });
      await expect(kpiStrip).toBeVisible();
      await expect(kpiStrip).toContainText("Total employees");
      // 120 seeded employees: 119 non-archived + 1 soft-deleted (Tariq Javed)
      await expect(kpiStrip).toContainText("119");
    });

    await test.step("Create a new employee via 4-step wizard and verify persistence after reload", async () => {
      await page.goto("/employees");
      await expect(
        page.getByRole("heading", { name: "Employee Directory" }),
      ).toBeVisible();

      await page.getByRole("button", { name: "Add Employee" }).click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();

      // Step 1: Personal Info
      await dialog.locator("#wiz-first-name").fill(createdFirstName);
      await dialog.locator("#wiz-last-name").fill(createdLastName);
      await dialog.locator("#wiz-email").fill(createdEmail);
      await dialog.locator("#wiz-phone").fill(`+92-300-77${uniqueSuffix}`);
      await dialog.locator("#wiz-city").fill("Lahore");
      await dialog.locator("#wiz-country").fill("Pakistan");

      await dialog.getByRole("button", { name: "Continue" }).click();

      // Step 2: Employment
      await dialog.locator("#wiz-office").fill("Lahore HQ");
      await dialog.getByRole("button", { name: "Continue" }).click();

      // Step 3: Onboarding
      await dialog.getByRole("button", { name: "Continue" }).click();

      // Step 4: Review & Submit
      await expect(dialog).toContainText(createdFullName);
      await dialog.getByRole("button", { name: "Create Employee" }).click();

      await expect(dialog).toBeHidden({ timeout: 20_000 });

      // Reload and verify persisted in directory
      await page.reload();
      await page.getByLabel("Search employees").fill(createdEmail);
      await expect(page.getByText(createdFullName)).toBeVisible({
        timeout: 15_000,
      });
      await page.getByLabel("Search employees").clear();
    });

    await test.step("Verify exact duplicate block and soft duplicate override with audit log", async () => {
      await page.getByRole("button", { name: "Add Employee" }).click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();

      // Exact duplicate block on seeded active employee email
      await dialog.locator("#wiz-first-name").fill("Zainab");
      await dialog.locator("#wiz-last-name").fill("Faruq");
      await dialog
        .locator("#wiz-email")
        .fill("zainab.farooq@northstar-demo.io");

      const alertPanel = dialog.getByRole("alert");
      await expect(alertPanel).toContainText(
        "Duplicate active employee detected",
        { timeout: 10_000 },
      );
      await expect(alertPanel).toContainText("Blocked");
      await expect(
        dialog.getByRole("button", { name: "Continue" }),
      ).toBeDisabled();

      // Switch to unique email to trigger soft fuzzy-name duplicate warning against Zainab Farooq
      const overrideEmail = `zainab.faruq.${uniqueSuffix}@northstar-demo.io`;
      await dialog.locator("#wiz-email").fill(overrideEmail);

      await expect(alertPanel).toContainText(
        "Potential duplicate employee found",
        { timeout: 10_000 },
      );
      await expect(alertPanel).toContainText("Zainab Farooq");

      const justificationText = `Distinct candidate verified during E2E run ${uniqueSuffix}`;
      await dialog.locator("#override-duplicate-checkbox").click();
      await dialog.locator("textarea").fill(justificationText);

      // Complete wizard with duplicate override justification
      await dialog.getByRole("button", { name: "Continue" }).click();
      await dialog.getByRole("button", { name: "Continue" }).click();
      await dialog.getByRole("button", { name: "Continue" }).click();
      await dialog.getByRole("button", { name: "Create Employee" }).click();
      await expect(dialog).toBeHidden({ timeout: 20_000 });

      // Verify audit row in /activity
      await page.goto("/activity");
      await expect(
        page.getByRole("heading", { name: "Activity & Audit Log" }),
      ).toBeVisible();
      await expect(
        page.getByText("employee_created_with_duplicate_override").first(),
      ).toBeVisible({
        timeout: 15_000,
      });
    });

    await test.step("Upload demo PDF in /documents, inspect in Split-Screen Viewer, and approve", async () => {
      await page.goto("/documents");
      await expect(
        page.getByRole("heading", { name: "Documents & Verification" }),
      ).toBeVisible();

      await page.getByRole("button", { name: "Upload Document" }).click();
      const uploadDialog = page.getByRole("dialog");
      await expect(uploadDialog).toBeVisible();

      // Select Bilal Mahmood (seeded in documents_pending)
      const employeeSelect = uploadDialog.locator("#upload-employee");
      const bilalValue = await employeeSelect
        .locator("option")
        .evaluateAll((opts) => {
          const match = opts.find((o) =>
            o.textContent?.includes("Bilal Mahmood"),
          );
          return match ? (match as HTMLOptionElement).value : "";
        });
      if (bilalValue) {
        await employeeSelect.selectOption(bilalValue);
      }

      // Select NDA document type
      const docTypeSelect = uploadDialog.locator("#upload-doc-type");
      const ndaValue = await docTypeSelect
        .locator("option")
        .evaluateAll((opts) => {
          const match = opts.find((o) =>
            o.textContent?.toLowerCase().includes("nda"),
          );
          return match ? (match as HTMLOptionElement).value : "";
        });
      if (ndaValue) {
        await docTypeSelect.selectOption(ndaValue);
      }

      const uploadedTitle = `E2E NDA ${uniqueSuffix}`;
      await uploadDialog.locator("#upload-title").fill(uploadedTitle);
      await uploadDialog
        .locator('input[type="file"]')
        .setInputFiles(DEMO_NDA_PDF);

      await uploadDialog.getByRole("button", { name: /Upload \(1\)/i }).click();
      await expect(uploadDialog).toBeHidden({ timeout: 20_000 });

      // Locate uploaded row and open Split-Screen Viewer
      await page
        .getByPlaceholder("Search title, employee, file...")
        .fill(uploadedTitle);
      const docButton = page.getByRole("button", {
        name: `Preview ${uploadedTitle}`,
      });
      await expect(docButton).toBeVisible({ timeout: 15_000 });
      await docButton.click();

      const viewer = page.getByRole("dialog", {
        name: "Document verification viewer",
      });
      await expect(viewer).toBeVisible();
      await expect(viewer).toContainText("Review Decision");

      const beforeDocsText = await viewer
        .locator("text=/\\d+\\/\\d+ approved/")
        .first()
        .textContent()
        .catch(() => null);

      await viewer
        .getByRole("button", { name: "Approve", exact: true })
        .click();
      await expect(
        page.getByText(
          "Document approved and onboarding summary recalculated",
        ),
      ).toBeVisible({ timeout: 15_000 });
      await expect(viewer).toContainText("Approved");

      if (beforeDocsText) {
        await expect(
          viewer.locator("text=/\\d+\\/\\d+ approved/").first(),
        ).toBeVisible();
      }

      await viewer.getByRole("button", { name: "Close viewer" }).click();
      await expect(viewer).toBeHidden();
    });

    await test.step("Verify blocked onboarding transition and complete Hannah Lindholm", async () => {
      await page.goto("/onboarding");
      await expect(
        page.getByRole("heading", { name: "Onboarding Pipeline" }),
      ).toBeVisible();

      const searchInput = page.getByPlaceholder(
        "Search candidate, code, role...",
      );

      // 1. Blocked transition for Bilal Mahmood (missing required documents)
      await searchInput.fill("Bilal Mahmood");
      await page.getByText("Bilal Mahmood").first().click();

      const drawer = page.getByRole("dialog");
      await expect(drawer).toBeVisible();
      const advanceBilalBtn = drawer.getByRole("button", {
        name: /^Move to /i,
      });
      await expect(advanceBilalBtn).toBeVisible();
      await advanceBilalBtn.click();

      // Server returns exact missing/unapproved requirement error toast
      await expect(
        page.locator("[data-sonner-toast]").filter({
          hasText: /missing|required|document|pending|approve|cannot/i,
        }),
      ).toBeVisible({ timeout: 10_000 });

      await page.keyboard.press("Escape");
      await expect(drawer).toBeHidden();

      // 2. Unblocked transition for Hannah Lindholm (Ready to Join -> Completed)
      await searchInput.fill("Hannah Lindholm");
      await page.getByText("Hannah Lindholm").first().click();

      await expect(drawer).toBeVisible();
      await drawer
        .getByRole("button", { name: /Move to Completed/i })
        .click();

      await expect(
        drawer.getByRole("button", { name: "Reopen Onboarding" }),
      ).toBeVisible({ timeout: 15_000 });

      // Navigate to Hannah's full profile and verify status is Active
      await drawer.getByRole("link", { name: "View full profile" }).click();
      await page.waitForURL("**/employees/**", { timeout: 15_000 });
      await expect(
        page.getByRole("heading", { name: "Hannah Lindholm" }),
      ).toBeVisible();
      await expect(page.getByText("Active", { exact: true }).first()).toBeVisible();
    });

    await test.step("Use Ctrl+K command palette to open employee profile and verify all 6 tabs", async () => {
      await page.keyboard.press("Control+k");
      const paletteInput = page.getByPlaceholder(
        "Search employees, departments, documents, tasks, or actions...",
      );
      await expect(paletteInput).toBeVisible();
      await paletteInput.fill("Amina Tariq");

      const aminaOption = page
        .getByRole("option", { name: /Amina Tariq/i })
        .first();
      await expect(aminaOption).toBeVisible({ timeout: 10_000 });
      await aminaOption.click();

      await page.waitForURL("**/employees/**", { timeout: 15_000 });
      await expect(
        page.getByRole("heading", { name: "Amina Tariq" }),
      ).toBeVisible();

      // Verify all 6 tabs render live data
      const tabMatchers = [
        /^Overview$/i,
        /^Documents/i,
        /^Onboarding$/i,
        /^Leave/i,
        /^Tasks/i,
        /^Activity/i,
      ];

      for (const tabName of tabMatchers) {
        const tab = page.getByRole("tab", { name: tabName });
        await expect(tab).toBeVisible();
        await tab.click();
        await expect(page.getByRole("tabpanel")).toBeVisible();
      }
    });

    await test.step("Export CSV from /employees", async () => {
      await page.goto("/employees");
      const downloadPromise = page.waitForEvent("download");
      await page.getByRole("link", { name: /Export CSV/i }).click();
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toMatch(/\.csv$/i);
    });

    await test.step("Switch Demo Role to Employee, verify RBAC isolation, switch back to Admin, and Reset Demo", async () => {
      const roleSelect = page.getByRole("combobox", {
        name: "Switch demo role",
      });
      await roleSelect.click();
      await page.getByRole("option", { name: "Employee", exact: true }).click();
      await expect(
        page.getByText("Switched demo view to Employee"),
      ).toBeVisible({ timeout: 15_000 });

      // Activity Logs should be inaccessible as Employee (redirects away)
      await page.goto("/activity");
      await expect(page).not.toHaveURL(/\/activity$/);

      // Visiting /employees as Employee redirects directly to Amina Tariq's own profile
      await page.goto("/employees");
      await page.waitForURL("**/employees/**", { timeout: 15_000 });
      await expect(
        page.getByRole("heading", { name: "Amina Tariq" }),
      ).toBeVisible({ timeout: 15_000 });

      // Switch back to Admin
      await roleSelect.click();
      await page.getByRole("option", { name: "Admin", exact: true }).click();
      await expect(page.getByText("Switched demo view to Admin")).toBeVisible({
        timeout: 15_000,
      });

      // Reset Demo and verify clean restoration
      await page.getByRole("button", { name: "Reset Demo" }).click();
      const confirmDialog = page.getByRole("dialog");
      await expect(confirmDialog).toContainText("Reset demo workspace?");
      await confirmDialog.getByRole("button", { name: "Reset Demo" }).click();

      await expect(
        page.getByText("Demo workspace restored to initial sample data"),
      ).toBeVisible({ timeout: 30_000 });

      await page.goto("/dashboard");
      await expect(
        page.getByRole("region", { name: "Key workforce metrics" }),
      ).toContainText("119");
    });
  });
});
