const { activeText } = require("./active-text.cjs");
// Saved People UI + storage/API boundaries. All external requests intercepted or blocked.
const { chromium, expect } = require("@playwright/test");
const assert = require("node:assert/strict");
const path = require("node:path");
const {
  queueContacts,
  serveContactPickerFixture,
} = require("./contact-picker-fixture.cjs");

const contact = (name, email, phone) => ({
  name,
  emails: email ? [email] : [],
  phones: phone ? [phone] : [],
});

async function checkContactReplacement(page, first, second) {
  const button = (name) => page.getByRole("button", { name, exact: true });
  const heading = page.getByRole("heading", { name: "Possible match" });
  const useFirst = button(`Use saved person, ${first.name}, ${first.email}`);
  const useSecond = button(`Use saved person, ${second.name}, ${second.email}`);
  const picker = button("Choose another contact");
  const draftName = page.getByLabel("Person name", { exact: true });
  const email = page.getByLabel("Email · optional", { exact: true });
  const phone = page.getByLabel("Phone · optional", { exact: true });
  const unsaved = contact(second.name, "different@example.com");
  await queueContacts(
    page,
    contact("First import", first.email.toUpperCase(), "+15550000001"),
    null,
    contact("Second import", second.email, "+15550000002"),
    null,
    unsaved,
    contact("Second import", second.email),
  );
  await button("Choose phone contact").click();
  await expect(heading).toBeVisible();
  await expect(useFirst).toBeVisible();
  await expect(button("Save person")).toHaveCount(0);
  await expect(button("Use custom entry instead")).toHaveCount(0);
  await picker.click();
  await expect(
    activeText(page, "No replacement contact selected."),
  ).toBeVisible();
  await expect(useFirst).toBeVisible();
  await picker.click();
  await expect(useSecond).toBeVisible();
  await expect(useFirst).toHaveCount(0);
  await expect(button("Save person")).toHaveCount(0);
  await button("Add separately").click();
  await expect(email).toHaveValue(second.email);
  await expect(phone).toHaveValue("+15550000002");
  await draftName.fill("Edited second contact");
  await email.fill("edited@example.com");
  await phone.fill("");
  await picker.click();
  await expect(
    activeText(page, "No replacement contact selected."),
  ).toBeVisible();
  await expect(draftName).toHaveValue("Edited second contact");
  await expect(email).toHaveValue("edited@example.com");
  await expect(phone).toHaveValue("");
  await picker.click();
  await expect(draftName).toHaveValue(unsaved.name);
  await expect(heading).toHaveCount(0);
  await expect(useSecond).toHaveCount(0);
  await expect(email).toHaveValue(unsaved.emails[0]);
  await expect(phone).toHaveValue("");
  await expect(button("Save person")).toBeEnabled();
  await picker.click();
  await expect(useSecond).toBeVisible();
  await expect(button("Save person")).toHaveCount(0);
  await useSecond.click();
  await expect(page.getByRole("dialog")).toBeHidden();
}
const offlineURL = process.env.PEOPLE_OFFLINE_URL || "http://localhost:8095",
  accountURL = process.env.PEOPLE_ACCOUNT_URL || "http://localhost:8096";
