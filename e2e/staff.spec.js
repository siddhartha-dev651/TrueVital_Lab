import { test, expect } from "@playwright/test";
import { today } from "../src/lib/model.js";
const button = (p, name) => p.getByRole("button", { name, exact: true });
async function login(p) {
  await p.goto("/admin");
  await p.getByLabel("Email").fill("admin@truvitals.in");
  await p.getByLabel("Password").fill("admin123");
  await button(p, "Sign in").click();
  await expect(button(p, "Quick Booking")).toBeVisible();
}
test("prescription compressed, staff review and scheduling", async ({
  page: p,
}) => {
  await p.goto("/");
  await button(p, "Upload Prescription").first().click();
  await p.locator("input[type=file]").first().setInputFiles("public/lab.png");
  await expect(p.getByAltText("Prescription preview")).toBeVisible();
  expect(
    (await p.getByAltText("Prescription preview").getAttribute("src")).length,
  ).toBeLessThan(534000);
  await p.getByLabel("Patient name").fill("Demo Patient");
  await p.getByLabel("Mobile number").fill("9999888877");
  await button(p, "Submit Prescription").click();
  await expect(p.getByText("Booking confirmed")).toBeVisible();
  await login(p);
  await button(p, "View Prescription").click();
  await expect(p.getByAltText("Patient prescription")).toBeVisible();
  await p.locator(".picker input").first().check();
  await p.getByLabel("Full address").fill("Test Road 5");
  await p.getByLabel("Collection PIN").fill("452001");
  await p.getByLabel("Collection date").fill(today(1));
  await p.getByLabel("Slot (IST)").selectOption({ index: 2 });
  await button(p, "Verify & Save Booking").click();
  await expect(p.locator(".job").first()).toContainText("₹350");
});
test("Hinglish draft, settings, doctor CSV, stock and catalog changes", async ({
  page: p,
}) => {
  await login(p);
  await button(p, "Quick Booking").click();
  await p
    .getByLabel("English or Hinglish booking notes")
    .fill(
      "Ramesh Verma 42M 9876543210 CBC aur LFT kal subah 8 baje ghar se sample",
    );
  await button(p, "Auto-fill").click();
  await expect(p.getByLabel("Patient name")).toHaveValue("Ramesh Verma");
  await expect(p.getByLabel("Gender")).toHaveValue("Male");
  await expect(p.getByLabel("Collection date")).toHaveValue(today(1));
  await expect(p.locator(".price")).toContainText("₹800");
  await p.getByLabel("Full address").fill("Test Road 6");
  await p.getByLabel("Collection PIN").fill("452001");
  await button(p, "8–10 AM").click();
  await button(p, "Create Booking").click();
  await expect(p.locator(".job").first()).toContainText("Ramesh Verma");
  await button(p, "Settings").click();
  await p.getByLabel("Lab UPI ID").fill("lab@bank");
  await button(p, "Save Settings").click();
  await expect(p.getByRole("status")).toContainText("settings saved");
  await button(p, "Doctors").click();
  await p.getByLabel("Doctor or clinic name").fill("Example Clinic");
  await button(p, "Add").click();
  await expect(p.getByRole("table")).toContainText("Example Clinic");
  const csv = p.waitForEvent("download");
  await button(p, "Export CSV").click();
  expect((await csv).suggestedFilename()).toContain("referrals");
  await button(p, "Inventory").click();
  await button(p, "Increase Dengue NS1 Kits").click();
  await expect(
    p.locator(".card").filter({ hasText: "Dengue NS1 Kits" }),
  ).not.toContainText("Low Stock");
  await button(p, "Catalog").click();
  await button(p, "Edit").first().click();
  await p.getByLabel("Price (₹)").fill("345");
  await button(p, "Save").click();
  await expect(p.locator(".modal")).toHaveCount(0);
  await p.goto("/");
  await expect(p.locator(".test").first()).toContainText("₹345");
});
test("demo PDF requires matching code, Help Desk refuses clinical requests", async ({
  page: p,
}) => {
  await p.goto("/?track=TV-DEMO-101");
  await button(p, "Send OTP").click();
  const code = await p.getByTestId("otp").innerText();
  await p.getByLabel("6-digit OTP").fill("000000");
  await button(p, "Download Report PDF").click();
  await expect(p.getByRole("status")).toContainText("Invalid or expired OTP");
  await p.getByLabel("6-digit OTP").fill(code);
  const pdf = p.waitForEvent("download");
  await button(p, "Download Report PDF").click();
  expect((await pdf).suggestedFilename()).toEqual("TV-DEMO-101.pdf");
  await button(p, "Close").click();
  await button(p, "TruVitals Help Desk").click();
  await p.getByLabel("Question").fill("CBC price");
  await button(p, "Send").click();
  await expect(p.locator(".messages")).toContainText("₹250");
  await p.getByLabel("Question").fill("interpret my report");
  await button(p, "Send").click();
  await expect(p.locator(".messages")).toContainText("consult a doctor");
});
