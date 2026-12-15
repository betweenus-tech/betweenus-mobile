// Run against export-auth-test.cjs via a local static server. The browser sends
// no production requests and the mock assertions verify emitted money intents.
const { chromium, expect } = require("@playwright/test");
const assert = require("node:assert/strict");

const origin = process.env.AUTH_TEST_URL || "http://localhost:8082";
const id = "11111111-1111-4111-8111-111111111111";
const email = "vault-test@example.invalid";
const now = "2026-01-02T10:00:00Z";
const encode = (value) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");
const session = {
  access_token: [
    encode({ alg: "HS256", typ: "JWT" }),
    encode({ sub: id, exp: Math.floor(Date.now() / 1000) + 3600 }),
    "fixture-signature",
  ].join("."),
  refresh_token: "fixture-refresh",
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user: {
    id,
    email,
    aud: "authenticated",
    role: "authenticated",
    created_at: now,
  },
};
const member = {
  id: "morgan",
  name: "Morgan",
  source: "custom",
  phone: null,
  email: null,
  createdAt: now,
};
const balances = (receivableMinor) => ({
  currency: "USD",
  receivableMinor,
  payableMinor: 0,
  netMinor: receivableMinor,
});
const makeEvent = (
  id,
  title,
  partialPayments,
  splitMode = "equal",
  memberShare = 5000,
) => ({
  id,
  vaultId: "weekend",
  title,
  date: "2026-01-05",
  currency: "USD",
  totalMinor: 10000,
  payerId: "self",
  partialPayments,
  splitMode,
  participants: [
    {
      participantId: "self",
      name: "You",
      isSelf: true,
      shareMinor: 10000 - memberShare,
      remainingMinor: 0,
    },
    {
      participantId: member.id,
      name: member.name,
      isSelf: false,
      shareMinor: memberShare,
      remainingMinor: memberShare,
    },
  ],
  payments: [],
  balance: balances(memberShare),
  createdAt: now,
  updatedAt: now,
});

