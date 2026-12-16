const { activeText } = require("./active-text.cjs");
// All Supabase and debt API traffic is intercepted: this script sends no email.
const { chromium, expect } = require("@playwright/test");
const assert = require("node:assert/strict");
const origin = process.env.AUTH_TEST_URL || "http://localhost:8082";
const authOrigin = "https://auth-test.supabase.co";
const userA = "11111111-1111-4111-8111-111111111111",
  userB = "22222222-2222-4222-8222-222222222222";
const jwt = (id) =>
  [
    Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString(
      "base64url",
    ),
    Buffer.from(
      JSON.stringify({
        sub: id,
        exp: Math.floor(Date.now() / 1000) + 3600,
        role: "authenticated",
      }),
    ).toString("base64url"),
    "test-signature",
  ].join(".");
const session = (email) => ({
  access_token: jwt(email.startsWith("alice") ? userA : userB),
  refresh_token: "mock-refresh",
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  token_type: "bearer",
  user: {
    id: email.startsWith("alice") ? userA : userB,
    email,
    aud: "authenticated",
    role: "authenticated",
    app_metadata: {},
    user_metadata: {},
    created_at: "2026-01-01T00:00:00Z",
  },
});
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
    args: ["--no-sandbox"],
    headless: true,
  });
  const page = await browser.newPage({
    viewport: {
      width: Number(process.env.AUTH_TEST_WIDTH || 430),
      height: 932,
    },
    colorScheme: process.env.AUTH_TEST_SCHEME === "dark" ? "dark" : "light",
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let otpRequests = 0,
    refreshRequests = 0;
  let heldRoute = null;
  let heldCurrency = null;
  let holdDebts = false;
  let failLedgerRead = true;
  let failLogout = false;
  let accepted = false,
    disputed = false;
  const pending = (kind) => ({
    id: `pending-${kind}`,
    lenderId: kind === "accept" ? "carol-id" : "sam-id",
    borrowerId: userA,
    lenderEmail: kind === "accept" ? "carol@example.com" : "sam@example.com",
    borrowerEmail: "alice@example.com",
    amountMinor: kind === "accept" ? 1250 : 700,
    currency: "AED",
    description:
      kind === "accept" ? "Confirm this lunch" : "Question this taxi",
    status:
      kind === "accept"
        ? accepted
          ? "accepted"
          : "pending"
        : disputed
          ? "disputed"
          : "pending",
    createdAt: "2026-01-02",
    history:
      kind === "accept" && accepted
        ? [{ action: "accepted", createdAt: "2026-01-03" }]
        : kind === "dispute" && disputed
          ? [
              {
                action: "disputed",
                createdAt: "2026-01-03",
                reason: "We already split this.",
              },
            ]
          : [],
  });
  let consent = null;
  const authorizationId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  await page.route("**/oauth/consent?*", (route) =>
    route.fulfill({
      path: require("node:path").resolve(
        __dirname,
        "../dist-auth/oauth/consent.html",
      ),
      contentType: "text/html",
    }),
  );
  await page.route("https://client.invalid/**", (route) =>
    route.fulfill({ body: "Callback" }),
  );
  await page.route(`${authOrigin}/auth/v1/**`, async (route) => {
    const req = route.request(),
      url = req.url(),
      body = req.postDataJSON() || {};
    const json = (data, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(data),
      });
    if (url.endsWith("/oauth/authorizations/" + authorizationId))
      return json({
        authorization_id: authorizationId,
        redirect_uri: "https://client.invalid/callback",
        client: {
          id: "33333333-3333-4333-8333-333333333333",
          name: "Budget helper",
        },
        user: { id: userB, email: "bob@example.com" },
        scope: "openid email",
      });
    if (url.endsWith("/" + authorizationId + "/consent")) {
      consent = body.action;
      return json({
        redirect_url:
          "https://client.invalid/callback?state=opaque&" +
          (consent === "approve" ? "code=returned" : "error=access_denied"),
      });
    }
    if (url.includes("/otp")) {
      assert.equal(body.create_user, true);
      otpRequests++;
      return json({});
    }
    if (url.includes("/verify")) {
      if (body.token !== "123456")
        return json(
          { msg: "Token has expired or is invalid", error_code: "otp_expired" },
          403,
        );
      return json(session(body.email));
    }
    if (url.includes("/token")) {
      refreshRequests++;
      return json(session("alice@example.com"));
    }
    if (url.includes("/logout"))
      return failLogout ? json({ msg: "Network unavailable" }, 500) : json({});
    if (url.includes("/user")) return json(session("alice@example.com").user);
    throw new Error(`Unexpected auth request ${url}`);
  });
  await page.route("https://api-test.invalid/v1/**", async (route) => {
    assert.match(route.request().headers()["cache-control"] ?? "", /no-store/);
    const url = route.request().url(),
      bearer = route.request().headers().authorization || "";
    const alice =
      JSON.parse(Buffer.from(bearer.split(".")[1], "base64url").toString())
        .sub === userA;
    const json = (data) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(data),
      });
    if (url.endsWith("/pending-accept/accept")) {
      accepted = true;
      return json({ debt: pending("accept") });
    }
    if (url.endsWith("/pending-dispute/dispute")) {
      assert.equal(
        route.request().postDataJSON().reason,
        "We already split this.",
      );
      disputed = true;
      return json({ debt: pending("dispute") });
    }
    if (url.endsWith("/currency-settings")) {
      if (holdDebts && alice && !heldCurrency) {
        heldCurrency = route;
        return;
      }
      return json({ mainCurrency: alice ? "AED" : "JPY", rates: [] });
    }
    if (url.endsWith("/ledger")) {
      if (failLedgerRead) return route.fulfill({ status: 503 });
      return json({
        revision: 0,
        ledger: { version: 5, records: [], vaults: [], people: [] },
      });
    }
    if (url.endsWith("/preferences")) return json({ appearance: "system" });
    if (url.endsWith("/people")) return json({ people: [] });
    if (url.endsWith("/vaults")) return json({ vaults: [] });
    if (url.endsWith("/me"))
      return json({
        id: alice ? userA : userB,
        email: alice ? "alice@example.com" : "bob@example.com",
      });
    if (url.endsWith("/vault-balances")) return json({ balances: [] });
    if (url.endsWith("/balances"))
      return json({
        balances: [
          {
            currency: "AED",
            receivableMinor: alice ? 50000 : 0,
            payableMinor: alice && accepted ? 1250 : 0,
            netMinor: alice ? 50000 - (accepted ? 1250 : 0) : 0,
          },
        ],
      });
    if (url.endsWith("/debts")) {
      if (holdDebts && alice) {
        heldRoute = route;
        return;
      }
      return json({
        debts: alice
          ? [
              {
                id: "alice-debt",
                lenderId: userA,
                borrowerId: userB,
                lenderEmail: "alice@example.com",
                borrowerEmail: "bob@example.com",
                amountMinor: 50000,
                currency: "AED",
                description: "Alice private debt",
                status: "accepted",
                createdAt: "2026-01-01",
                history: [],
              },
              pending("accept"),
              pending("dispute"),
            ]
          : [],
      });
    }
    throw new Error(`Unexpected API request ${url}`);
  });
  page.setDefaultTimeout(7000);
  await page.addInitScript(() => {
    localStorage.setItem("betweenus.mode.v1", "offline");
    localStorage.setItem("betweenus.offline-ledger.v1", "private old record");
    localStorage.setItem("betweenus.appearance.v1", "dark");
  });
  await page.goto(origin);
  const openShared = () =>
    page.getByText("Shared requests", { exact: true }).click();
  await expect(page.getByText("Use offline — free")).toHaveCount(0);
  await expect(page.getByRole("tab")).toHaveCount(0);
  await page
    .getByLabel("Email address", { exact: true })
    .fill("Alice@example.com");
  await activeText(page, "Send code", { exact: true }).click();
  await page.getByLabel("Email code", { exact: true }).fill("000000");
  await activeText(page, "Approve", { exact: true }).click();
  await activeText(page, "Token has expired or is invalid", {
    exact: true,
  }).waitFor();
  await page.getByLabel("Email code", { exact: true }).fill("123456");
  await activeText(page, "Approve", { exact: true }).click();
  const retry = page.getByRole("button", { name: "Retry opening records" });
  await expect(retry).toBeVisible();
  await expect(page.getByText("Nothing outstanding.")).toHaveCount(0);
  failLedgerRead = false;
  await retry.click();
  await page.getByText("Nothing outstanding.").waitFor();
  await openShared();
  await activeText(page, "Alice private debt", { exact: true }).waitFor();
  await expect(page.getByTestId("shared-receivable")).toHaveAccessibleName(
    "Owed to you, AED 500.00",
  );
  await expect(page.getByTestId("shared-payable")).toHaveAccessibleName(
    "You owe, AED 0.00",
  );
  await expect(page.getByTestId("shared-net")).toHaveAccessibleName(
    "Net amount to receive, AED 500.00",
  );
  await expect(
    page.getByTestId("private-space-receivable"),
  ).toHaveAccessibleName("Owed to you, AED 0.00");
  assert.equal(otpRequests, 1);
  const tab = async (name) => {
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    await page.getByRole("tab", { name, exact: true }).click();
    await expect(page.getByRole("tab", { name, exact: true })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  };
  async function checkIndicator() {
    const selected = page.getByRole("tab", { selected: true });
    const indicator = page.getByTestId("tab-selection");
    await expect
      .poll(async () => {
        const target = await selected.boundingBox();
        const pill = await indicator.boundingBox();
        if (!target || !pill) return Infinity;
        return Math.max(
          Math.abs(pill.x - target.x),
          Math.abs(pill.width - target.width),
        );
      })
      .toBeLessThan(1);
  }
  const button = (name) => page.getByRole("button", { name, exact: true });
  await activeText(page, "2 pending", { exact: true }).click();
  await expect(page.getByRole("tab", { name: "Home" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(button("Open debt: Confirm this lunch")).toBeVisible();
  await expect(button("Open debt: Alice private debt")).toHaveCount(0);
  await button("Back to Home").click();
  await tab("People");
  await button("Open person carol@example.com").click();
  await button("Open debt: Confirm this lunch").click();
  await button("Confirm debt").waitFor();
  await tab("Home");
  await button("Open debt: Confirm this lunch").click();
  await button("Confirm debt").click();
  await expect(activeText(page, "Confirmed", { exact: true })).toBeVisible();
  await tab("People");
  await expect(activeText(page, "Debt details", { exact: true })).toHaveCount(
    0,
  );
  await button("Open person carol@example.com").click();
  await button("Open debt: Confirm this lunch").click();
  await expect(activeText(page, "Confirmed", { exact: true })).toBeVisible();
  await expect(button("Confirm debt")).toHaveCount(0);
  await button("Back").click();
  await tab("People");
  await expect(button("Back to People")).toHaveCount(0);
  await button("Open person sam@example.com").click();
  await button("Open debt: Question this taxi").click();
  await button("Report a problem").click();
  await page
    .getByLabel("Dispute reason", { exact: true })
    .fill("We already split this.");
  await button("Flag for resolution").click();
  await activeText(page, "Needs resolution", { exact: true }).waitFor();
  await button("Shared history").click();
  await activeText(page, "We already split this.", { exact: true }).waitFor();
  await tab("Home");
  await button("Back").click();
  await button("All requests").click();
  await activeText(page, "All requests", { exact: true }).waitFor();
  assert.equal(
    await activeText(page, "Debt details", { exact: true }).count(),
    0,
    "explicit all-requests shortcut clears stale person detail",
  );
  await button("Needs resolution").click();
  await button("Open debt: Question this taxi").waitFor();
  await tab("People");
  await expect(button("Open person carol@example.com")).toBeVisible();
  await expect(button("Open person sam@example.com")).toBeVisible();
  await tab("Spaces");
  await page.getByRole("heading", { name: "Spaces", exact: true }).waitFor();
  await tab("Spaces");
  await expect(button("Create space")).toBeVisible();
  await tab("Settings");
  await expect(button("Switch mode")).toHaveCount(0);
  assert.deepEqual(
    await page.evaluate(() => {
      const { ["betweenus-auth-session"]: session, ...other } = localStorage;
      return other;
    }),
    {
      "betweenus.mode.v1": "offline",
      "betweenus.offline-ledger.v1": "private old record",
      "betweenus.appearance.v1": "dark",
    },
  );
  await activeText(page, "alice@example.com", { exact: true }).waitFor();
  await checkIndicator();
  await page.screenshot({
    path: "/tmp/betweenus-tabs-account-settings.png",
    fullPage: false,
  });
  await tab("Home");
  for (const width of [320, 430]) {
    await page.setViewportSize({ width, height: 932 });
    await checkIndicator();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(width);
    await page.screenshot({
      path: `/tmp/betweenus-tabs-account-home-${width}.png`,
      fullPage: false,
    });
  }

  await page.reload();
  await openShared();
  await activeText(page, "Alice private debt", { exact: true }).waitFor();
  assert.equal(
    otpRequests,
    1,
    "reload restores persisted session without another email",
  );
  await page.evaluate(() => {
    const key = "betweenus-auth-session";
    const stored = JSON.parse(localStorage.getItem(key));
    stored.expires_at = 1;
    localStorage.setItem(key, JSON.stringify(stored));
  });
  await page.reload();
  await openShared();
  await activeText(page, "Alice private debt", { exact: true }).waitFor();
  assert.ok(refreshRequests >= 1, "expired session refreshes");
  await page.reload();
  await page.getByText("Nothing outstanding.").waitFor();
  await page.waitForLoadState("networkidle");
  holdDebts = true;
  await openShared();

  await expect
    .poll(() => heldRoute !== null && heldCurrency !== null)
    .toBe(true);

  await expect(page.getByTestId("shared-payable")).toHaveText("—");
  await expect(page.getByTestId("shared-payable")).toHaveAccessibleName(
    "You owe, unavailable",
  );
  await expect(page.getByTestId("shared-receivable")).toHaveAccessibleName(
    "Owed to you, unavailable",
  );
  await expect(page.getByTestId("shared-net")).toHaveAccessibleName(
    "Net estimate, unavailable",
  );

  // /me remains gated by the held aggregate request, but sign-out stays available.
  failLogout = true;
  await page.getByRole("tab", { name: "Settings", exact: true }).click();
  await activeText(page, "Sign out", { exact: true }).click();
  await page.getByLabel("Email address", { exact: true }).waitFor();
  await page.waitForFunction(
    () => !localStorage.getItem("betweenus-auth-session"),
  );
  await page.evaluate(async (staleSession) => {
    const channel = new BroadcastChannel("betweenus-auth-session");
    channel.postMessage({ event: "TOKEN_REFRESHED", session: staleSession });
    await new Promise((resolve) => setTimeout(resolve, 100));
    channel.close();
  }, session("alice@example.com"));
  await page.waitForTimeout(200);
  assert.equal(
    await activeText(page, "Sign out", { exact: true }).count(),
    0,
    "failed signout blocks stale refresh event",
  );
  failLogout = false;
  await page
    .getByLabel("Email address", { exact: true })
    .fill("bob@example.com");
  await activeText(page, "Send code", { exact: true }).click();
  await page.getByLabel("Email code", { exact: true }).fill("123456");
  await activeText(page, "Approve", { exact: true }).click();
  await openShared();
  await page.getByRole("tab", { name: "Settings", exact: true }).click();
  await activeText(page, "bob@example.com", { exact: true }).waitFor();
  await expect(button("Main currency, JPY Yen")).toBeVisible();
  await heldCurrency.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ mainCurrency: "RUB", rates: [] }),
  });
  await expect(button("Main currency, JPY Yen")).toBeVisible();
  await expect(button(/^Main currency, RUB/)).toHaveCount(0);
  await page.screenshot({
    path: "/tmp/betweenus-tabs-account-bob.png",
    fullPage: false,
  });
  assert.ok(heldRoute, "old account request was held");
  await heldRoute.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      debts: [
        {
          id: "leak",
          lenderId: userA,
          borrowerId: userB,
          lenderEmail: "alice@example.com",
          borrowerEmail: "bob@example.com",
          amountMinor: 99900,
          currency: "AED",
          description: "STALE ALICE RESPONSE",
          status: "accepted",
          createdAt: "2026-01-01",
          history: [],
        },
      ],
    }),
  });
  await page.waitForTimeout(250);
  await page.getByRole("tab", { name: "Home", exact: true }).click();
  assert.equal(
    await activeText(page, "STALE ALICE RESPONSE", { exact: true }).count(),
    0,
  );
  assert.equal(
    await activeText(page, "Alice private debt", { exact: true }).count(),
    0,
  );
  for (const action of ["deny", "approve"]) {
    consent = null;
    await page.goto(
      origin + "/oauth/consent?authorization_id=" + authorizationId,
    );
    await page.getByText("Connect Budget helper?", { exact: true }).waitFor();
    assert.equal(consent, null);
    await button(action === "approve" ? "Allow access" : "Deny").click();
    await page.waitForURL("https://client.invalid/callback?**");
    assert.equal(consent, action);
    assert.equal(new URL(page.url()).searchParams.get("state"), "opaque");
  }
  await page.goto(origin);
  await page.getByRole("tab", { name: "Settings", exact: true }).click();
  await activeText(page, "Sign out", { exact: true }).click();
  await page.getByLabel("Email address", { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  await page.screenshot({
    path: "/tmp/betweenus-email-signin.png",
    fullPage: true,
  });
  console.log(
    "PASS mocked account tabs: wrong OTP, pending shortcut, accepted/disputed actions and history, People and Spaces root taps, explicit all-requests navigation, honest spaces, persistence/refresh, failed sign-out and stale-account isolation. No real emails sent.",
  );
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
