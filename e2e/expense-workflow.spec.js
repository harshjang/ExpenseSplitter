import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";

const password = "synthetic-e2e-password-42";
const apiUrl = process.env.E2E_API_URL || "http://127.0.0.1:5000";

test("complete shared-expense and settlement journey", async ({ page, request, browserName }, testInfo) => {
  page.on("requestfailed", (req) => console.log(`REQUEST FAILED ${req.method()} ${req.url()} ${req.failure()?.errorText}`));
  const stamp = randomUUID();
  const owner = { name: "Demo Owner", email: `owner-${stamp}@example.test`, password };
  const member = { name: "Demo Member", email: `member-${stamp}@example.test`, password };
  const outsider = { name: "Demo Outsider", email: `outsider-${stamp}@example.test`, password };
  const memberRegistration = await request.post(`${apiUrl}/api/auth/register`, { data: member });
  expect(memberRegistration.status()).toBe(201);
  const outsiderRegistration = await request.post(`${apiUrl}/api/auth/register`, { data: outsider });
  expect(outsiderRegistration.status()).toBe(201);

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/");
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("YOUR NAME").fill(owner.name);
  await page.getByLabel("EMAIL ADDRESS").fill(owner.email);
  await page.getByLabel("PASSWORD").fill(owner.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Good together. Clear on money." })).toBeVisible();

  await page.getByPlaceholder("e.g. Block C flatmates").fill(`Demo ${stamp.slice(0, 6)}`);
  await expect(page.getByLabel("Group description (optional)")).toBeVisible();
  await page.getByRole("button", { name: /Create group/ }).click();
  await expect(page.locator("#group-details h1")).toContainText("Demo");
  const groupName = await page.locator("#group-details h1").innerText();
  await page.getByPlaceholder("their@email.com").fill(member.email);
  await page.getByRole("button", { name: "Add member" }).click();
  await expect(page.getByText(member.email)).toBeVisible();

  await page.locator("#profile").scrollIntoViewIfNeeded();
  await page.getByLabel("UPI ID").fill(`receiver${stamp.slice(0, 8)}@bank`);
  await page.getByRole("button", { name: "Save", exact: true }).click();

  const description = page.getByRole("textbox", { name: "WHAT WAS IT?" });
  const amount = page.locator('input[name="amount"]');
  await description.fill("Equal demo meal"); await amount.fill("101.01");
  await page.getByRole("button", { name: "Add expense" }).click();
  await expect(page.locator("#expenses").getByText("Equal demo meal", { exact: true })).toBeVisible();

  await page.locator('select[name="splitType"]').selectOption("exact");
  await description.fill("Exact demo bill"); await amount.fill("100.00");
  await page.getByLabel("Demo Owner share amount in rupees").fill("60.00");
  await page.getByLabel("Demo Member share amount in rupees").fill("40.00");
  await page.getByRole("button", { name: "Add expense" }).click();
  await expect(page.locator("#expenses").getByText("Exact demo bill", { exact: true })).toBeVisible();

  await page.locator('select[name="splitType"]').selectOption("percentage");
  await description.fill("Percent demo bill"); await amount.fill("99.99");
  await page.getByLabel("Demo Owner share percentage").fill("25.00");
  await page.getByLabel("Demo Member share percentage").fill("75.00");
  await page.getByRole("button", { name: "Add expense" }).click();
  await expect(page.locator("#expenses").getByText("Percent demo bill", { exact: true })).toBeVisible();

  await page.locator('select[aria-label="Expense template"]').selectOption({ label: "Groceries" });
  await amount.fill("80.00");
  await page.getByRole("button", { name: "Add expense" }).click();
  await expect(page.getByText("Shared groceries").first()).toBeVisible();

  const exactRow = page.locator(".expense-row").filter({ hasText: "Exact demo bill" });
  await exactRow.getByRole("button", { name: "Edit" }).click();
  if (browserName === "chromium") await page.screenshot({ path: "docs/screenshots/expense-edit.png", fullPage: true });
  await amount.fill("120.00");
  await page.getByLabel("Demo Owner share amount in rupees").fill("72.00");
  await page.getByLabel("Demo Member share amount in rupees").fill("48.00");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator(".expense-row").filter({ hasText: "120.00" })).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await page.locator(".expense-row").filter({ hasText: "Shared groceries" }).getByRole("button", { name: "Remove" }).click();
  await expect(page.locator(".expense-row").filter({ hasText: "Groceries" })).toHaveCount(0);

  await expect(page.locator("#settle-up h2")).toHaveText("Settle up");
  await mkdir("docs/screenshots", { recursive: true });
  await page.evaluate(() => window.scrollTo(0, 0));
  if (browserName === "chromium") {
    const dashboardA11y = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(dashboardA11y.violations, JSON.stringify(dashboardA11y.violations, null, 2)).toEqual([]);
    await page.screenshot({ path: "docs/screenshots/demo-dashboard.png", fullPage: true });
    await page.getByRole("link", { name: "Analytics" }).click();
    await expect(page.locator("#analytics h2")).toHaveText("Analytics");
    await page.screenshot({ path: "docs/screenshots/ux-analytics.png", fullPage: true });
    await page.getByRole("link", { name: "Activity" }).click();
    await expect(page.locator("#activity h2")).toHaveText("Activity");
    await page.screenshot({ path: "docs/screenshots/ux-activity.png", fullPage: true });
    await page.evaluate(() => window.scrollTo(0, 0));
  }
  for (const viewport of [{ width: 360, height: 800 }, { width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1024, height: 900 }, { width: 1440, height: 1000 }]) {
    await page.setViewportSize(viewport);
    await expect(page.locator("body")).toHaveJSProperty("scrollWidth", await page.evaluate(() => document.documentElement.clientWidth));
  }

  await page.getByRole("button", { name: "Sign out" }).last().click();
  await page.getByLabel("EMAIL ADDRESS").fill(member.email);
  await page.getByLabel("PASSWORD").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("#expenses").getByText("Exact demo bill", { exact: true })).toBeVisible();
  const requestButton = page.getByRole("button", { name: "Request settle-up" }).first();
  await expect(requestButton).toBeVisible();
  await requestButton.click();
  await expect(page.getByText("Awaiting confirmation")).toBeVisible();
  await page.getByRole("button", { name: "Show payment QR" }).click();
  await expect(page.getByRole("img", { name: "UPI payment QR code" })).toBeVisible();
  await expect(page.getByText("Opening a payment app does not confirm this payment.")).toBeVisible();
  if (browserName === "chromium") {
    const paymentA11y = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(paymentA11y.violations, JSON.stringify(paymentA11y.violations, null, 2)).toEqual([]);
    await page.screenshot({ path: "docs/screenshots/settlement-qr.png", fullPage: true });
  }
  await page.getByRole("button", { name: "Cancel request" }).click();
  await expect(page.getByText("Settlement request cancelled.")).toBeVisible();
  await page.getByRole("button", { name: "Request settle-up" }).click();
  await expect(page.getByText("Awaiting confirmation")).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).last().click();
  await page.getByLabel("EMAIL ADDRESS").fill(owner.email);
  await page.getByLabel("PASSWORD").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("button", { name: "Confirm", exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Confirm", exact: false }).click();
  await expect(page.getByText("Payment confirmed.")).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).last().click();
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  expect(groupName).toContain("Demo");
  expect(testInfo.project.name).toBe(browserName);
});

