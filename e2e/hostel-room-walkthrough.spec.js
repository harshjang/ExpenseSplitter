import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";

const password = "hostel-synthetic-pass-204";
const stamp = randomUUID().replaceAll("-", "").slice(0, 12);
const users = ["Harsh", "Aman", "Rahul", "Priya"].map((name) => ({
  name,
  email: `${name.toLowerCase()}-${stamp}@example.test`,
  password,
}));
const shot = async (page, name, browserName) => {
  if (browserName !== "chromium") return;
  await mkdir("docs/screenshots", { recursive: true });
  await page.screenshot({ path: `docs/screenshots/${name}.png`, fullPage: true });
};

async function openRegistration(page, user) {
  await page.goto("/");
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("YOUR NAME").fill(user.name);
  await page.getByLabel("EMAIL ADDRESS").fill(user.email);
  await page.getByLabel("PASSWORD").fill(user.password);
  await page.getByRole("button", { name: "Create account" }).click();
}
async function signOut(page) {
  await page.getByRole("button", { name: "Sign out" }).last().click();
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
}
async function signIn(page, user, passwordValue = user.password) {
  await page.getByLabel("EMAIL ADDRESS").fill(user.email);
  await page.getByLabel("PASSWORD").fill(passwordValue);
  await page.getByRole("button", { name: "Sign in" }).click();
}
async function addExpense(page, description, amount) {
  await page.getByRole("textbox", { name: "WHAT WAS IT?" }).fill(description);
  await page.locator('input[name="amount"]').fill(amount);
  await page.getByRole("button", { name: "Add expense" }).click();
  await expect(page.locator("#expenses").getByText(description, { exact: true })).toBeVisible();
}