async function run() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
    headless: true,
    args: ["--no-sandbox"],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 320, height: 740 },
      colorScheme: "dark",
      isMobile: true,
      hasTouch: true,
    });
    page.setDefaultTimeout(7000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const unexpected = [];
    await page.route("**/*", (route) => {
      const url = route.request().url();
      if (new URL(url).origin === new URL(origin).origin)
        return route.continue();
      unexpected.push(url);
      return route.abort();
    });
    await page.addInitScript((fixture) => {
      if (!localStorage.getItem("betweenus.mode.v1"))
        localStorage.setItem("betweenus.mode.v1", "account");
      localStorage.setItem("betweenus-auth-session", JSON.stringify(fixture));
    }, session);
    await page.route("https://auth-test.supabase.co/auth/v1/**", (route) =>
      route.fulfill({ json: session.user }),
    );
    const events = [makeEvent("full", "Museum admission", false)];
    let archived = false;
    let settings = { mainCurrency: "USD", rates: [] };
    let rejectRate = true;
    await page.route("https://api-test.invalid/v1/**", async (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      const method = request.method();
      const json = (data, status = 200) =>
        route.fulfill({ status, json: data });
      const balance = balances(
        events.reduce((sum, event) => sum + event.balance.receivableMinor, 0),
      );
      const vault = {
        id: "weekend",
        title: "Weekend away",
        kind: "permanent",
        currency: "USD",
        archived,
        memberIds: [member.id],
        eventCount: events.length,
        balances: [balance],
      };
      if (path === "/v1/me") return json({ id, email });
      if (path === "/v1/people") return json({ people: [member] });
      if (path === "/v1/debts") return json({ debts: [] });
      if (path === "/v1/balances") return json({ balances: [] });
      if (path === "/v1/vault-balances") return json({ balances: [balance] });
      if (path === "/v1/currency-settings") {
        if (method === "PUT") {
          if (rejectRate) {
            rejectRate = false;
            return json({ error: "Fixture rate could not be saved." }, 503);
          }
          settings = request.postDataJSON();
        }
        return json(settings);
      }
      if (path === "/v1/vaults") return json({ vaults: [vault] });
      if (path === "/v1/vaults/weekend") {
        return json({
          vault,
          members: [member],
          history: [
            {
              id: "created",
              action: "created",
              personId: null,
              actorId: id,
              createdAt: now,
            },
          ],
        });
      }
      if (path === "/v1/vaults/weekend/archive") {
        archived = request.postDataJSON().archived;
        return json({ vault: { ...vault, archived } });
      }
      if (path === "/v1/vaults/weekend/events") {
        if (method === "GET") return json({ events });
        const draft = request.postDataJSON();
        assert.deepEqual(draft.participantIds, ["self", member.id]);
        assert.equal(draft.date, "2026-01-05");
        assert.equal(draft.currency, "USD");
        assert.equal(draft.totalMinor, 10000);
        assert.equal(draft.partialPayments, true);
        assert.equal(draft.splitMode, "manual");
        assert.deepEqual(draft.allocations, [
          { participantId: "self", shareMinor: 4000 },
          { participantId: member.id, shareMinor: 6000 },
        ]);
        assert.ok(draft.clientRequestId);
        const event = makeEvent("partial", draft.title, true, "manual", 6000);
        events.unshift(event);
        return json({ event }, 201);
      }
      const target = events.find((event) =>
        path.startsWith(`/v1/events/${event.id}`),
      );
      if (target) {
        if (method === "GET") return json({ event: target });
        const body = request.postDataJSON();
        assert.ok(body.clientRequestId);
        const share = target.participants[1];
        if (path.endsWith("/payments")) {
          assert.equal(body.participantId, member.id);
          assert.equal(body.amountMinor, target.partialPayments ? 2500 : 5000);
          share.remainingMinor -= body.amountMinor;
          target.payments.push({
            id: `${target.id}-payment`,
            participantId: member.id,
            amountMinor: body.amountMinor,
            createdAt: now,
          });
        } else {
          assert.equal(
            path,
            "/v1/events/partial/payments/partial-payment/undo",
          );
          const original = target.payments[0];
          share.remainingMinor += original.amountMinor;
          target.payments.push({
            ...original,
            id: "undo-partial-payment",
            amountMinor: -original.amountMinor,
            reversesId: original.id,
          });
        }
        target.balance = balances(share.remainingMinor);
        return json({ event: target });
      }
      unexpected.push(`${method} ${path}`);
      return json({ error: "Unexpected fixture request" }, 404);
    });

    const button = (name) =>
      page.getByRole("button", { name, exact: typeof name === "string" });
    const text = (value) => page.getByText(value, { exact: true });
    const field = (name) => page.getByLabel(name, { exact: true });
    const tab = (name) => page.getByRole("tab", { name, exact: true }).click();
    const dialog = page.getByRole("dialog");

    await page.goto(origin);
    await button("Create space").click();
    await expect(field("Space name")).toBeVisible();
    await button("Back").click();
    await expect(
      page.getByRole("tab", { name: "Home", exact: true }),
    ).toHaveAttribute("aria-selected", "true");
    const homePlus = await button("Add debt").boundingBox();
    await tab("Spaces");
    const vaultPlus = button("Create space");
    await expect(vaultPlus).toBeEnabled();
    assert.deepEqual(await vaultPlus.boundingBox(), homePlus);
    await vaultPlus.click();
    await field("Space name").fill("Unsaved account space");
    await tab("Settings");
    await tab("Spaces");
    await vaultPlus.click();
    await expect(field("Space name")).toHaveValue("");
    await button("Back").click();
    await button("Open Weekend away").click();
    await expect(text("Outstanding balances")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Events · 1" }),
    ).toBeVisible();
    await expect(button("Manage members")).toHaveCount(0);
    await button(/^Space members/).click();
    await expect(button("Manage members")).toBeVisible();
    await button(/^Membership history/).click();
    await expect(text("Space created")).toBeVisible();
    await button(/^Open event Museum admission/).click();
    await button("Mark Morgan paid").click();
    await expect(text("Share USD 50.00 · Paid in full")).toBeVisible();
    await expect(dialog).toHaveCount(0);

    await button("Back to space").click();
    await expect(button("Manage members")).toBeVisible();
    await expect(text("Space created")).toBeVisible();
    await button("Add event").click();
    await expect(page.getByTestId("form-page")).toBeVisible();
    await expect(dialog).toHaveCount(0);
    await field("Event title").fill("Train tickets");
    await field("Event date").fill("2026-01-05");
    await field("Total amount (USD)").fill("100");
    await page.getByRole("switch", { name: "Partial payments" }).check();
    await button("Next").click();
    await expect(page.getByRole("checkbox", { name: "Morgan" })).toBeChecked();
    await button("Back").click();
    await expect(field("Event title")).toHaveValue("Train tickets");
    await expect(field("Event date")).toHaveValue("2026-01-05");
    await button("Next").click();
    await button("Next").click();
    await page.getByRole("radio", { name: "Manual", exact: true }).click();
    await field("You share (USD)").fill("40");
    await expect(text("Remaining to allocate")).toBeVisible();
    await expect(text("USD 60.00")).toBeVisible();
    await field("Morgan share (USD)").fill("60");
    await button("Save event").click();
    await expect(dialog).toHaveCount(0);

    await button("Record payment for Morgan").click();
    await expect(dialog).toHaveCount(0);
    await field("Payment amount · USD").fill("250");
    await button("Save payment").click();
    await expect(
      text("Enter a positive amount no greater than the remaining share."),
    ).toBeVisible();
    await field("Payment amount · USD").fill("25");
    await button("Save payment").click();
    await expect(text("Remaining USD 35.00")).toBeVisible();
    await button(/^Payment history/).click();
    await button("Undo payment partial-payment").click();
    await expect(text("Remaining USD 60.00")).toBeVisible();
    await expect(text("Payment reversed · Morgan")).toBeVisible();
    await button("Back to space").click();
    await expect(button("Change space currency")).toHaveCount(0);
    await button("Archive space").click();
    await expect(button("Reactivate space")).toBeVisible();
    await expect(button("Add event")).toHaveCount(0);
    await button("Reactivate space").click();
    await expect(button("Add event")).toBeVisible();

    await tab("Settings");
    const appearance = page.getByRole("group", { name: "Appearance" });
    const system = appearance.getByRole("button", { name: "System" });
    const light = appearance.getByRole("button", { name: "Light" });
    await expect(system).toHaveAttribute("aria-pressed", "true");
    await light.click();
    await expect(light).toHaveAttribute("aria-pressed", "true");
    await expect(system).toHaveAttribute("aria-pressed", "false");
    await button("Add exchange rate").click();
    await expect(field("1 USD = how many AED?")).toHaveValue("3.6725");
    await button(/^Base currency, USD/).click();
    await field("Search currencies").fill("EUR");
    await page.getByRole("radio", { name: /^EUR/ }).click();
    await button(/^Quote currency, AED/).click();
    await field("Search currencies").fill("GBP");
    await page.getByRole("radio", { name: /^GBP/ }).click();
    await expect(page.getByTestId("form-page")).toBeVisible();
    await expect(dialog).toHaveCount(0);
    await expect(field("1 EUR = how many GBP?")).toHaveValue("");
    await field("1 EUR = how many GBP?").fill("1.15");
    await button("Save rate").click();
    await expect(
      page
        .getByRole("alert")
        .filter({ hasText: "Fixture rate could not be saved." }),
    ).toBeVisible();
    await expect(text("Fixture rate could not be saved.")).toBeVisible();
    await expect(field("1 EUR = how many GBP?")).toHaveValue("1.15");
    await button("Save rate").click();
    await expect(button("Edit EUR/GBP rate")).toBeVisible();
    assert.equal(settings.rates[0].source, "manual");
    await button("Add exchange rate").click();
    await expect(field("1 USD = how many AED?")).toHaveValue("3.6725");
    await button("Save rate").click();
    await expect(button("Edit USD/AED rate")).toBeVisible();
    assert.equal(
      settings.rates.find((rate) => rate.quoteCurrency === "AED").source,
      "suggested",
    );
    assert.deepEqual(unexpected, []);
    assert.deepEqual(errors, []);
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    );
    console.log(
      "PASS 320px mocked account web: space disclosures, guided manual draft, full/partial/undo, archive/reactivate, appearance and FX form failure/retry/peg.",
    );
  } finally {
    await browser.close();
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