test("authentication screen renders without horizontal overflow at phone, tablet, and desktop widths", async ({ page, browserName }) => {
  await page.goto("/");
  const initialFocus = await page.evaluate(() => document.activeElement?.tagName);
  expect(initialFocus).toBe("BODY");
  let emailFocused = false;
  for (let tab = 0; tab < 6 && !emailFocused; tab++) {
    await page.keyboard.press("Tab");
    emailFocused = await page.getByLabel("EMAIL ADDRESS").evaluate((el) => el === document.activeElement);
  }
  expect(emailFocused).toBe(true);
  await expect(page.getByLabel("EMAIL ADDRESS")).toBeFocused();
  const focusStyle = await page.getByLabel("EMAIL ADDRESS").evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(focusStyle).not.toBe("none");
  if (browserName === "chromium") {
    await mkdir("docs/screenshots", { recursive: true });
    await page.screenshot({ path: "docs/screenshots/auth-login.png", fullPage: true });
  }
  const loginA11y = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(loginA11y.violations, JSON.stringify(loginA11y.violations, null, 2)).toEqual([]);
  await page.getByRole("button", { name: "Create an account" }).click();
  if (browserName === "chromium") await page.screenshot({ path: "docs/screenshots/auth-register.png", fullPage: true });
  const registerA11y = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(registerA11y.violations, JSON.stringify(registerA11y.violations, null, 2)).toEqual([]);
  await page.getByRole("button", { name: "Sign in" }).click();
  for (const viewport of [{ width: 390, height: 844 }, { width: 820, height: 1180 }, { width: 1440, height: 1000 }]) {
    await page.setViewportSize(viewport);
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
    const dimensions = await page.evaluate(() => ({ body: document.body.scrollWidth, viewport: document.documentElement.clientWidth }));
    expect(dimensions.body).toBeLessThanOrEqual(dimensions.viewport);
  }
  await page.getByRole("button", { name: "Forgot password?" }).click();
  await expect(page.getByRole("heading", { name: "Reset your password." })).toBeVisible();
  await expect(page.getByLabel("EMAIL ADDRESS")).toBeVisible();
  if (browserName === "chromium") {
    await mkdir("docs/screenshots", { recursive: true });
    await page.screenshot({ path: "docs/screenshots/password-recovery-request.png", fullPage: true });
  }
  await page.getByLabel("EMAIL ADDRESS").fill(`recovery-${randomUUID()}@example.test`);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("status")).toContainText("If an account exists");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByLabel("EMAIL ADDRESS").fill(`missing-${randomUUID()}@example.test`);
  await page.getByLabel("PASSWORD").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  const errorA11y = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(errorA11y.violations, JSON.stringify(errorA11y.violations, null, 2)).toEqual([]);
  await page.goto(`/reset-password/${"a".repeat(64)}`);
  await expect(page.getByRole("heading", { name: "Choose a new password." })).toBeVisible();
  await expect(page.getByLabel("PASSWORD")).toHaveAttribute("aria-describedby", "password-requirement");
  await expect(page.getByLabel("PASSWORD")).toHaveAttribute("minlength", "10");
  await expect(page.getByLabel("PASSWORD")).toHaveAttribute("autocomplete", "new-password");
  if (browserName === "chromium") await page.screenshot({ path: "docs/screenshots/password-reset.png", fullPage: true });
  const resetA11y = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(resetA11y.violations, JSON.stringify(resetA11y.violations, null, 2)).toEqual([]);
});

