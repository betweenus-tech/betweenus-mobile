// Run after building the companion API. Never opens a database connection or a network API.
const { chromium, expect } = require("@playwright/test");
const assert = require("node:assert/strict");
const origin = process.env.AUTH_TEST_URL || "http://localhost:8082";
const user = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "tester@example.com",
};
const token = "mock-ledger-access";
(async () => {
  const { buildApp } = await import("../../betweenus-api/dist/app.js");
  const { MemoryStore } = await import("../../betweenus-api/dist/store.js");
  const store = new MemoryStore();
  const api = await buildApp({
    store,
    auth: async (value) => {
      assert.equal(value, token);
      return user;
    },
  });
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
    headless: true,
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      colorScheme: "dark",
    });
    page.setDefaultTimeout(8000);
    let fail = true;
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/*", async (route) => {
      const req = route.request(),
        url = new URL(req.url());
      if (url.origin === new URL(origin).origin) return route.continue();
      if (url.origin !== "https://api-test.invalid") {
        errors.push(url.origin);
        return route.abort();
      }
      if (fail && url.pathname === "/v1/ledger/commands") {
        fail = false;
        return route.fulfill({
          status: 503,
          json: { error: { message: "Server unavailable" } },
        });
      }
      const result = await api.inject({
        url: url.pathname,
        method: req.method(),
        headers: {
          authorization: req.headers().authorization,
          "content-type": "application/json",
        },
        payload: req.postData() ?? undefined,
      });
      return route.fulfill({
        status: result.statusCode,
        contentType: "application/json",
        body: result.body,
      });
    });
    await page.addInitScript(
      ({ user, token }) => {
        localStorage.setItem(
          "betweenus-auth-session",
          JSON.stringify({
            user,
            access_token: token,
            refresh_token: "mock",
            token_type: "bearer",
            expires_at: Math.floor(Date.now() / 1000) + 3600,
          }),
        );
      },
      { user, token },
    );
    const button = (name) => page.getByRole("button", { name, exact: true });
    const field = (name) => page.getByLabel(name, { exact: true });
    const checkControl = async (control, height) => {
      await expect(control).toHaveCSS("border-radius", "16px");
      const box = await control.boundingBox();
      assert.ok(box && box.height >= height, "Control meets minimum height");
    };
    await page.goto(origin);
    await button("Add personal expense").click();
    await checkControl(field("Person's name"), 52);
    await checkControl(button("I lent money"), 44);
    await checkControl(button("Save expense"), 56);
    await button("I borrowed money").click();
    await field("Person's name").fill("Sam");
    await field("Amount · USD").fill("120.50");
    const currency = page.getByRole("button", { name: /^Debt currency, USD/ });
    await currency.click();
    await field("Search currencies").fill("AED");
    await checkControl(field("Search currencies"), 52);
    await expect(page.getByRole("radio", { name: /^AED · / })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(field("Amount · USD")).toHaveValue("120.50");
    await currency.click();
    await field("Search currencies").fill("USD");
    await page.getByRole("radio", { name: /^USD · / }).click();
    await expect(field("Person's name")).toHaveValue("Sam");
    await expect(button("I borrowed money")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await button("Save expense").click();
    await page
      .getByText(/Server unavailable/)
      .first()
      .waitFor();
    await expect(field("Amount · USD")).toHaveValue("120.50");
    assert.equal((await store.ledger.get(user)).revision, 0);
    await button("Save expense").click();
    await expect(page.getByTestId("ledger-payable")).toHaveText("USD 120.50");
    await expect(page.getByTestId("ledger-payable")).toHaveAccessibleName(
      "You owe, USD 120.50",
    );
    await expect(page.getByTestId("ledger-receivable")).toHaveAccessibleName(
      "Owed to you, USD 0.00",
    );
    await page.reload();
    await expect(page.getByTestId("ledger-payable")).toHaveText("USD 120.50");
    await page.getByRole("tab", { name: "People" }).click();
    await button("Add person").click();
    await field("Person name").fill("Someone");
    await button("Save person").click();
    await expect
      .poll(async () => (await store.ledger.get(user)).ledger.people.length)
      .toBe(1);
    await button("Open saved person Someone").click();
    await field("Person name").fill("Draft name");
    await button("Delete").click();
    await expect(button("Yes")).toBeVisible();
    await button("No").click();
    await expect(field("Person name")).toHaveValue("Draft name");
    await button("Back to People").click();
    await expect(button("Open saved person Someone")).toBeVisible();
    assert.equal(
      await page.evaluate(() =>
        localStorage.getItem("betweenus.offline-ledger.v1"),
      ),
      null,
    );
    async function createSpace(kind, name, members = [/^Someone/]) {
      await page.getByRole("tab", { name: "Home", exact: true }).click();
      await button("Create space").click();
      await page.getByRole("radio", { name: kind }).check();
      await button("Next").click();
      await field("Space name").fill(name);
      await button("Next").click();
      for (const member of members)
        await page.getByRole("checkbox", { name: member }).check();
      await button("Save space").click();
    }
    await createSpace("Shared Expenses", "Trip");
    await button("Add expense").click();
    await field("Expense name").fill("Train");
    await field("Total amount (USD)").fill("100.01");
    await button("Next").click();
    await page.getByRole("radio", { name: "Someone", exact: true }).check();
    await button("Next").click();
    await page
      .getByRole("radio", { name: "Proportional", exact: true })
      .check();
    await field("You share (%)").fill("25");
    await field("Someone share (%)").fill("75");
    await button("Save expense").click();
    await button("Back to space").click();
    await button("Back to Home").click();
    await expect(page.getByTestId("ledger-payable")).toHaveText("USD 145.50");
    await createSpace("Recurring Events", "Football");
    await button("Add event").click();
    await field("Event title").fill("Pitch");
    await field("Total amount (USD)").fill("50");
    await button("Next").click();
    await button("Next").click();
    await button("Save event").click();
    await button("Back to space").click();
    await button("Back to Home").click();
    await expect(page.getByTestId("ledger-receivable")).toHaveText("USD 25.00");
    await expect(page.getByTestId("ledger-receivable")).toHaveAccessibleName(
      "Owed to you, USD 25.00",
    );
    await page.getByRole("tab", { name: "Spaces" }).click();
    const trip = page.getByRole("button", { name: /Trip/ });
    const football = page.getByRole("button", { name: /Football/ });
    await expect(trip.getByText("1 expense", { exact: true })).toBeVisible();
    await expect(football.getByText("1 event", { exact: true })).toBeVisible();
    await expect(trip).toContainText("You owe · USD 25.00");
    await expect(football).toContainText("Owed to you · USD 25.00");
    await page.getByRole("tab", { name: "Settings" }).click();
    await button("Light").click();
    await expect
      .poll(async () => (await store.ledger.preferences(user)).appearance)
      .toBe("light");
    await page.reload();
    await page.getByRole("tab", { name: "Settings" }).click();
    await expect(button("Light")).toHaveAttribute("aria-pressed", "true");
    // Use contact details to select and pay a specific person even with identical names and amounts.
    await page.setViewportSize({ width: 320, height: 844 });
    await page.getByRole("tab", { name: "People" }).click();
    for (const [name, email] of [
      ["Sam", "one@example.com"],
      ["Sam", "two@example.com"],
      ["You", "other@example.com"],
    ]) {
      await button("Add person").click();
      await field("Person name").fill(name);
      await field("Email · optional").fill(email);
      await button("Save person").click();
      await expect(button(`Open saved person ${name}, ${email}`)).toBeVisible();
    }
    const directory = (await store.ledger.get(user)).ledger.people;
    const first = directory.find((p) => p.email === "one@example.com").id;
    const second = directory.find((p) => p.email === "two@example.com").id;
    const other = directory.find((p) => p.name === "You").id;
    const cost = async (title) =>
      (await store.ledger.get(user)).ledger.vaults
        .find((v) => v.title === "Coast")
        .events.find((e) => e.title === title);
    await createSpace("Shared Expenses", "Coast", [
      /two@example.com/,
      /one@example.com/,
      /other@example.com/,
    ]);
    await button("Add expense").click();
    await field("Expense name").fill("Cab");
    await field("Total amount (USD)").fill("100");
    await button("Next").click();
    await page
      .getByRole("checkbox", { name: "Sam, two@example.com" })
      .uncheck();
    await page.getByRole("checkbox", { name: "Sam, two@example.com" }).check();
    await page.getByRole("radio", { name: "Sam, one@example.com" }).check();
    await button("Next").click();
    await expect(page.getByText(/Paid by Sam, one@example.com/)).toBeVisible();
    await page.getByRole("radio", { name: "Proportional" }).check();
    await field("Sam, two@example.com share (%)").fill("40");
    await field("Sam, one@example.com share (%)").fill("30");
    await field("You, other@example.com · Saved person 1 share (%)").fill("20");
    await field("You share (%)").fill("10");
    await button("Save expense").click();
    await expect(
      button("Mark You, other@example.com · Saved person 1 paid"),
    ).toBeVisible();
    await expect(button("Mark your share paid")).toBeVisible();
    const cab = await cost("Cab");
    assert.equal(cab.payerId, first);
    assert.deepEqual(cab.shares, {
      self: 1000,
      [first]: 3000,
      [second]: 4000,
      [other]: 2000,
    });
    await button("Back to space").click();
    await button("Add expense").click();
    await field("Expense name").fill("Ferry");
    await field("Total amount (USD)").fill("90");
    await button("Next").click();
    await page.getByRole("switch", { name: "Include me" }).uncheck();
    await button("Next").click();
    await button("Save expense").click();
    const markFirst = button("Mark Sam, one@example.com paid");
    const markSecond = button("Mark Sam, two@example.com paid");
    await expect(markFirst).toBeVisible();
    await expect(
      page.getByText("Sam, one@example.com", { exact: true }).last(),
    ).toBeVisible();
    await expect(
      page.getByText("Sam, two@example.com", { exact: true }).last(),
    ).toBeVisible();
    await markSecond.click();
    await expect(markSecond).toHaveCount(0);
    await expect(markFirst).toBeVisible();
    const ferry = await cost("Ferry");
    assert.equal(ferry.payments[second][0].amountMinor, 3000);
    assert.equal(ferry.payments[first]?.length ?? 0, 0);
    await page.getByRole("tab", { name: "People" }).click();
    await button("Open saved person Sam, two@example.com").click();
    await expect(button("Delete")).toBeEnabled();
    await button("Back to People").click();
    await button("Open saved person You, other@example.com").click();
    await expect(button("Delete")).toBeDisabled();
    await expect(
      page.getByText(/Settle all amounts you owe each other/),
    ).toBeVisible();
    assert.deepEqual(errors, []);
    console.log(
      "PASS account ledger server rejection, retry, reload, People, proportional expenses, recurring events, appearance, participant identity, payment targeting and deletion eligibility",
    );
  } finally {
    await browser.close();
    await api.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
