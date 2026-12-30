import { test, expect } from "@playwright/test";
test("search through booking", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.getByText(/Lowest shown/)).toBeVisible();
  await page.screenshot({ path: "/tmp/tide-home.png" });
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await click("Round trip");
  await click("Add Children · 2–11");
  await click("Add Adults · 12+");
  await click("Add Children · 2–11");
  await click("Search flights");
  await click("Select flight");
  await click("Lock price · 15 min");
  await expect(page.getByText(/Base fares locked/)).toBeVisible();
  await page.locator(".fareChoices button").last().click();
  await click("Continue");
  await page.getByLabel("Email").fill("sam@example.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.LOCAL_PASSWORD_1!);
  await click("Sign in");
  await expect(page).toHaveURL("/");
  await page.getByRole("link", { name: "Resume checkout" }).click();
  await click("Continue");
  for (const [i, n] of ["Jamie", "Robin", "Taylor", "Terry"].entries())
    await page
      .getByPlaceholder("Taylor Demo")
      .nth(i)
      .fill(n + " Demo");
  await click("Continue to seats");
  await click("Nearby");
  for (const b of await page.getByText("Suggest seats").all()) await b.click();
  await click("Continue");
  await page.getByLabel(/Extra 23/).selectOption("1");
  await click("Continue");
  await click("Continue");
  await click("Confirm demo payment");
  await expect(page.getByText(/Your reference/)).toBeVisible();
  await page.getByText("View my trips").click();
  await expect(page.getByText(/Jamie Demo/).first()).toBeVisible();
  await page.getByText("Cancel booking").first().click();
  await click("Confirm cancellation");
  await expect(page.getByText(/Cancelled · Ref/).first()).toBeVisible();
  expect(errors).toEqual([]);
});
test("mobile pages", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 820 });
  for (const path of ["/", "/family", "/cabins", "/help", "/account"]) {
    await page.goto(path);
    await page.locator("h1").first().waitFor();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      path,
    ).toBeLessThanOrEqual(375);
  }
});
test("keyboard airport selection and multi-city dates", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "One way" }).click();
  await expect(page.getByLabel("Return")).toHaveCount(0);
  await page.getByRole("button", { name: "Multi-city" }).click();
  const last = page.getByPlaceholder("Enter a city or airport").last();
  await last.focus();
  await last.pressSequentially("BOM");
  await last.press("Tab");
  await expect(last).toHaveValue("Mumbai (BOM)");
  await page.getByRole("button", { name: "Exact dates" }).click();
  await page.getByRole("button", { name: "Search flights" }).click();
  await page.getByRole("button", { name: "Select flight" }).first().click();
  await expect(page.getByText(/flights available · NAG to BOM/)).toBeVisible();
  await page.getByRole("button", { name: "Book" }).first().click();
  await expect(
    page.getByRole("heading", { name: "Choose your fare" }),
  ).toBeVisible();
});
test("Indian flight list and offer review", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Search flights" }).click();
  await page.locator(".result").first().waitFor();
  await page.screenshot({ path: "/tmp/india-list.png" });
  await page.setViewportSize({ width: 390, height: 850 });
  await page.screenshot({ path: "/tmp/india-mobile.png" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await page.getByRole("button", { name: "Book", exact: true }).first().click();
  await page.locator(".checkoutBar").waitFor();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({ path: "/tmp/india-detail.png" });
  await page.getByLabel("Promo code").fill("sale");
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(page.getByText(/Coupon applied. You save ₹255/)).toBeVisible();
  await page.getByRole("button", { name: "Lock price" }).click();
  await expect(page.getByText(/Base fares locked/)).toBeVisible();
});

test("account login redirects to the signed-in homepage", async ({ page }) => {
  await page.goto("/account");
  await page.getByLabel("Email").fill("alex@example.test");
  await page.getByLabel("Password", { exact: true }).fill(process.env.LOCAL_PASSWORD_0!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("link", { name: "Account" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Search flights" })).toBeVisible();
});