test("four-user hostel group, expense and settlement journey", async ({ page, browser, browserName }) => {
  test.skip(browserName !== "chromium", "The full four-user data journey is validated in Chromium; cross-engine checks use the shared workflow and keyboard tests.");
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/");
  await shot(page, "ux-login", browserName);
  const loginA11y = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(loginA11y.violations).toEqual([]);

  // Register Harsh through the visible UI, then verify duplicate and bad-password feedback.
  await openRegistration(page, users[0]);
  await expect(page.getByRole("button", { name: "Sign out" }).last()).toBeVisible();
  await signOut(page);
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("YOUR NAME").fill("Harsh");
  await page.getByLabel("EMAIL ADDRESS").fill(users[0].email);
  await page.getByLabel("PASSWORD").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("alert")).toContainText("already exists");
  await page.getByRole("button", { name: "Sign in" }).click();
  await signIn(page, users[0], "incorrect-password-999");
  await expect(page.getByRole("alert")).toContainText("incorrect");
  await signIn(page, users[0]);
  await expect(page.getByPlaceholder("e.g. Block C flatmates")).toBeVisible();
  await shot(page, "ux-empty-workspace", browserName);

  // Keep the three members signed in on their own browser sessions so the whole journey
  // stays within the real app's IP-based authentication throttle.
  const contexts = [];
  const pages = [page];
  for (const user of users.slice(1)) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    contexts.push(context);
    const memberPage = await context.newPage();
    pages.push(memberPage);
    await openRegistration(memberPage, user);
    await expect(memberPage.getByRole("button", { name: "Sign out" }).last()).toBeVisible();
  }

  // Create exact requested group and add the three independently registered members.
  await page.getByPlaceholder("e.g. Block C flatmates").fill("Hostel Room 204");
  await page.getByRole("button", { name: /Create group/ }).click();
  await expect(page.getByRole("heading", { name: "Hostel Room 204." })).toBeVisible();
  await shot(page, "ux-group-overview", browserName);
  for (const member of users.slice(1)) {
    await page.getByPlaceholder("their@email.com").fill(member.email);
    await page.getByRole("button", { name: "Add member" }).click();
    await expect(page.getByText(member.email)).toBeVisible();
  }
  await expect(page.getByText("4 MEMBER")).toBeVisible();
  for (const memberPage of pages.slice(1)) {
    await memberPage.reload();
    await expect(memberPage.getByRole("heading", { name: "Hostel Room 204." })).toBeVisible();
  }
  await expect(pages[1].getByPlaceholder("their@email.com")).toHaveCount(0);

  // Profile/UPI is available to the receiving user and drives the payment intent.
  // Session survives refresh; group content remains private behind authentication.
  await page.reload();
  await expect(page.getByRole("heading", { name: "Hostel Room 204." })).toBeVisible();
  await signOut(page);
  const unauthenticatedGroupRead = await page.evaluate(async () => {
    const response = await fetch("/api/groups");
    return response.status;
  });
  expect(unauthenticatedGroupRead).toBe(401);
  await signIn(page, users[0]);
  await expect(page.getByRole("heading", { name: "Hostel Room 204." })).toBeVisible();

  // Exact financial scenario, with each payer entering their own expense in the UI.
  await addExpense(page, "Group Dinner", "1200.00");
  const amanPage = pages[1];
  const rahulPage = pages[2];
  const priyaPage = pages[3];
  await amanPage.reload();
  await expect(amanPage.getByRole("heading", { name: "Hostel Room 204." })).toBeVisible();
  await amanPage.locator('select[name="splitType"]').selectOption("exact");
  await amanPage.getByRole("textbox", { name: "WHAT WAS IT?" }).fill("Groceries");
  await amanPage.locator('input[name="amount"]').fill("850.00");
  for (const [name, share] of [["Harsh", "200.00"], ["Aman", "250.00"], ["Rahul", "150.00"], ["Priya", "249.00"]]) {
    await amanPage.getByLabel(`${name} share amount in rupees`).fill(share);
  }
  await amanPage.getByRole("button", { name: "Add expense" }).click();
  await expect(amanPage.getByRole("alert")).toContainText("Exact shares must sum");
  await amanPage.getByLabel("Priya share amount in rupees").fill("250.00");
  await amanPage.getByRole("button", { name: "Add expense" }).click();
  await expect(amanPage.locator(".expense-row b").filter({ hasText: "Groceries" })).toBeVisible();
  await expect(amanPage.getByRole("alert")).toHaveCount(0);
  await amanPage.evaluate(() => sessionStorage.setItem("expense-token", "expired.synthetic.token"));
  await amanPage.reload();
  await expect(amanPage.getByLabel("EMAIL ADDRESS")).toBeVisible();
  await signIn(amanPage, users[1]);
  await expect(amanPage.getByRole("heading", { name: "Hostel Room 204." })).toBeVisible();
  await rahulPage.reload();
  await expect(rahulPage.getByRole("heading", { name: "Hostel Room 204." })).toBeVisible();
  await rahulPage.locator('select[name="splitType"]').selectOption("percentage");
  await rahulPage.getByRole("textbox", { name: "WHAT WAS IT?" }).fill("Cab Ride");
  await rahulPage.locator('input[name="amount"]').fill("600.00");
  for (const [name, share] of [["Harsh", "39.99"], ["Aman", "30.00"], ["Rahul", "20.00"], ["Priya", "10.00"]]) {
    await rahulPage.getByLabel(`${name} share percentage`).fill(share);
  }
  await rahulPage.getByRole("button", { name: "Add expense" }).click();
  await expect(rahulPage.getByRole("alert")).toContainText("sum to 10000 basis points");
  await rahulPage.getByLabel("Harsh share percentage").fill("40.00");
  await rahulPage.getByRole("button", { name: "Add expense" }).click();
  await expect(rahulPage.locator("#expenses").getByText("Cab Ride", { exact: true })).toBeVisible();
  await expect(rahulPage.getByRole("alert")).toHaveCount(0);
  await expect(rahulPage.locator(".person-row").filter({ hasText: "Harsh" })).toContainText("₹460.00");
  await expect(rahulPage.locator(".person-row").filter({ hasText: "Aman" })).toContainText("₹120.00");
  await expect(rahulPage.locator(".person-row").filter({ hasText: "Rahul" })).toContainText("₹30.00");
  await expect(rahulPage.locator(".person-row").filter({ hasText: "Priya" })).toContainText("-₹610.00");
  await shot(rahulPage, "ux-financial-summary", browserName);
  const dashboardA11y = await new AxeBuilder({ page: rahulPage }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(dashboardA11y.violations).toEqual([]);
  await expect(rahulPage.getByText(/added Cab Ride/).first()).toBeVisible();

  // Templates, edit/delete, and paise rounding can be exercised without changing the three expected expenses.
  await rahulPage.locator('select[aria-label="Expense template"]').selectOption({ label: "Groceries" });
  await expect(rahulPage.getByRole("textbox", { name: "WHAT WAS IT?" })).toHaveValue("Shared groceries");
  await rahulPage.locator('input[name="amount"]').fill("80.00");
  await rahulPage.getByRole("button", { name: "Add expense" }).click();
  await expect(rahulPage.locator("#expenses").getByText("Shared groceries", { exact: true })).toBeVisible();
  const templateRow = rahulPage.locator(".expense-row").filter({ hasText: "Shared groceries" });
  await templateRow.getByRole("button", { name: "Edit" }).click();
  await rahulPage.locator('input[name="amount"]').fill("81.00");
  await rahulPage.getByRole("button", { name: "Save changes" }).click();
  await expect(rahulPage.locator(".expense-row").filter({ hasText: "81.00" })).toBeVisible();
  rahulPage.once("dialog", (dialog) => dialog.accept());
  await rahulPage.locator(".expense-row").filter({ hasText: "Shared groceries" }).getByRole("button", { name: "Remove" }).click();
  await expect(rahulPage.locator(".expense-row").filter({ hasText: "Shared groceries" })).toHaveCount(0);

  // Rounding input: 101 paise across four equal shares remains exactly 101 paise.
  await rahulPage.locator('select[name="splitType"]').selectOption("equal");
  await rahulPage.route("**/api/groups/*/expenses", async (route) => {
    if (route.request().method() === "POST") await new Promise((resolve) => setTimeout(resolve, 1200));
    await route.continue();
  });
  await rahulPage.getByRole("textbox", { name: "WHAT WAS IT?" }).fill("Rounding probe");
  await rahulPage.locator('input[name="amount"]').fill("1.01");
  const submitButton = rahulPage.getByRole("button", { name: "Add expense" });
  await submitButton.dblclick();
  await expect(rahulPage.getByRole("button", { name: "Saving…" })).toBeDisabled();
  await expect(rahulPage.getByRole("button", { name: "Add expense" })).toHaveCount(0);
  await expect(rahulPage.locator(".expense-row b").filter({ hasText: "Rounding probe" })).toHaveCount(1);
  await rahulPage.unroute("**/api/groups/*/expenses");
  await expect(rahulPage.locator(".expense-row").filter({ hasText: "Rounding probe" })).toContainText("₹0.26");
  rahulPage.once("dialog", (dialog) => dialog.accept());
  await rahulPage.locator(".expense-row").filter({ hasText: "Rounding probe" }).getByRole("button", { name: "Remove" }).click();

  // Priya requests the Rs 460 debt to Harsh; a request stays pending until Harsh confirms.
  await priyaPage.reload();
  await expect(priyaPage.getByRole("heading", { name: "Hostel Room 204." })).toBeVisible();
  await expect(priyaPage.getByRole("button", { name: "Request settle-up" }).first()).toBeVisible();
  const paymentRow = priyaPage.locator(".payment-row").filter({ hasText: "Priya" }).filter({ hasText: "Harsh" });
  await expect(paymentRow).toContainText("₹460.00");
  await priyaPage.route("**/api/groups/*/settlements", async (route) => {
    if (route.request().method() === "POST") await new Promise((resolve) => setTimeout(resolve, 1200));
    await route.continue();
  });
  const requestSettlement = paymentRow.getByRole("button", { name: "Request settle-up" });
  await requestSettlement.dblclick();
  await expect(paymentRow.getByRole("button", { name: "Sending…" })).toBeDisabled();
  await expect(priyaPage.getByText("Awaiting confirmation")).toBeVisible();
  await shot(priyaPage, "ux-settlement-pending", browserName);
  await priyaPage.unroute("**/api/groups/*/settlements");
  await page.locator("#profile").scrollIntoViewIfNeeded();
  await expect(page.getByLabel("Display name")).toHaveValue("Harsh");
  await shot(page, "ux-profile-details", browserName);
  await page.getByLabel("Display name").fill("Harsh R");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator(".user-copy b")).toHaveText("Harsh R");
  await priyaPage.getByRole("button", { name: "Show payment QR" }).click();
  await expect(priyaPage.getByRole("alert")).toContainText("has not added a UPI ID");
  await page.getByLabel("UPI ID").fill(`harsh${stamp}@bank`);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await priyaPage.getByRole("button", { name: "Show payment QR" }).click();
  await expect(priyaPage.getByRole("img", { name: "UPI payment QR code" })).toBeVisible();
  await expect(priyaPage.getByRole("alert")).toHaveCount(0);
  await expect(priyaPage.getByRole("link", { name: "Open UPI app" })).toHaveAttribute("href", new RegExp(`upi://pay\\?.*pa=harsh${stamp}%40bank.*pn=Harsh\\+R.*am=460.00`));
  await shot(priyaPage, "ux-settlement-qr", browserName);
  await priyaPage.getByRole("button", { name: "Cancel request" }).click();
  await expect(priyaPage.getByText("Settlement request cancelled.")).toBeVisible();
  await paymentRow.getByRole("button", { name: "Request settle-up" }).click();
  await expect(priyaPage.getByText("Awaiting confirmation")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: /Confirm/ })).toBeVisible();
  await page.getByRole("button", { name: /Confirm/ }).click();
  await expect(page.getByText("Payment confirmed.")).toBeVisible();
  await expect(page.locator(".person-row").filter({ hasText: "Harsh" })).toContainText("₹0.00");
  await expect(page.locator(".person-row").filter({ hasText: "Aman" })).toContainText("₹120.00");
  await expect(page.locator(".person-row").filter({ hasText: "Rahul" })).toContainText("₹30.00");
  await expect(page.locator(".person-row").filter({ hasText: "Priya" })).toContainText("-₹150.00");
  await expect(page.locator("#activity").getByText(/confirmed/).first()).toBeVisible();

  // An invited unregistered guest creates an account, then explicitly accepts a scoped link.
  await page.getByRole("button", { name: "Create 7-day invitation" }).click();
  const invitationUrl = page.getByLabel("Invitation URL");
  await expect(invitationUrl).toBeVisible();
  await expect(page.getByRole("img", { name: "Group invitation QR code" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Share on WhatsApp" })).toHaveAttribute("href", /wa\.me/);
  await shot(page, "ux-group-invitation", browserName);
  const guestContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const guestPage = await guestContext.newPage();
  const guest = { name: "Invited Guest", email: `guest-${stamp}@example.test`, password };
  await guestPage.goto(await invitationUrl.inputValue());
  await guestPage.getByRole("button", { name: "Create an account" }).click();
  await guestPage.getByLabel("YOUR NAME").fill(guest.name);
  await guestPage.getByLabel("EMAIL ADDRESS").fill(guest.email);
  await guestPage.getByLabel("PASSWORD").fill(guest.password);
  await guestPage.getByRole("button", { name: "Create account" }).click();
  await expect(guestPage.getByRole("button", { name: "Sign out" }).last()).toBeVisible();
  const inviteHref = await invitationUrl.inputValue();
  await guestPage.goto(inviteHref);
  await expect(guestPage.getByText(/Invitation to join/)).toBeVisible();
  await expect(guestPage.getByRole("button", { name: "Accept invitation" })).toBeVisible();
  await guestPage.getByRole("button", { name: "Accept invitation" }).click();
  await expect(guestPage.getByRole("heading", { name: "Hostel Room 204." })).toBeVisible();
  await guestContext.close();

  // Mobile, tablet, and desktop layout plus keyboard-friendly decimal amount input.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator("body")).toHaveJSProperty("scrollWidth", 390);
  await expect(page.locator('input[name="amount"]')).toHaveAttribute("inputmode", "decimal");
  await shot(page, "ux-mobile-dashboard", browserName);
  await page.setViewportSize({ width: 820, height: 1180 });
  await expect(page.locator("body")).toHaveJSProperty("scrollWidth", 820);
  await page.setViewportSize({ width: 1440, height: 1000 });
  for (const context of contexts) await context.close();
});

test("login keyboard order reaches email with a visible focus indicator", async ({ page }) => {
  await page.goto("/");
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe("BODY");
  let reachedEmail = false;
  for (let i = 0; i < 6 && !reachedEmail; i++) {
    await page.keyboard.press("Tab");
    reachedEmail = await page.getByLabel("EMAIL ADDRESS").evaluate((element) => element === document.activeElement);
  }
  expect(reachedEmail).toBe(true);
  const outline = await page.getByLabel("EMAIL ADDRESS").evaluate((element) => getComputedStyle(element).outlineStyle);
  expect(outline).not.toBe("none");
});



