const { chromium, expect } = require("@playwright/test");
const assert = require("node:assert/strict");
const path = require("node:path");
const {
  queueContacts,
  serveContactPickerFixture,
} = require("./contact-picker-fixture.cjs");
const offlineURL = process.env.ROSTER_OFFLINE_URL || "http://localhost:8097";
const accountURL = process.env.ROSTER_ACCOUNT_URL || "http://localhost:8098";
const screenshots = process.env.ROSTER_SCREENSHOTS || "/tmp";
const stamp = "2026-11-20T12:00:00Z";
const owner = "11111111-1111-4111-8111-111111111111";
const otherOwner = "22222222-2222-4222-8222-222222222222";
const tokenFor = (sub) =>
  [
    Buffer.from('{"alg":"HS256"}').toString("base64url"),
    Buffer.from(
      JSON.stringify({ sub, exp: Math.floor(Date.now() / 1000) + 3600 }),
    ).toString("base64url"),
    "sig",
  ].join(".");
const saved = [
  "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
].map((id, index) => ({
  id,
  name: index === 2 ? "Kai" : "Sam",
  source: "custom",
  email: `person${index}@example.com`,
  phone: null,
  createdAt: stamp,
}));
const event = {
  id: "old-event",
  title: "Earlier match",
  date: "2026-11-20",
  totalMinor: 63000,
  payerId: "you",
  participants: [
    { id: "you", name: "You", isSelf: true },
    { id: "old-sam", name: "Sam", isSelf: false },
  ],
  payments: { "old-sam": [{ id: "p1", amountMinor: 500, createdAt: stamp }] },
};
async function expectPage(page, title) {
  await expect(
    page.getByRole("heading", { name: title, exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}
async function useReplacementMatch(page, button) {
  await queueContacts(
    page,
    { name: "First contact", emails: [saved[0].email], phones: [] },
    { name: "Second contact", emails: [saved[1].email], phones: [] },
  );
  await button("Add a person").click();
  await button("Choose phone contact").click();
  const first = button(`Use saved person, Sam, ${saved[0].email}`);
  const second = button(`Use saved person, Sam, ${saved[1].email}`);
  await expect(first).toBeVisible();
  await button("Choose another contact").click();
  await expect(second).toBeVisible();
  await expect(first).toHaveCount(0);
  await expect(button("Save person")).toHaveCount(0);
  await second.click();
}

async function checkEventContact(page, button) {
  await button("Add event").click();
  await page.getByLabel("Event title", { exact: true }).fill("Contact fixture");
  await page.getByLabel(/^Total amount/).fill("20");
  await button("Next").click();
  const first = page.getByRole("checkbox", { name: /person0@example.com/ });
  if (await first.isChecked()) await first.click();
  await useReplacementMatch(page, button);
  await expect(first).not.toBeChecked();
  const second = page.getByRole("checkbox", {
    name: new RegExp(saved[1].email),
  });
  if (!(await second.isVisible())) await button(/^Saved People/).click();
  await expect(second).toBeChecked();
  await button("Cancel").click();
}

async function checkDraftBack(page, button, vaultTitle) {
  await expectPage(page, "Manage members");
  const vaultTab = page.getByRole("tab", { name: "Spaces", exact: true });
  await expect(vaultTab).toBeEnabled();
  const firstMember = page.getByRole("checkbox").first();
  await expect(firstMember).toBeChecked();
  await firstMember.click();
  await button("Add a person").click();
  await expectPage(page, "Add a person");
  await expect(vaultTab).toBeEnabled();
  await page.getByLabel("Person name", { exact: true }).fill("Abandoned draft");
  await button("Back to manage members").click();
  await expectPage(page, "Manage members");
  await expect(firstMember).not.toBeChecked();
  await button("Back to space").click();
  await expectPage(page, vaultTitle);
  await expect(vaultTab).toBeEnabled();
  await button("Manage members").click();
  await expect(firstMember).toBeChecked();
  await expect(page.getByText("Abandoned draft", { exact: true })).toHaveCount(
    0,
  );
}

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
  await page.route("**/*", (route) =>
    new URL(route.request().url()).origin === new URL(offlineURL).origin
      ? route.continue()
      : (external.push(route.request().url()), route.abort()),
  );
  await page.route(
    new URL("/**/__common-*.js", offlineURL).href,
    serveContactPickerFixture,
  );
  await page.addInitScript(
    (data) => {
      localStorage.setItem("betweenus.mode.v1", "offline");
      if (!sessionStorage.getItem("seed")) {
        localStorage.setItem(
          "betweenus.offline-ledger.v1",
          JSON.stringify(data),
        );
        sessionStorage.setItem("seed", "1");
      }
    },
    {
      version: 2,
      people: saved.slice(0, 2),
      records: [],
      vaults: [
        {
          id: "old-vault",
          title: "Legacy cup",
          kind: "permanent",
          archived: false,
          events: [event],
        },
      ],
    },
  );
  const b = (name) =>
    page.getByRole("button", { name, exact: typeof name === "string" });
  const tab = async (name) => {
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    await page.getByRole("tab", { name, exact: true }).click();
  };
  const check = (index) => page.getByRole("checkbox").nth(index);
  await page.goto(offlineURL);
  await tab("Spaces");
  await b("Create space").click();
  await page
    .getByRole("radio", { name: "Recurring Events", exact: true })
    .click();
  await b("Next").click();
  await page.getByLabel("Space name", { exact: true }).fill("Friday football");
  await b("Next").click();
  await check(0).click();
  await check(1).click();
  await expect(check(0)).toBeChecked();
  await expect(check(1)).toBeChecked();
  await b("Add a person").click();
  await page.getByText(/Saving this person keeps them in People/).waitFor();
  await queueContacts(page, {
    name: "Kai",
    emails: ["kai@example.com"],
    phones: ["+12025550147"],
  });
  await b("Choose phone contact").click();
  const email = page.getByLabel("Email · optional", { exact: true });
  const phone = page.getByLabel("Phone · optional", { exact: true });
  await expect(email).toHaveValue("kai@example.com");
  await expect(phone).toHaveValue("+12025550147");
  await email.fill("");
  await phone.fill("");
  await b("Save person").click();
  await b("Save space").waitFor();
  await expect(check(2)).toBeChecked();
  await b("Save space").click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page.getByText("Space members · 3", { exact: true }).waitFor();
  await page.getByRole("button", { name: /^Space members ·/ }).click();
  await b("Manage members").click();
  await checkDraftBack(page, b, "Friday football");
  await check(0).click();
  await b("Save members").click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page.getByText("Space members · 2", { exact: true }).waitFor();
  await page.reload();
  const imported = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("betweenus.offline-ledger.v1")).people.find(
      (person) => person.name === "Kai" && person.source === "contact",
    ),
  );
  assert.equal(imported.email, null);
  assert.equal(imported.phone, null);
  await tab("Spaces");
  await page.getByText("Friday football", { exact: true }).click();
  await page.getByText("Space members · 2", { exact: true }).waitFor();
  for (const width of [320, 430]) {
    await page.setViewportSize({ width, height: 932 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.screenshot({
      path: path.join(screenshots, `betweenus-roster-offline-${width}.png`),
      fullPage: false,
    });
  }
  await tab("Spaces");
  await page.getByText("Legacy cup", { exact: true }).click();
  await page.getByRole("button", { name: /^Space members ·/ }).click();
  await page.getByText(/This earlier space has no roster/).waitFor();
  await b("Manage members").click();
  await check(0).click();
  await page.evaluate(() => {
    window.__setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "betweenus.offline-ledger.v1" && window.failStorage)
        throw Error("Device full");
      return window.__setItem.call(this, key, value);
    };
    window.failStorage = true;
  });
  await b("Add a person").click();
  await expectPage(page, "Add a person");
  const draftName = page.getByLabel("Person name", { exact: true });
  await draftName.fill("New offline member");
  await b("Save person").click();
  await page
    .getByRole("alert")
    .filter({ hasText: /Not saved:.*Device full/ })
    .waitFor();
  await expectPage(page, "Add a person");
  await expect(draftName).toHaveValue("New offline member");
  await page.evaluate(() => (window.failStorage = false));
  await b("Save person").click();
  await expectPage(page, "Manage members");
  await expect(check(0)).toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: /^New offline member,/ }),
  ).toBeChecked();
  await page.evaluate(() => (window.failStorage = true));
  await b("Save members").click();
  await page
    .getByRole("alert")
    .filter({ hasText: /Not saved:.*Device full/ })
    .waitFor();
  assert.equal(
    await page.evaluate(
      () =>
        JSON.parse(
          localStorage.getItem("betweenus.offline-ledger.v1"),
        ).vaults.find((v) => v.id === "old-vault").memberIds,
    ),
    undefined,
  );
  await page.evaluate(() => {
    Storage.prototype.setItem = window.__setItem;
  });
  await b("Save members").click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  const disk = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("betweenus.offline-ledger.v1")),
  );
  assert.deepEqual(disk.vaults.find((v) => v.id === "old-vault").events, [
    { ...event, currency: "AED" },
  ]);
  assert.equal(disk.people.length, 4);
  const createdMember = disk.people.find(
    (p) => p.name === "New offline member",
  );
  assert.deepEqual(disk.vaults.find((v) => v.id === "old-vault").memberIds, [
    saved[0].id,
    createdMember.id,
  ]);
  assert.equal(
    disk.vaults.find((v) => v.title === "Friday football").memberIds.length,
    2,
  );
  await b("Manage members").click();
  const pageFirst = page.getByRole("checkbox", { name: /person0@example.com/ });
  await expect(pageFirst).toBeChecked();
  await pageFirst.click();
  await useReplacementMatch(page, b);
  await expectPage(page, "Manage members");
  await expect(pageFirst).not.toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: /person1@example.com/ }),
  ).toBeChecked();
  await b("Back to space").click();
  await checkEventContact(page, b);
  assert.deepEqual(external, []);
  const account = await browser.newPage({
    viewport: { width: 430, height: 932 },
  });
  account.on("pageerror", (e) => errors.push(e.message));
  const otherToken = tokenFor(otherOwner);
  const session = {
    access_token: tokenFor(owner),
    refresh_token: "mock",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    token_type: "bearer",
    user: {
      id: owner,
      email: "owner@example.com",
      aud: "authenticated",
      role: "authenticated",
      app_metadata: {},
      user_metadata: {},
      created_at: stamp,
    },
  };
  await account.addInitScript((data) => {
    localStorage.setItem("betweenus.mode.v1", "account");
    localStorage.setItem("betweenus-auth-session", JSON.stringify(data));
  }, session);
  const createdPeople = [];
  let vaults = [],
    history = [],
    failPerson = true,
    personWrites = 0,
    failAdd = true,
    addCalls = 0,
    holdPath,
    heldRead;
  const detail = (vault) => ({
    vault,
    members: [...saved, ...createdPeople].filter((p) =>
      vault.memberIds.includes(p.id),
    ),
    history,
  });
  await account.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === new URL(accountURL).origin) return route.continue();
    if (url.origin === "https://auth-test.supabase.co")
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: "{}",
      });
    if (url.origin !== "https://api-test.invalid")
      throw Error("Unexpected external " + url);
    const req = route.request(),
      path = url.pathname,
      json = (body, status = 200) =>
        route.fulfill({
          status,
          contentType: "application/json",
          body: JSON.stringify(body),
        });
    const read = (body) => {
      if (path !== holdPath) return json(body);
      holdPath = undefined;
      const snapshot = JSON.parse(JSON.stringify(body));
      heldRead = { request: req, release: () => json(snapshot) };
    };
    const secondAccount =
      req.headers().authorization === `Bearer ${otherToken}`;
    if (path.endsWith("/me"))
      return json(
        secondAccount
          ? { id: otherOwner, email: "other@example.com" }
          : { id: owner, email: "owner@example.com" },
      );
    if (path.endsWith("/currency-settings"))
      return json({ mainCurrency: "USD", rates: [] });
    if (path.endsWith("/debts")) return json({ debts: [] });
    if (path.endsWith("/vault-balances")) return json({ balances: [] });
    if (path.endsWith("/events")) return json({ events: [] });
    if (path.endsWith("/balances")) return json({ balances: [] });
    if (path.endsWith("/people")) {
      if (req.method() === "GET")
        return json({ people: [...saved, ...createdPeople] });
      personWrites++;
      if (failPerson)
        return json({ error: { message: "Temporary person failure" } }, 503);
      const person = {
        id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
        ...req.postDataJSON(),
        email: null,
        phone: null,
        createdAt: stamp,
      };
      createdPeople.push(person);
      return json({ person }, 201);
    }
    if (path === "/v1/vaults" && req.method() === "GET") {
      return read({ vaults: secondAccount ? [] : vaults });
    }
    if (path === "/v1/vaults" && req.method() === "POST") {
      const input = req.postDataJSON();
      assert.deepEqual(Object.keys(input).sort(), [
        "currency",
        "kind",
        "memberIds",
        "title",
      ]);
      assert.equal(input.title, "Account football");
      const vault = {
        id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
        ...input,
        archived: false,
        createdAt: stamp,
        updatedAt: stamp,
      };
      vaults.push(vault);
      history = [
        {
          id: "h0",
          action: "created",
          personId: null,
          actorId: owner,
          createdAt: stamp,
        },
      ];
      return json(detail(vault), 201);
    }
    const vault = vaults[0];
    if (path === `/v1/vaults/${vault?.id}`) {
      return read(detail(vault));
    }
    if (path.includes("/members")) {
      const { personId } = req.postDataJSON();
      if (path.endsWith("/remove")) {
        vault.memberIds = vault.memberIds.filter((id) => id !== personId);
      } else {
        addCalls++;
        if (failAdd)
          return json({ error: { message: "Temporary member failure" } }, 503);
        if (!vault.memberIds.includes(personId)) vault.memberIds.push(personId);
      }
      history.push({
        id: `h${history.length}`,
        action: path.endsWith("/remove") ? "member_removed" : "member_added",
        personId,
        actorId: owner,
        createdAt: stamp,
      });
      return json(detail(vault));
    }
    throw Error("Unexpected API " + path);
  });
  await account.route(
    new URL("/**/__common-*.js", accountURL).href,
    serveContactPickerFixture,
  );
  const ab = (name) => account.getByRole("button", { name, exact: true }),
    at = async (name) => {
      await account.getByRole("dialog").waitFor({ state: "hidden" });
      await account.getByRole("tab", { name, exact: true }).click();
    };
  async function delayRead(button, path = `/v1/vaults/${vaults[0].id}`) {
    heldRead = undefined;
    holdPath = path;
    await ab(button).click();
    await expect.poll(() => Boolean(heldRead)).toBe(true);
  }
  async function releaseRead() {
    const finished = account.waitForEvent(
      "requestfinished",
      (request) => request === heldRead.request,
    );
    await heldRead.release();
    await finished;
    // Let the browser process the response and render any resulting state.
    await account.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
  }
  await account.goto(accountURL);
  await delayRead("Create space", "/v1/vaults");
  await account
    .getByLabel("Space name", { exact: true })
    .fill("Account football");
  await ab("Choose space members").click();
  await account.getByRole("checkbox").nth(0).click();
  await account.getByRole("checkbox").nth(1).click();
  await account.evaluate(async (data) => {
    data.access_token += "refreshed";
    const c = new BroadcastChannel("betweenus-auth-session");
    c.postMessage({ event: "TOKEN_REFRESHED", session: data });
    await new Promise((r) => setTimeout(r, 150));
    c.close();
  }, session);
  await expect(account.getByLabel("Space name", { exact: true })).toHaveValue(
    "Account football",
  );
  await ab("Save space").click();
  await account.getByRole("dialog").waitFor({ state: "hidden" });
  await releaseRead();
  await ab("Back to Home").click();
  await expect(ab("Create space")).toBeVisible();
  await account.getByRole("tab", { name: "Spaces", exact: true }).click();
  await ab("Open Account football").click();
  await delayRead("Back to spaces", "/v1/vaults");
  await expect(ab("Open Account football")).toBeVisible();
  await releaseRead();
  await ab("Open Account football").click();
  await ab("Space members").click();
  await ab("Manage members").click();
  await checkDraftBack(account, ab, "Account football");
  assert.equal(personWrites, 0);
  assert.deepEqual(vaults[0].memberIds, [saved[0].id, saved[1].id]);
  await account.getByRole("checkbox").nth(0).click();
  await account.getByRole("checkbox").nth(2).click();
  await ab("Save members").click();
  await account
    .getByText(/Temporary member failure.*Some changes may already be saved/)
    .waitFor();
  assert.deepEqual(vaults[0].memberIds, [saved[1].id]);
  await expect(account.getByRole("checkbox").nth(2)).toBeChecked();
  failAdd = false;
  await ab("Save members").click();
  await account.getByRole("dialog").waitFor({ state: "hidden" });
  assert.deepEqual(vaults[0].memberIds, [saved[1].id, saved[2].id]);
  assert.equal(addCalls, 2);

  await delayRead("Reload space");
  await ab("Manage members").click();
  await account.getByRole("checkbox").nth(0).click();
  await ab("Save members").click();
  await account.getByRole("dialog").waitFor({ state: "hidden" });
  await expect(
    ab("Space members").getByText("3 saved", { exact: true }),
  ).toBeVisible();
  await releaseRead();
  await expect(
    ab("Space members").getByText("3 saved", { exact: true }),
  ).toBeVisible();
  await ab("Manage members").click();
  await expect(account.getByRole("checkbox").nth(0)).toBeChecked();
  await account.getByRole("checkbox").nth(1).click();
  await ab("Add a person").click();
  await expectPage(account, "Add a person");
  const accountName = account.getByLabel("Person name", { exact: true });
  await accountName.fill("New account member");
  await ab("Save person").click();
  await account.getByText(/Temporary person failure/).waitFor();
  await expectPage(account, "Add a person");
  await expect(accountName).toHaveValue("New account member");
  failPerson = false;
  await ab("Save person").click();
  await expectPage(account, "Manage members");
  await expect(account.getByRole("checkbox").nth(1)).not.toBeChecked();
  await expect(
    account.getByRole("checkbox", { name: /^New account member,/ }),
  ).toBeChecked();
  await ab("Save members").click();
  await expectPage(account, "Account football");
  assert.equal(personWrites, 2);
  assert.ok(vaults[0].memberIds.includes(createdPeople[0].id));
  assert.ok(!vaults[0].memberIds.includes(saved[1].id));
  await ab("Manage members").click();
  const accountFirst = account.getByRole("checkbox", {
    name: /person0@example.com/,
  });
  await expect(accountFirst).toBeChecked();
  await accountFirst.click();
  await useReplacementMatch(account, ab);
  await expectPage(account, "Manage members");
  await expect(accountFirst).not.toBeChecked();
  await expect(
    account.getByRole("checkbox", { name: /person1@example.com/ }),
  ).toBeChecked();
  await ab("Back to space").click();
  await checkEventContact(account, ab);
  assert.equal(personWrites, 2);
  await account.screenshot({
    path: path.join(screenshots, "betweenus-roster-account.png"),
    fullPage: false,
  });
  await delayRead("Reload space");
  await ab("Back to spaces").click();
  await expect(ab("Open Account football")).toBeEnabled();
  await releaseRead();
  await expect(ab("Open Account football")).toBeVisible();

  await delayRead("Open Account football");
  await at("Spaces");
  await expect(ab("Open Account football")).toBeEnabled();
  await releaseRead();
  await expect(ab("Open Account football")).toBeVisible();

  await ab("Open Account football").click();
  await ab("Back to spaces").click();
  await expect(ab("Open Account football")).toBeVisible();

  await delayRead("Open Account football");
  await account.evaluate(
    (data) => {
      const channel = new BroadcastChannel("betweenus-auth-session");
      channel.postMessage({ event: "SIGNED_IN", session: data });
      channel.close();
    },
    {
      ...session,
      access_token: otherToken,
      user: { ...session.user, id: otherOwner, email: "other@example.com" },
    },
  );
  await expect(
    account.getByRole("heading", { name: "Home", exact: true }),
  ).toBeVisible();
  await at("Spaces");
  const emptyVaults = account.getByText(/No active spaces/);
  await expect(emptyVaults).toBeVisible();
  await releaseRead();
  await expect(emptyVaults).toBeVisible();
  await expect(ab("Open Account football")).toHaveCount(0);
  assert.deepEqual(errors, []);
  console.log(
    "PASS roster offline/account: duplicate-name IDs, creation pages, non-modal member/person pages, draft Back and person save/retry, create/remove/reload, legacy snapshots, nested contact replacements, failed local write retry, same-owner refresh draft, partial API failure/idempotent retry, delayed reads after create/save, root/Back navigation and owner switch, 320/430 widths. No real APIs/contacts.",
  );
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
