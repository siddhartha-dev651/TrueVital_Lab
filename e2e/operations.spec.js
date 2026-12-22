import { test, expect } from "@playwright/test";
import { today } from "../src/lib/model.js";
test("area limits, batch alerts, sample receipt and restricted staff views", async ({
  page: p,
}) => {
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  async function signIn(name) {
    await p.goto("/admin");
    await p.getByLabel("Email").fill(name + "@truvitals.in");
    await p.getByLabel("Password").fill("admin123");
    await click("Sign in");
    await expect(p.getByRole("button", { name: "Sign out" })).toBeVisible();
  }
  await signIn("admin");
  await click("Settings");
  await p.getByLabel("Service PIN").fill("110001");
  await p.getByLabel("8–10 AM").fill("0");
  await click("Save slot limits");
  await expect(p.getByText("110001")).toBeVisible();
  await click("Inventory");
  const kit = p.locator(".card").filter({ hasText: "Dengue NS1 Kits" });
  await kit.getByText("Add batch").click();
  await kit.getByLabel("Batch number").fill("A01");
  await kit.getByLabel("Expiry").fill(today(9));
  await kit.getByLabel("Quantity").fill("10");
  await kit.getByRole("button", { name: "Add stock" }).click();
  await expect(kit).toContainText("Expires within 30 days");
  await expect(kit).toContainText("Usable 15");
  await click("Scanner");
  await p.getByLabel("Label code").fill("TV-DEMO-102-1");
  await click("Confirm sample receipt");
  await expect(p.getByText("Already received")).toBeVisible();
  await click("Audit");
  await expect(p.getByText(/status lab_testing/)).toBeVisible();
  await click("Sign out");
  await expect(p.getByLabel("Email")).toBeVisible();
  await signIn("lab");
  await expect(p.getByText("Upload Report PDF").first()).toBeVisible();
  await expect(p.getByText("Generate Bill")).toHaveCount(0);
  await click("Sign out");
  await expect(p.getByLabel("Email")).toBeVisible();
  await signIn("reception");
  await expect(p.getByText("Generate Bill").first()).toBeVisible();
  await expect(p.getByText("Upload Report PDF")).toHaveCount(0);
  await click("Quick Booking");
  await p.getByLabel("Collection PIN").fill("110001");
  await p.getByLabel("Collection date").fill(today(1));
  await expect(p.getByRole("button", { name: "6:30–8 AM" })).toBeEnabled();
  await expect(p.getByRole("button", { name: "8–10 AM" })).toBeDisabled();
});
