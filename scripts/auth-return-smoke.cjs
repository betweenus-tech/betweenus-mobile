// Focused issue9 regression: fake configuration and intercepted auth only; no real email.
// Serve npm run export:auth-test output dist-auth at8092, and a production export
// with Supabase public variables unset/empty (EXPO_NO_DOTENV=1) at8093.
// Override AUTH_RETURN_URL / AUTH_CONFIG_MISSING_URL when using other ports.
const { chromium, expect } = require("@playwright/test");
const assert = require("node:assert/strict");
const authURL = process.env.AUTH_RETURN_URL || "http://localhost:8092";
const missingURL =
  process.env.AUTH_CONFIG_MISSING_URL || "http://localhost:8093";
const authOrigin = "https://auth-test.supabase.co";
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
    args: ["--no-sandbox"],
    headless: true,
  });
  const context = await browser.newContext({
    viewport: { width: 430, height: 932 },
  });
  const page = await context.newPage();
  let mockEmails = 0;
  const errors = [],
    unexpected = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", async (route) => {
    const url = route.request().url();
    if (
      new URL(url).origin === new URL(authURL).origin ||
      new URL(url).origin === new URL(missingURL).origin
    )
      return route.continue();
    if (url === `${authOrigin}/auth/v1/otp`) {
      mockEmails++;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: "{}",
      });
    }
    unexpected.push(url);
    return route.abort();
  });
  page.setDefaultTimeout(6000);
  await page.goto(authURL);
  const email = page.getByLabel("Email address", { exact: true });
  for (const width of [320, 430]) {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 932 });
    await email.fill("test@example.com");
    await page.getByText("Send code", { exact: true }).click();
    await page.getByLabel("Email code", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Use another email" }).click();
    await expect(email).toBeEditable();
    await expect(page.getByRole("tab")).toHaveCount(0);
  }
  assert.equal(mockEmails, 2);
  await page.goto(missingURL);
  await page.getByRole("heading", { name: "Sign-in unavailable" }).waitFor();
  await expect(page.getByRole("tab")).toHaveCount(0);
  await expect(page.getByText("Use offline — free")).toHaveCount(0);
  assert.deepEqual(errors, []);
  assert.deepEqual(unexpected, []);
  await browser.close();
  console.log("PASS change email and missing configuration, no bypass");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
