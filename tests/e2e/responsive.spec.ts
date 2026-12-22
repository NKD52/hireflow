import { expect, test, type Page } from "@playwright/test";

async function launchDemoSession(page: Page) {
  await page.goto("/login");
  await page.getByRole("button", { name: "Explore Live Demo" }).click();
  await page.waitForURL("**/dashboard", { timeout: 30_000 });
}

async function assertNoHorizontalOverflow(page: Page, routeLabel: string) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(
    scrollWidth,
    `${routeLabel} should not overflow horizontally (scrollWidth=${scrollWidth}, clientWidth=${clientWidth})`,
  ).toBeLessThanOrEqual(clientWidth + 2);
}

test.describe("HireFlow responsive layout verification", () => {
  test("desktop 1440x900 renders core routes with zero horizontal overflow", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await launchDemoSession(page);

    const routes = [
      "/dashboard",
      "/employees",
      "/onboarding",
      "/documents",
      "/activity",
      "/settings",
    ];

    for (const route of routes) {
      await page.goto(route);
      await page.waitForLoadState("networkidle");
      await assertNoHorizontalOverflow(page, `Desktop ${route}`);
    }
  });

  test("mobile 390x844 supports sidebar drawer, scrollable employees table, and stacked document viewer without overflow", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await launchDemoSession(page);

    await assertNoHorizontalOverflow(page, "Mobile /dashboard");

    // 1. Mobile sidebar drawer opens and closes cleanly
    const menuTrigger = page.getByRole("button", {
      name: "Open navigation menu",
    });
    await expect(menuTrigger).toBeVisible();
    await menuTrigger.click();

    const navDrawer = page.getByRole("dialog");
    await expect(navDrawer).toBeVisible();
    await expect(
      navDrawer.getByRole("link", { name: "Employees" }),
    ).toBeVisible();

    await navDrawer.getByRole("link", { name: "Employees" }).click();
    await page.waitForURL("**/employees", { timeout: 15_000 });
    await expect(navDrawer).toBeHidden();

    // 2. /employees table scrolls inside its own container without page overflow
    await page.waitForLoadState("networkidle");
    await assertNoHorizontalOverflow(page, "Mobile /employees");

    const tableScrollCheck = await page.evaluate(() => {
      const table = document.querySelector("table");
      const scroller = table?.closest("div");
      if (!table || !scroller) return null;
      return {
        tableWidth: table.scrollWidth,
        containerClientWidth: scroller.clientWidth,
        overflowX: window.getComputedStyle(scroller).overflowX,
      };
    });
    expect(tableScrollCheck).not.toBeNull();
    expect(["auto", "scroll"]).toContain(tableScrollCheck?.overflowX);

    // 3. Split-Screen Document Viewer stacks cleanly without overlap on mobile
    await page.goto("/documents");
    await page.waitForLoadState("networkidle");
    await assertNoHorizontalOverflow(page, "Mobile /documents");

    const firstPreviewBtn = page
      .locator('button[title="Open Split-Screen Viewer"]')
      .first();
    await expect(firstPreviewBtn).toBeVisible({ timeout: 15_000 });
    await firstPreviewBtn.click();

    const viewer = page.getByRole("dialog", {
      name: "Document verification viewer",
    });
    await expect(viewer).toBeVisible();
    await expect(viewer.getByText("Review Decision")).toBeVisible({
      timeout: 15_000,
    });

    await assertNoHorizontalOverflow(page, "Mobile Document Viewer");

    // Verify stacked layout: preview canvas sits above the review checklist panel without vertical overlap
    const stackGeometry = await viewer.evaluate((el) => {
      const grid = el.querySelector(".grid");
      if (!grid || grid.children.length < 2) return null;
      const previewRect = grid.children[0].getBoundingClientRect();
      const checklistRect = grid.children[1].getBoundingClientRect();
      return {
        previewBottom: previewRect.bottom,
        checklistTop: checklistRect.top,
      };
    });
    expect(stackGeometry).not.toBeNull();
    expect(stackGeometry!.checklistTop).toBeGreaterThanOrEqual(
      stackGeometry!.previewBottom - 2,
    );

    await viewer.getByRole("button", { name: "Close viewer" }).click();
    await expect(viewer).toBeHidden();
  });
});