test("PWA manifest, icons, and network-only financial API handling are available", async ({ page, request }) => {
  await page.goto("/");
  const manifestResponse = await request.get("/manifest.webmanifest");
  expect(manifestResponse.ok()).toBeTruthy();
  const manifest = await manifestResponse.json();
  expect(manifest.display).toBe("standalone");
  expect(manifest.icons.map((icon) => icon.sizes)).toEqual(["192x192", "512x512"]);
  for (const icon of manifest.icons) expect((await request.get(icon.src)).ok()).toBeTruthy();
  const registration = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.register("/service-worker.js");
    await navigator.serviceWorker.ready;
    await pageWaitForController();
    await fetch("/api/health");
    const cacheNames = await caches.keys();
    const cachedRequests = (await Promise.all(cacheNames.map(async (name) => (await caches.open(name)).keys()))).flat().map((request) => request.url);
    return { controlled: Boolean(navigator.serviceWorker.controller), cacheNames, cachedRequests };
    function pageWaitForController() { return navigator.serviceWorker.controller ? Promise.resolve() : new Promise((resolve) => navigator.serviceWorker.addEventListener("controllerchange", resolve, { once: true })); }
  });
  expect(registration.controlled).toBeTruthy();
  expect(registration.cacheNames.length).toBeGreaterThan(0);
  expect(registration.cachedRequests.every((url) => !new URL(url).pathname.startsWith("/api/"))).toBeTruthy();
});
