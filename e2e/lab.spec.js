import { test, expect } from "@playwright/test";
import { today, samplePDF } from "../src/lib/model.js";
const button = (p, name) => p.getByRole("button", { name, exact: true });
async function login(p) {
  await p.goto("/admin");
  await p.getByLabel("Email").fill("admin@truvitals.in");
  await p.getByLabel("Password").fill("admin123");
  await button(p, "Sign in").click();
  await expect(button(p, "Quick Booking")).toBeVisible();
}
test("public search, packages and viewport", async ({ page: p }, info) => {
  await p.goto("/");
  await expect(p.locator(".test")).toHaveCount(15);
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: info.outputPath("desktop.png") });
  await p.getByLabel("Search tests").fill("bukhar");
  await expect(p.locator(".test")).toHaveCount(4);
  await button(p, "AI Smart Finder").click();
  await p.getByLabel("Search tests").fill("sugar aur thyroid");
  await expect(p.getByText(/Local fallback/)).toBeVisible();
  await expect(p.getByText("Thyroid Profile (T3, T4, TSH)")).toBeVisible();
  await expect(p.getByText("Diabetes Care Panel")).toBeVisible();
  await expect(
    p.getByRole("heading", { name: "Blood Sugar Fasting (FBS)" }),
  ).toBeVisible();
  await button(p, "Health Packages").click();
  await expect(p.locator(".test")).toHaveCount(6);
  await p
    .getByText(/View Included Tests/)
    .first()
    .click();
  await expect(p.getByRole("dialog")).toContainText("Urine R/M");
  await button(p, "Close").click();
  await button(p, "Individual Tests").click();
  await button(p, "AI Smart Finder").click();
  await p.setViewportSize({ width: 390, height: 844 });
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.screenshot({ path: info.outputPath("mobile.png") });
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await button(p, "Menu").click();
  await button(p.locator(".mobilemenu"), "Track Sample").click();
  await button(p, "TV-DEMO-102").click();
  await expect(p.locator("[aria-current=step]")).toHaveText("Sample Collected");
});
test("create, collect, bill, upload, track and download", async ({
  page: p,
}) => {
  await p.goto("/");
  await button(p, "Add to Tray").first().click();
  await button(p, "Test Tray 1").click();
  await button(p, "Increase members").click();
  await expect(p.locator(".price")).toContainText("₹450");
  await button(p, "Continue to Booking").click();
  await p.getByLabel("Patient name").fill("Test User");
  await p.getByLabel("Mobile number").fill("9876543211");
  await p.getByLabel("Age", { exact: true }).fill("30");
  await p.getByLabel("Gender").first().selectOption("Male");
  await p.getByLabel("Full address").fill("Test Street 1");
  await p.getByLabel("Collection PIN").fill("452001");
  await p.getByLabel("Member 2 name").fill("Ravi Kumar");
  await p.getByLabel("Member 2 age").fill("22");
  await p.getByLabel("Member 2 gender").selectOption("Male");
  await p.getByLabel("Collection date").fill(today(1));
  await button(p, "8–10 AM").click();
  await p.getByText(/Confirm Booking ·/).click();
  await expect(p.getByRole("dialog")).toContainText("Booking confirmed");
  const id = await p.locator(".select-all").innerText();
  await expect(p.getByText("Confirm on WhatsApp")).toHaveAttribute(
    "href",
    /wa.me.*TV-/,
  );
  await p.getByRole("dialog").getByText("Track Sample").click();
  await button(p, "Reschedule booking").click();
  await button(p, "4–6 PM").click();
  await button(p, "Send OTP").click();
  await p
    .getByLabel("6-digit OTP")
    .fill(await p.getByTestId("otp").innerText());
  await button(p, "Confirm reschedule").click();
  await expect(p.locator(".card").filter({ hasText: id })).toContainText(
    "4–6 PM IST",
  );
  await login(p);
  await button(p, "Collector (Phlebotomist) View").click();
  await button(p, "Mark Sample Collected & Payment Received").click();
  await expect(p.getByText("No matching home collections.")).toBeVisible();
  await button(p, "Admin / Reception").click();
  const row = p.locator(".job").filter({ hasText: id });
  await expect(row).toContainText("Paid");
  await row.getByLabel("Referring doctor").selectOption("doc1");
  await button(row, "Generate Bill").click();
  await expect(p.locator(".bill svg")).toBeVisible();
  await expect(p.locator(".bill")).toContainText("₹450");
  await p.emulateMedia({ media: "print" });
  await expect(p.locator(".bill")).toBeVisible();
  await expect(p.locator(".admin>main")).toBeHidden();
  const pdf = await p.pdf({ format: "A4", printBackground: true });
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  expect(pdf.length).toBeGreaterThan(10000);
  await p.emulateMedia({ media: "screen" });
  await button(p, "Close").click();
  for (const field of await row.locator("input[type=file]").all()) {
    await field.setInputFiles({
      name: "example.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(samplePDF()),
    });
    await expect(
      row.getByText("Replace Report PDF", { exact: false }).first(),
    ).toBeVisible();
  }
  await expect(row.getByLabel("Status")).toHaveValue("report_ready");
  await p.goto("/?track=" + id);
  await button(p, "Send OTP").click();
  await p
    .getByLabel("6-digit OTP")
    .fill(await p.getByTestId("otp").innerText());
  const download = p.waitForEvent("download");
  await button(p, "Download Report PDF").click();
  expect((await download).suggestedFilename()).toEqual(id + ".pdf");
});
