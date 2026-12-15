const { activeText } = require("./active-text.cjs");
// External network is blocked. Local preview assets remain reachable (no service worker claim).
const { chromium, expect } = require("@playwright/test");
const assert = require("node:assert/strict");
const origin = process.env.OFFLINE_TEST_URL || "http://localhost:8083";
const width = Number(process.env.OFFLINE_TEST_WIDTH || 430);
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
    args: ["--no-sandbox"],
    headless: true,
  });
  const page = await browser.newPage({
    viewport: { width, height: 932 },
    colorScheme: process.env.OFFLINE_TEST_SCHEME === "dark" ? "dark" : "light",
  });
  const external = [],
    failedResponses = [],
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (response) => {
    if (response.status() >= 400)
      failedResponses.push(`${response.status()} ${response.url()}`);
  });
  await page.route("**/*", (route) => {
    if (new URL(route.request().url()).origin === new URL(origin).origin)
      return route.continue();
    external.push(route.request().url());
    return route.abort();
  });
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("seeded")) {
      localStorage.setItem(
        "betweenus-auth-session",
        JSON.stringify({
          access_token: "expired",
          refresh_token: "must-not-be-used",
          expires_at: 1,
        }),
      );
      localStorage.setItem(
        "betweenus.offline-ledger.v1",
        JSON.stringify({
          version: 2,
          records: [],
          vaults: [],
          people: Array.from({ length: 13 }, (_, i) => ({
            id: `player-${i + 1}`,
            name: `Player ${i + 1}`,
            source: "custom",
            email: null,
            phone: null,
            createdAt: "2026-01-01T00:00:00Z",
          })),
        }),
      );
      sessionStorage.setItem("seeded", "1");
    }
  });
  const tab = async (name) => {
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    await page.getByRole("tab", { name, exact: true }).click();
    await expect(page.getByRole("tab", { name, exact: true })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  };
  const button = (name) => page.getByRole("button", { name, exact: true });
  const groupHeading = (name) =>
    page.getByRole("heading", { name, exact: true });
  const pitchRow = page.getByRole("button").filter({
    has: activeText(page, "Pitch booking", { exact: true }),
  });
  const expectPitchBalance = async (amount) => {
    await expect(
      pitchRow.getByText("Original expense · USD 630.00", { exact: true }),
    ).toBeVisible();
    await expect(
      pitchRow.getByText(`Owed to you · USD ${amount}`, { exact: true }),
    ).toBeVisible();
    await expect(
      pitchRow.getByText("You owe · USD 0.00", { exact: true }),
    ).toBeVisible();
  };
  await page.goto(origin);
  await button("Use offline — free").click();
  const plus = button("Add personal expense");
  await expect(plus).toBeEnabled();
  await expect(groupHeading("Owed to you")).toHaveCount(0);
  await expect(groupHeading("You owe")).toHaveCount(0);
  const fab = await plus.boundingBox();
  const dock = await page.getByRole("tablist").boundingBox();
  assert.ok(fab && dock && fab.width === fab.height && fab.width >= 56);
  assert.ok(fab.y + fab.height <= dock.y && fab.x > dock.x + dock.width / 2);
  await plus.click();
  await expect(
    page.getByRole("heading", { name: "Add personal expense" }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const personName = page.getByLabel("Person's name", { exact: true });
  await personName.fill("Unsaved debt");
  // Model a phone browser opening its keyboard while the input keeps focus.
  await page.evaluate(() => {
    Object.defineProperty(visualViewport, "height", {
      configurable: true,
      value: innerHeight - 280,
    });
    visualViewport.dispatchEvent(new Event("resize"));
  });
  await expect(page.getByRole("tablist")).toHaveCount(0);
  await page.evaluate(() => {
    delete visualViewport.height;
    visualViewport.dispatchEvent(new Event("resize"));
  });
  await expect(page.getByRole("tablist")).toBeVisible();
  await expect(personName).toHaveValue("Unsaved debt");
  await tab("Spaces");
  const vaultPlus = button("Create space");
  await expect(vaultPlus).toHaveCount(1);
  assert.deepEqual(await vaultPlus.boundingBox(), fab);
  await button("Archived spaces").click();
  await vaultPlus.click();
  await button("Back").click();
  await expect(
    activeText(page, "Nothing archived", { exact: true }),
  ).toBeVisible();
  await vaultPlus.click();
  await button("Next").click();
  const vaultName = page.getByLabel("Space name", { exact: true });
  await vaultName.fill("Unsaved space");
  await tab("Home");
  await plus.click();
  await expect(personName).toHaveValue("");
  await tab("Spaces");
  await vaultPlus.click();
  await button("Next").click();
  await expect(vaultName).toHaveValue("");
  await tab("Home");
  for (const name of ["Home", "People", "Spaces", "Settings"]) {
    const box = await page
      .getByRole("tab", { name, exact: true })
      .boundingBox();
    assert.ok(box.height >= 44 && box.y + box.height <= 932);
  }
  await button("Create space").click();
  await button("Next").click();
  await vaultName.fill("Loans");
  await button("Next").click();
  await button("Save space").click();
  await expect(button("Add event")).toHaveCount(0);
  await button("Add debt").click();
  await personName.fill("Player 13");
  await page.getByRole("button", { name: /^Choose Player 13,/ }).click();
  await page.getByLabel("Amount · USD", { exact: true }).fill("10");
  await button("Save expense").click();
  await activeText(page, "Debts · 1", { exact: true }).waitFor();
  await expect(button("Add event")).toHaveCount(0);
  await activeText(page, "Player 13", { exact: true }).click();
  await button("Record repayment").click();
  await page.getByLabel("Payment amount · USD", { exact: true }).fill("10");
  await button("Save payment").click();
  await button("Back to space").click();
  await button("Back to Home").click();
  await button("Create space").click();
  await page.getByRole("radio", { name: "Recurring Events" }).check();
  await button("Next").click();
  await vaultName.fill("Friday football");
  await button("Next").click();
  for (const checkbox of await page.getByRole("checkbox").all())
    await checkbox.click();
  await button("Save space").click();
  await expect(button("Add debt")).toHaveCount(0);
  await button("Add event").click();
  await page.getByLabel("Event title", { exact: true }).fill("Pitch booking");
  await page.getByLabel("Event date", { exact: true }).fill("2026-11-21");
  await page.getByLabel("Total amount (USD)", { exact: true }).fill("630");
  await page.getByRole("switch", { name: "Partial payments" }).check();
  await button("Next").click();
  await activeText(page, "14 participants", { exact: true }).waitFor();
  await button("Next").click();
  await button("Save event").click();
  await activeText(page, "Owed to you · USD 585.00", { exact: true }).waitFor();
  await activeText(page, /14 equal shares. Your own share USD 45.00/).waitFor();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page.screenshot({
    path: "/tmp/betweenus-tabs-event.png",
    fullPage: false,
  });
  await button("Back to space").click();
  await button("Back to Home").click();
  await expect(
    page.getByLabel("Offline receivable", { exact: true }),
  ).toHaveText("USD 585.00");
  await expect(groupHeading("Owed to you")).toBeVisible();
  await expect(groupHeading("You owe")).toHaveCount(0);
  await pitchRow.click();
  await button("Back to Home").click();
  await expect(activeText(page, "Outstanding", { exact: true })).toBeVisible();
  await tab("Spaces");
  await expect(button("Active spaces")).toBeVisible();
  await expect(activeText(page, "Pitch booking", { exact: true })).toHaveCount(
    0,
  );
  await activeText(page, "Friday football", { exact: true }).click();
  await activeText(page, "Pitch booking", { exact: true }).click();
  await tab("Spaces");
  await expect(button("Active spaces")).toBeVisible();
  await expect(button("Back to space")).toHaveCount(0);
  await activeText(page, "Friday football", { exact: true }).click();
  await activeText(page, "Pitch booking", { exact: true }).click();
  await button("Back to space").click();
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 932 });
    await expectPitchBalance("585.00");
    const row = await pitchRow.boundingBox();
    assert.ok(
      row && row.height <= 132,
      `Event summary remains compact at ${width}px`,
    );
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  await pitchRow.click();
  await button("Record payment · Player 1").click();
  await page.getByLabel("Payment amount · USD", { exact: true }).fill("46");
  await button("Save payment").click();
  await activeText(page, /Payment cannot exceed/).waitFor();
  await page.getByLabel("Payment amount · USD", { exact: true }).fill("20");
  await button("Save payment").click();
  await activeText(page, "Owed to you · USD 565.00", { exact: true }).waitFor();
  await button("Back to space").click();
  await expectPitchBalance("565.00");
  await pitchRow.click();
  await button("Record payment · Player 1").click();
  await button("Use full remaining · USD 25.00").click();
  await button("Save payment").click();
  await activeText(page, "Owed to you · USD 540.00", { exact: true }).waitFor();
  await button("Back to space").click();
  await expectPitchBalance("540.00");
  await pitchRow.click();
  await button("Payment history · Player 1").click();
  await button("Undo payment").last().click();
  await activeText(page, "Owed to you · USD 565.00", { exact: true }).waitFor();
  await button("Back to space").click();
  await expectPitchBalance("565.00");
  await pitchRow.click();
  await button("Record payment · Player 1").click();
  await button("Use full remaining · USD 25.00").click();
  await button("Save payment").click();
  await activeText(page, "Owed to you · USD 540.00", { exact: true }).waitFor();
  await page.reload();
  await tab("Spaces");
  await activeText(page, "Friday football", { exact: true }).click();
  await expectPitchBalance("540.00");
  await button("Archive space").click();
  const archiveDialog = page.getByRole("dialog");
  await expect(
    archiveDialog.getByText(/Mark USD 540.00 in unpaid shares as paid/),
  ).toBeVisible();
  const confirmAction = archiveDialog.getByRole("button", {
    name: "Mark paid and archive",
  });
  const cancelAction = archiveDialog.getByRole("button", { name: "Cancel" });
  const confirmBox = await confirmAction.boundingBox();
  const cancelBox = await cancelAction.boundingBox();
  assert.ok(
    cancelBox.y >= confirmBox.y + confirmBox.height &&
      cancelBox.width === confirmBox.width,
  );
  assert.ok(cancelBox.y + cancelBox.height > page.viewportSize().height * 0.9);
  await archiveDialog.getByRole("button", { name: "Cancel" }).click();
  await expectPitchBalance("540.00");
  await button("Archive space").click();
  await page.evaluate(() => {
    window.__originalSet = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "betweenus.offline-ledger.v1") throw new Error("Device full");
      return window.__originalSet.call(this, key, value);
    };
  });
  await button("Mark paid and archive").click();
  await expect(archiveDialog.getByRole("alert")).toContainText("Device full");
  assert.equal(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("betweenus.offline-ledger.v1"))
          .vaults[0].archived,
    ),
    false,
  );
  await page.evaluate(() => {
    Storage.prototype.setItem = window.__originalSet;
  });
  await button("Mark paid and archive").click();
  await button("Reactivate space").waitFor();
  await button("Back to Spaces").click();
  await tab("Home");
  await expect(
    activeText(page, "Nothing outstanding.", { exact: true }),
  ).toBeVisible();
  await page
    .getByLabel("Offline receivable", { exact: true })
    .filter({ hasText: "USD 0.00" })
    .waitFor();
  await tab("Spaces");
  await button("Archived spaces").click();
  await expect(
    activeText(page, "Friday football", { exact: true }),
  ).toBeVisible();
  await tab("Spaces");
  await expect(
    activeText(page, "Friday football", { exact: true }),
  ).toHaveCount(0);
  await button("Archived spaces").click();
  await activeText(page, "Friday football", { exact: true }).click();
  await button("Reactivate space").click();
  await button("Add event").click();
  await page.getByLabel("Event title", { exact: true }).fill("Next week");
  await page.getByLabel("Total amount (USD)", { exact: true }).fill("70");
  await button("Next").click();
  await activeText(page, "14 participants", { exact: true }).waitFor();
  for (const checkbox of await page.getByRole("checkbox").all())
    await expect(checkbox).toBeChecked();
  await button("Next").click();
  await button("Save event").click();
  await activeText(page, "Owed to you · USD 65.00", { exact: true }).waitFor();
  await button("Back to space").click();
  await activeText(page, "Events · 2", { exact: true }).waitFor();
  await tab("Home");
  await button("Add personal expense").click();
  await button("I borrowed money").click();
  await page.getByLabel("Person's name", { exact: true }).fill("Sam");
  await page.getByLabel("Amount · USD", { exact: true }).fill("120.50");
  await page
    .getByLabel("Note · optional", { exact: true })
    .fill("A little help");
  await button("Save expense").click();
  await tab("People");
  await page.getByRole("button", { name: /^Sam ·? ?(?:1 record)/i }).click();
  await activeText(page, "You owe · USD 120.50", { exact: true }).waitFor();
  await activeText(page, "A little help", { exact: true }).click();
  await button("Record repayment").click();
  await page.getByLabel("Payment amount · USD", { exact: true }).fill("20.25");
  await button("Save payment").click();
  await activeText(page, "USD 100.25", { exact: true }).waitFor();
  await tab("Settings");
  await tab("People");
  await expect(button("Record repayment")).toHaveCount(0);
  await page.getByRole("button", { name: /^Sam ·? ?(?:1 record)/i }).click();
  await activeText(page, "A little help", { exact: true }).click();
  await tab("People");
  await expect(button("Back to person")).toHaveCount(0);
  await page.getByRole("button", { name: /^Sam ·? ?(?:1 record)/i }).click();
  await activeText(page, "A little help", { exact: true }).click();
  await page.evaluate(() => {
    window.__restoreStorageSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "betweenus.offline-ledger.v1")
        throw new DOMException("Device full", "QuotaExceededError");
      return window.__restoreStorageSetItem.call(this, key, value);
    };
  });
  await button("Repayment history").click();
  await button("Undo payment").click();
  await activeText(
    page,
    /Not saved:.*Your last saved records are unchanged/,
  ).waitFor();
  await activeText(page, "USD 100.25", { exact: true }).waitFor();
  await page.evaluate(() => {
    Storage.prototype.setItem = window.__restoreStorageSetItem;
  });
  await button("Undo payment").click();
  await activeText(page, "USD 120.50", { exact: true }).waitFor();
  await button("Record repayment").click();
  await page.getByLabel("Payment amount · USD", { exact: true }).fill("20.25");
  await button("Save payment").click();
  await button("Back to person").click();
  await activeText(page, "Personal records · 1", { exact: true }).waitFor();
  await button("Back to People").click();
  await button("+ Add debt").click();
  await page.getByLabel("Person's name", { exact: true }).fill(" sam ");
  await page.getByLabel("Amount · USD", { exact: true }).fill("10");
  await button("Save expense").click();
  await expect(activeText(page, "sam", { exact: true })).toHaveCount(1);
  await activeText(page, "sam", { exact: true }).click();
  await activeText(page, "Personal records · 2", { exact: true }).waitFor();
  await activeText(page, "Owed to you · USD 10.00", { exact: true }).waitFor();
  await activeText(page, "You owe · USD 100.25", { exact: true }).waitFor();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page.screenshot({
    path: "/tmp/betweenus-tabs-people.png",
    fullPage: false,
  });
  await tab("Home");
  await page
    .getByLabel("Offline receivable", { exact: true })
    .filter({ hasText: "USD 75.00" })
    .waitFor();
  await expect(groupHeading("Owed to you")).toBeVisible();
  await expect(groupHeading("You owe")).toBeVisible();
  for (const width of [320, 430]) {
    await page.setViewportSize({ width, height: 932 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      `no horizontal overflow ${width}`,
    );
    await page.screenshot({
      path: `/tmp/betweenus-tabs-home-${width}.png`,
      fullPage: false,
    });
  }
  await tab("Settings");
  await activeText(page, "Storage & privacy", { exact: true }).waitFor();
  await page.screenshot({
    path: "/tmp/betweenus-tabs-settings.png",
    fullPage: false,
  });
  await button("Switch mode").click();
  await button("Use offline — free").click();
  await page
    .getByLabel("Offline receivable", { exact: true })
    .filter({ hasText: "USD 75.00" })
    .waitFor();
  await page.reload();
  await page
    .getByLabel("Offline receivable", { exact: true })
    .filter({ hasText: "USD 75.00" })
    .waitFor();
  await tab("People");
  await activeText(page, "sam", { exact: true }).click();
  await activeText(page, "Personal records · 2", { exact: true }).waitFor();
  await tab("Home");
  await button("Add personal expense").click();
  await page
    .getByLabel("Person's name", { exact: true })
    .fill("Long note test");
  await page.getByLabel("Amount · USD", { exact: true }).fill("1");
  const longNote = "x".repeat(500);
  await page.getByLabel("Note · optional", { exact: true }).fill(longNote);
  await button("Save expense").click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  const longNoteRow = page.getByRole("button", { name: /^Long note test/ });
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 932 });
    const row = await longNoteRow.boundingBox();
    assert.ok(
      row && row.height <= 110,
      `Long note remains one preview line at ${width}px`,
    );
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  await longNoteRow.click();
  await expect(activeText(page, longNote, { exact: true })).toBeVisible();
  await tab("People");
  const playerRow = button("Open saved person Player 13");
  await playerRow.scrollIntoViewIfNeeded();
  const listOffset = () =>
    playerRow.evaluate((row) => {
      for (
        let element = row.parentElement;
        element;
        element = element.parentElement
      ) {
        if (
          element.scrollHeight > element.clientHeight &&
          getComputedStyle(element).overflowY === "auto"
        )
          return element.scrollTop;
      }
      throw new Error("People list has no scroll container");
    });
  const previousOffset = await listOffset();
  assert.ok(previousOffset > 0);
  await playerRow.click();
  await expect(button("Delete")).toBeDisabled();
  await expect(activeText(page, /including in archived spaces/)).toBeVisible();
  const nameField = page.getByLabel("Person name", { exact: true });
  const emailField = page.getByLabel("Email · optional", { exact: true });
  const phoneField = page.getByLabel("Phone · optional", { exact: true });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(nameField).toHaveValue("Player 13");
  const saveBox = await button("Save").boundingBox();
  const fieldBox = await nameField.boundingBox();
  assert.ok(
    saveBox &&
      fieldBox &&
      saveBox.height >= 56 &&
      saveBox.width >= fieldBox.width - 1,
  );
  await nameField.fill("Discard me");
  await button("Back to People").click();
  await expect.poll(listOffset).toBe(previousOffset);
  await button("Open saved person Player 13").click();
  await expect(nameField).toHaveValue("Player 13");
  await nameField.fill("Renamed player");
  await emailField.fill("invalid");
  await phoneField.fill("+12345678");
  await button("Save").click();
  await expect(page.getByRole("alert")).toContainText("valid email");
  await expect(nameField).toHaveValue("Renamed player");
  await emailField.fill("edited@example.org");
  await page.evaluate(() => {
    window.__restoreStorageSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "betweenus.offline-ledger.v1") throw new Error("Device full");
      return window.__restoreStorageSetItem.call(this, key, value);
    };
  });
  await button("Save").click();
  await expect(page.getByRole("alert")).toContainText("Device full");
  await expect(phoneField).toHaveValue("+12345678");
  await page.evaluate(() => {
    Storage.prototype.setItem = window.__restoreStorageSetItem;
  });
  await button("Save").click();
  await button("Open saved person Renamed player, edited@example.org").click();
  await expect(button("Delete")).toBeDisabled();
  await expect(emailField).toHaveValue("edited@example.org");
  await phoneField.fill("");
  await emailField.fill("");
  await button("Save").click();
  await expect(nameField).toHaveCount(0);
  await button("Add person").click();
  await page
    .getByLabel("Person name", { exact: true })
    .fill("Unused saved person");
  await button("Save person").click();
  const unused = button("Open saved person Unused saved person");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(button("Add person")).toBeVisible();
  await unused.click();
  await phoneField.fill("+12025550123");
  await expect(
    page.getByRole("heading", { name: "Unused saved person" }),
  ).toBeVisible();
  await button("Delete").click();
  const confirmation = page.getByRole("dialog").filter({
    has: page.getByRole("heading", { name: "Delete Unused saved person?" }),
  });
  await confirmation.getByRole("button", { name: "No", exact: true }).click();
  await expect(confirmation).toHaveCount(0);
  await expect(phoneField).toHaveValue("+12025550123");
  await expect(
    page.getByRole("heading", { name: "Unused saved person" }),
  ).toBeVisible();
  await button("Delete").click();
  await page.evaluate(() => {
    window.__restoreStorageSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "betweenus.offline-ledger.v1")
        throw new DOMException("Device full", "QuotaExceededError");
      return window.__restoreStorageSetItem.call(this, key, value);
    };
  });
  const confirmDelete = confirmation.getByRole("button", {
    name: "Yes",
    exact: true,
  });
  await confirmDelete.click();
  await expect(confirmation.getByRole("alert")).toContainText("Device full");
  await page.evaluate(() => {
    Storage.prototype.setItem = window.__restoreStorageSetItem;
  });
  await confirmDelete.click();
  await expect(confirmation).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Saved people" }),
  ).toBeVisible();
  await expect(unused).toHaveCount(0);
  await page.reload();
  await tab("People");
  await expect(unused).toHaveCount(0);
  await button("Open saved person Renamed player").click();
  await expect(button("Delete")).toBeDisabled();
  await expect(nameField).toHaveValue("Renamed player");
  await expect(emailField).toHaveValue("");
  await expect(phoneField).toHaveValue("");
  await button("Back to People").click();
  assert.deepEqual(external, []);
  assert.deepEqual(failedResponses, []);
  assert.deepEqual(errors, []);
  console.log(
    "PASS offline four tabs: football split/payment/undo summaries, archive balances, multiple events, name grouping/directions, People and Spaces root taps and detail back, mode/reload persistence, failed-write retry, saved-person editing with debt, validation, failed-write retry and reopen, deletion confirmation/cancel/reopen, 500-character note at 320/390, 320/430 no overflow, no external requests.",
  );
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