const screenshots = process.env.PEOPLE_SCREENSHOTS || "/tmp";
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
    args: ["--no-sandbox"],
    headless: true,
  });
  const page = await browser.newPage({ viewport: { width: 430, height: 932 } }),
    external = [],
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", (route) => {
    if (new URL(route.request().url()).origin === new URL(offlineURL).origin)
      return route.continue();
    external.push(route.request().url());
    return route.abort();
  });
  await page.route(
    new URL("/**/__common-*.js", offlineURL).href,
    serveContactPickerFixture,
  );
  const legacy = {
    version: 1,
    records: [
      {
        id: "old",
        name: "Sam",
        direction: "lent",
        amountMinor: 10000,
        date: "2020-02-29",
        note: "Legacy loan",
        payments: [],
      },
    ],
    vaults: [
      {
        id: "old-vault",
        title: "Legacy archive",
        kind: "temporary",
        archived: true,
        events: [],
      },
    ],
  };
  await page.addInitScript((data) => {
    if (!sessionStorage.getItem("seed")) {
      localStorage.setItem("betweenus.mode.v1", "offline");
      localStorage.setItem("betweenus.offline-ledger.v1", JSON.stringify(data));
      sessionStorage.setItem("seed", "1");
    }
  }, legacy);
  const tab = async (name) => {
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    await page.getByRole("tab", { name, exact: true }).click();
  };
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.goto(offlineURL);
  await expect(page.getByLabel("Offline receivable")).toHaveText("—");
  await expect(
    activeText(page, "Incomplete total · Rate needed for AED"),
  ).toBeVisible();
  await expect(activeText(page, "AED 100.00", { exact: true })).toBeVisible();
  assert.equal(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("betweenus.offline-ledger.v1")).version,
    ),
    1,
    "loading legacy does not eagerly rewrite",
  );
  await tab("People");
  await button("+ Add person").click();
  await button("Choose phone contact").click();
  await activeText(
    page,
    /Phone Contacts.*unavailable|Phone contact selection.*available|custom entry/i,
  )
    .first()
    .waitFor();
  await page.getByLabel("Person name", { exact: true }).fill("Sam");
  await page
    .getByLabel("Email · optional", { exact: true })
    .fill("SAM@example.com");
  await page.evaluate(() => {
    window.__setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "betweenus.offline-ledger.v1") throw Error("Device full");
      return window.__setItem.call(this, key, value);
    };
  });
  await button("Save person").click();
  await activeText(page, /Not saved:/)
    .first()
    .waitFor();
  assert.equal(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("betweenus.offline-ledger.v1")).version,
    ),
    1,
  );
  await page.evaluate(() => (Storage.prototype.setItem = window.__setItem));
  await button("Save person").click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await expect(button("+ Add person")).toBeVisible();
  await button("Open saved person Sam, sam@example.com").click();
  await expect(
    page.getByLabel("Email · optional", { exact: true }),
  ).toHaveValue("sam@example.com");
  await page.getByLabel("Person name", { exact: true }).fill("Unsaved name");
  await button("Debts and records").click();
  await button("Add debt for this person").click();
  await expect(page.getByLabel("Person's name", { exact: true })).toHaveValue(
    "Sam",
  );
  await page.getByLabel("Amount · USD", { exact: true }).fill("10");
  await button("Date and note").click();
  await page
    .getByLabel("Note · optional", { exact: true })
    .fill("Explicitly linked loan");
  await button("Save personal record").click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await activeText(page, "Explicitly linked loan", { exact: true }).click();
  await button("Record repayment").click();
  await page.getByLabel("Payment amount · USD", { exact: true }).fill("5");
  await button("Save payment").click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await button("Back to person").click();
  await expect(page.getByLabel("Person name", { exact: true })).toHaveValue(
    "Unsaved name",
  );
  await expect(button("Add debt for this person")).toBeVisible();
  await activeText(page, "Owed to you · USD 5.00", { exact: true }).waitFor();
  await button("Back to People").click();
  await button("+ Add person").click();
  await page.getByLabel("Person name", { exact: true }).fill("Sam");
  await button("Save person").click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await button("Open saved person Sam").click();
  await button("Debts and records").click();
  await activeText(page, "Owed to you · USD 0.00", { exact: true }).waitFor();
  await button("Back to People").click();
  await expect(button("+ Add person")).toBeVisible();
  for (const width of [320, 430]) {
    await page.setViewportSize({ width, height: 932 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.screenshot({
      path: path.join(screenshots, `betweenus-saved-people-${width}.png`),
      fullPage: false,
    });
  }
  await page.reload();
  const disk = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("betweenus.offline-ledger.v1")),
  );
  assert.equal(disk.version, 4);
  assert.equal(disk.people.length, 2);
  assert.notEqual(disk.people[0].id, disk.people[1].id);
  assert.deepEqual(
    disk.records.find((r) => r.id === "old"),
    { ...legacy.records[0], currency: "AED" },
  );
  assert.equal(disk.records.filter((r) => r.personId).length, 1);
  assert.equal(disk.vaults[0].archived, true);
  for (const width of [320, 430]) {
    await page.setViewportSize({ width, height: 932 });
    const first = { name: "Sam", email: "sam@example.com" };
    const second = { name: "Saved Riley", email: "riley@example.com" };
    if (width === 320) {
      await tab("People");
      await button("+ Add person").click();
      await page.getByLabel("Person name", { exact: true }).fill(second.name);
      await page
        .getByLabel("Email · optional", { exact: true })
        .fill(second.email);
      await button("Save person").click();
      await expect(page.getByRole("dialog")).toBeHidden();
    } else {
      await button("Back to People").click();
    }
    await button("+ Add person").click();
    const before = await page.evaluate(() =>
      localStorage.getItem("betweenus.offline-ledger.v1"),
    );
    await checkContactReplacement(page, first, second);
    await expect(
      page.getByLabel("Email · optional", { exact: true }),
    ).toHaveValue(second.email);
    assert.equal(
      await page.evaluate(() =>
        localStorage.getItem("betweenus.offline-ledger.v1"),
      ),
      before,
    );
  }
  await button("Back to People").click();
  await button("+ Add person").click();
  const unmatched = {
    name: "Unmatched replacement",
    emails: [],
    phones: ["+12025550147", "0012025550148"],
  };
  const email = page.getByLabel("Email · optional", { exact: true });
  const phone = page.getByLabel("Phone · optional", { exact: true });
  await queueContacts(
    page,
    contact("First import", "sam@example.com"),
    unmatched,
  );
  await button("Choose phone contact").click();
  await expect(button("Use saved person, Sam, sam@example.com")).toBeVisible();
  await button("Choose another contact").click();
  await expect(email).toHaveValue("");
  await expect(phone).toHaveValue(unmatched.phones[0]);
  await button(`Use ${unmatched.phones[1]}`).click();
  await expect(phone).toHaveValue(unmatched.phones[1]);
  await email.fill("bad-email");
  await button("Save person").click();
  await expect(
    activeText(page, "Enter a valid email, or leave it blank."),
  ).toBeVisible();
  await expect(email).toHaveValue("bad-email");
  await expect(phone).toHaveValue(unmatched.phones[1]);
  await email.fill("written@example.com");
  await phone.fill("invalid");
  await button("Save person").click();
  await expect(
    activeText(
      page,
      "Enter a phone number up to 40 characters, or leave it blank.",
    ),
  ).toBeVisible();
  await expect(email).toHaveValue("written@example.com");
  await expect(phone).toHaveValue("invalid");
  await phone.fill("+12025550149");
  await button("Save person").click();
  await expect(page.getByRole("dialog")).toBeHidden();
  const savedReplacement = await page.evaluate(
    () =>
      JSON.parse(localStorage.getItem("betweenus.offline-ledger.v1")).people,
  );
  assert.equal(savedReplacement.length, 4);
  assert.equal(
    savedReplacement.filter((item) => item.email === "sam@example.com").length,
    1,
  );
  const {
    name,
    source,
    phone: savedPhone,
    email: savedEmail,
  } = savedReplacement.find((item) => item.name === unmatched.name);
  assert.deepEqual(
    { name, source, phone: savedPhone, email: savedEmail },
    {
      name: unmatched.name,
      source: "contact",
      phone: "+12025550149",
      email: "written@example.com",
    },
  );
  assert.deepEqual(external, []);
  const account = await browser.newPage({
    viewport: { width: 430, height: 932 },
  });
  await account.route(
    new URL("/**/__common-*.js", accountURL).href,
    serveContactPickerFixture,
  );
  account.on("pageerror", (e) => errors.push(e.message));
  const owner = "11111111-1111-4111-8111-111111111111",
    other = "22222222-2222-4222-8222-222222222222";
  const jwt = (id) =>
    [
      Buffer.from('{"alg":"HS256"}').toString("base64url"),
      Buffer.from(
        JSON.stringify({ sub: id, exp: Math.floor(Date.now() / 1000) + 3600 }),
      ).toString("base64url"),
      "sig",
    ].join(".");
  const session = (email) => ({
    access_token: jwt(email.startsWith("alice") ? owner : other),
    refresh_token: "mock-refresh",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    token_type: "bearer",
    user: {
      id: email.startsWith("alice") ? owner : other,
      email,
      aud: "authenticated",
      role: "authenticated",
      app_metadata: {},
      user_metadata: {},
      created_at: "2026-01-01",
    },
  });
  await account.addInitScript((data) => {
    localStorage.setItem("betweenus.mode.v1", "account");
    if (!sessionStorage.getItem("seed")) {
      localStorage.setItem("betweenus-auth-session", JSON.stringify(data));
      sessionStorage.setItem("seed", "1");
    }
  }, session("alice@example.com"));
  const people = [];
  let heldCreate = null;
  let holdCreate = true;
  let hold = false,
    held = null,
    fail = true;
  await account.route("https://auth-test.supabase.co/auth/v1/**", (route) => {
    const url = route.request().url(),
      body = route.request().postDataJSON() || {};
    const result = url.includes("/verify") ? session(body.email) : {};
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(result),
    });
  });
  await account.route("https://api-test.invalid/v1/**", (route) => {
    const req = route.request(),
      url = req.url(),
      id = JSON.parse(
        Buffer.from(
          req.headers().authorization.split(".")[1],
          "base64url",
        ).toString(),
      ).sub;
    const json = (body, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(body),
      });
    if (url.endsWith("/me"))
      return json({
        id,
        email: id === owner ? "alice@example.com" : "bob@example.com",
      });
    if (url.endsWith("/debts")) return json({ debts: [] });
    if (url.endsWith("/currency-settings"))
      return json({ mainCurrency: "USD", rates: [] });
    if (url.endsWith("/vault-balances")) return json({ balances: [] });
    if (url.endsWith("/balances")) return json({ balances: [] });
    if (url.endsWith("/vaults") && req.method() === "GET")
      return json({ vaults: [] });
    if (url.endsWith("/people")) {
      if (req.method() === "POST") {
        const body = req.postDataJSON();
        assert.deepEqual(Object.keys(body).sort(), ["email", "name", "source"]);
        assert.equal(id, owner);
        assert.equal(
          body.email,
          holdCreate ? "borrower@example.com" : "vault-member@example.com",
        );
        const person = {
          id: holdCreate
            ? "33333333-3333-4333-8333-333333333333"
            : "44444444-4444-4444-8444-444444444444",
          ...body,
          phone: null,
          createdAt: new Date().toISOString(),
        };
        people.push(person);
        if (holdCreate) {
          heldCreate = { route, person };
          return;
        }
        return json({ person }, 201);
      }
      if (id === owner && hold) {
        held = { route, people: [...people] };
        return;
      }
      if (fail)
        return json({ error: { message: "Directory unavailable" } }, 503);
      return json({ people: id === owner ? people : [] });
    }
    throw Error("Unexpected API request " + url);
  });
  const ab = (name) => account.getByRole("button", { name, exact: true });
  const at = async (name) => {
    await account.getByRole("dialog").waitFor({ state: "hidden" });
    await account.getByRole("tab", { name, exact: true }).click();
  };
  let refreshNumber = 0;
  const refreshSameOwner = async () => {
    const next = session("alice@example.com");
    next.access_token += `refresh${++refreshNumber}`;
    await account.evaluate(async (data) => {
      const channel = new BroadcastChannel("betweenus-auth-session");
      channel.postMessage({ event: "TOKEN_REFRESHED", session: data });
      await new Promise((resolve) => setTimeout(resolve, 150));
      channel.close();
    }, next);
  };
  await account.goto(accountURL);
  await at("People");
  await activeText(account, "Directory unavailable", { exact: true }).waitFor();
  await ab("+ Add person").click();
  fail = false;
  hold = true;
  await ab("Retry saved people").click();
  await expect.poll(() => held !== null).toBe(true);
  assert.deepEqual(held.people, []);
  await account.getByLabel("Person name", { exact: true }).fill("Account Sam");
  await account
    .getByLabel("Email · optional", { exact: true })
    .fill("BORROWER@example.com");
  await refreshSameOwner();
  await expect(account.getByLabel("Person name", { exact: true })).toHaveValue(
    "Account Sam",
  );
  await expect(
    account.getByLabel("Email · optional", { exact: true }),
  ).toHaveValue("BORROWER@example.com");
  await ab("Save person").click();
  await expect.poll(() => !!heldCreate).toBe(true);
  await refreshSameOwner();
  await heldCreate.route.fulfill({
    status: 201,
    contentType: "application/json",
    body: JSON.stringify({ person: heldCreate.person }),
  });
  holdCreate = false;
  await account.getByRole("dialog").waitFor({ state: "hidden" });
  await expect(
    ab("Open saved person Account Sam, borrower@example.com"),
  ).toBeVisible();
  await expect(ab("+ Add person")).toBeDisabled();
  await at("Vaults");
  await ab("Create vault").click();
  await ab("Choose vault members").click();
  await ab("Add a person").click();
  await account.getByLabel("Person name", { exact: true }).fill("Vault Sam");
  await account
    .getByLabel("Email · optional", { exact: true })
    .fill("vault-member@example.com");
  await ab("Save person").click();
  await expect(
    account.getByRole("checkbox", { name: /Vault Sam/ }),
  ).toBeChecked();
  await account.getByLabel("Back", { exact: true }).click();
  await at("People");
  const vaultPerson = ab(
    "Open saved person Vault Sam, vault-member@example.com",
  );
  await expect(vaultPerson).toBeVisible();
  await held.route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ people: held.people }),
  });
  hold = false;
  held = null;
  // Reopen the editor after the retry finishes to check the ready directory.
  await ab("+ Add person").click();
  await expect(ab("Choose phone contact")).toBeVisible();
  await checkContactReplacement(
    account,
    { name: "Account Sam", email: "borrower@example.com" },
    { name: "Vault Sam", email: "vault-member@example.com" },
  );
  await ab("Back to People").waitFor();
  await expect(
    activeText(account, "vault-member@example.com", { exact: true }),
  ).toBeVisible();
  assert.equal(people.length, 2);
  await ab("Back to People").click();
  await account.getByRole("dialog").waitFor({ state: "hidden" });
  await expect(
    ab("Open saved person Account Sam, borrower@example.com"),
  ).toHaveCount(1);
  await expect(vaultPerson).toHaveCount(1);
  await ab("Open saved person Account Sam, borrower@example.com").click();
  await ab("Add debt for this person").click();
  await expect(
    account.getByLabel("Borrower email", { exact: true }),
  ).toHaveValue("borrower@example.com");
  await account.getByLabel("Back", { exact: true }).click();
  await account.getByRole("dialog").waitFor({ state: "hidden" });
  await at("Home");
  await ab("Add debt").click();
  await expect(
    account.getByLabel("Borrower email", { exact: true }),
  ).toHaveValue("");
  await account.getByLabel("Back", { exact: true }).click();
  await at("People");
  await expect(ab("+ Add person")).toBeVisible();
  await ab("Open saved person Account Sam, borrower@example.com").click();
  await at("People");
  await expect(ab("+ Add person")).toBeVisible();
  await account.screenshot({
    path: path.join(screenshots, "betweenus-saved-people-account.png"),
    fullPage: false,
  });
  fail = true;
  await account.reload();
  await at("People");
  await activeText(account, "Directory unavailable", { exact: true }).waitFor();
  fail = false;
  await ab("Retry saved people").click();
  await ab("Open saved person Account Sam, borrower@example.com").waitFor();
  hold = true;
  await account.reload();
  await expect.poll(() => !!held).toBe(true);
  await at("Settings");
  await ab("Sign out").click();
  await account
    .getByLabel("Email address", { exact: true })
    .fill("bob@example.com");
  await activeText(account, "Email me a code", { exact: true }).click();
  await account.getByLabel("Email code", { exact: true }).fill("123456");
  await activeText(account, "Verify & sign in", { exact: true }).click();
  await at("People");
  await held.route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ people }),
  });
  await account.waitForTimeout(150);
  assert.equal(
    await activeText(account, "Account Sam", { exact: true }).count(),
    0,
    "late prior-owner directory response is isolated",
  );
  await expect(vaultPerson).toHaveCount(0);
  assert.deepEqual(errors, []);
  console.log(
    "PASS saved People offline/account: v1migrationdurability, same-nameIDs, legacyseparation, explicitdebtlink/payment, contact fixture replacement and web fallback, failedwrite/retry, APIprivacy/ownerretry/concurrentcreate/stalesessionisolation,320/430. Nativecontactsphysicaluntested.",
  );
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
