// Run against the offline test export. All records belong to this browser context.
const { chromium, expect } = require("@playwright/test");
const { activeText } = require("./active-text.cjs");
const origin = process.env.OFFLINE_TEST_URL || "http://localhost:8083";
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      colorScheme: "dark",
    });
    await page.route("**/*", (route) =>
      new URL(route.request().url()).origin === new URL(origin).origin
        ? route.continue()
        : route.abort(),
    );
    await page.addInitScript(() => {
      if (!localStorage.getItem("betweenus.offline-ledger.v1"))
        localStorage.setItem(
          "betweenus.offline-ledger.v1",
          JSON.stringify({
            version: 2,
            people: [
              ["zoe", "Zoë", null],
              ["samira", "Samira", null],
              ["bassam", "Bassam", null],
              ["sam-a", "Sam", "first@example.com"],
              ["ani", "Ani", null],
              ["sam-b", "Sam", "second@example.com"],
            ].map(([id, name, email]) => ({
              id,
              name,
              email,
              source: "custom",
              phone: null,
              createdAt: "2026-01-01T00:00:00Z",
            })),
            records: [],
            vaults: [],
          }),
        );
    });
    const button = (name) => page.getByRole("button", { name, exact: true });
    const tab = (name) => page.getByRole("tab", { name, exact: true }).click();
    const text = (name) => activeText(page, name, { exact: true });
    const field = (name) => page.getByLabel(name, { exact: true });
    await page.goto(origin);
    await button("Use offline — free").click();
    await tab("People");
    const directory = page.getByRole("button", { name: /^Open saved person / });
    await expect(directory).toHaveCount(6);
    expect(
      await directory.evaluateAll((rows) =>
        rows.map((row) => row.getAttribute("aria-label")),
      ),
    ).toEqual([
      "Open saved person Ani",
      "Open saved person Bassam",
      "Open saved person Sam, first@example.com",
      "Open saved person Sam, second@example.com",
      "Open saved person Samira",
      "Open saved person Zoë",
    ]);
    await tab("Home");
    await button("Add personal expense").click();
    await field("Amount · USD").fill("2");
    const personName = field("Person's name");
    const choices = page.getByRole("button", { name: /^Choose .+,/ });
    await personName.fill("sAm");
    await expect(choices).toHaveCount(3);
    await expect(choices.nth(0)).toHaveAccessibleName(
      "Choose Sam, first@example.com",
    );
    await expect(choices.nth(1)).toHaveAccessibleName(
      "Choose Sam, second@example.com",
    );
    await expect(choices.nth(2)).toHaveAccessibleName(/^Choose Samira,/);
    await expect(choices.nth(2).getByText("Sam", { exact: true })).toHaveCSS(
      "font-weight",
      "800",
    );
    await personName.fill("second@");
    await expect(choices).toHaveCount(1);
    await button("Choose Sam, second@example.com").click();
    await expect(field("Person's name")).toHaveValue("Sam");
    await expect(field("Amount · USD")).toHaveValue("2");
    await button("Save expense").click();
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            JSON.parse(localStorage.getItem("betweenus.offline-ledger.v1"))
              .records[0]?.personId,
        ),
      )
      .toBe("sam-b");
    await button("Add personal expense").click();
    await personName.fill("sam");
    await button("Choose Sam, first@example.com").click();
    await field("Person's name").fill("Alex");
    await field("Amount · USD").fill("3");
    await button("Save expense").click();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const record = JSON.parse(
            localStorage.getItem("betweenus.offline-ledger.v1"),
          ).records[0];
          return record?.name === "Alex" && !record.personId;
        }),
      )
      .toBe(true);
    await tab("Spaces");
    await text("Personal").click();
    await text("Alex").click();
    await button("Back to Personal").click();
    await button("Back to Spaces").click();
    await button("Create space").click();
    const progress = page.getByRole("progressbar", { name: "Progress" });
    const checkStep = (position) =>
      expect(progress).toHaveAttribute(
        "aria-valuetext",
        `Step ${position} of 3`,
      );
    await checkStep(1);
    await page.getByRole("radio", { name: "Shared Expenses" }).check();
    await button("Next").click();
    await checkStep(2);
    await field("Space name").fill("Coast trip");
    await button("Next").click();
    await checkStep(3);
    await button("Back").click();
    await checkStep(2);
    await expect(field("Space name")).toHaveValue("Coast trip");
    await button("Next").click();
    await page.getByRole("checkbox", { name: /^Ani/ }).check();
    await button("Save space").click();
    await expect(button("Add event")).toHaveCount(0);
    async function expense(title, amount, proportional, payer = "You") {
      await button("Add expense").click();
      await checkStep(1);
      await field("Expense name").fill(title);
      await field("Total amount (USD)").fill(amount);
      await button("Next").click();
      await page.getByRole("radio", { name: payer, exact: true }).check();
      await button("Next").click();
      if (proportional) {
        await page
          .getByRole("radio", { name: "Proportional", exact: true })
          .check();
        await field("You share (%)").fill("25");
        await field("Ani share (%)").fill("70");
        await expect(button("Save expense")).toBeDisabled();
        await field("Ani share (%)").fill("75");
      }
      await button("Save expense").click();
      await button("Back to space").click();
    }
    await expense("Train", "10", false);
    await expense("Hotel", "100.01", true);
    await expect(text("Ani owes you USD 80.01")).toBeVisible();
    await button("End space").click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "End space" })
      .click();
    await expect(button("Add expense")).toHaveCount(0);
    await expect(button("Delete permanently")).toHaveCount(0);
    await tab("Home");
    await text("Train").click();
    await button("Mark Ani paid").click();
    await button("Back to Home").click();
    await expect(text("Train")).toHaveCount(0);
    await text("Hotel").click();
    await button("Mark Ani paid").click();
    await button("Back to Home").click();
    await expect(text("Hotel")).toHaveCount(0);
    await page.reload();
    await tab("Spaces");
    await expect(text("Coast trip")).toHaveCount(0);
    await button("Archived spaces").click();
    await text("Coast trip").click();
    await expect(text("Hotel")).toBeVisible();
    await expect(button("Space settings")).toHaveCount(0);
    await button("Reactivate space").click();
    await expect(button("Add expense")).toBeVisible();
    await expect(button("Delete permanently")).toHaveCount(0);
    await button("End space").click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "End space" }).click();
    await button("Delete permanently").click();
    await expect(dialog.getByText("Delete Coast trip?")).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(text("Hotel")).toBeVisible();
    await button("Delete permanently").click();
    await dialog.getByRole("button", { name: "Delete permanently" }).click();
    await expect(text("Nothing archived")).toBeVisible();
    await page.reload();
    await tab("Spaces");
    await button("Archived spaces").click();
    await expect(text("Nothing archived")).toBeVisible();
    await tab("Spaces");
    await button("Create space").click();
    await page.getByRole("radio", { name: "Shared Expenses" }).check();
    await button("Next").click();
    await field("Space name").fill("GT86");
    await button("Next").click();
    await page.getByRole("checkbox", { name: /^Ani/ }).check();
    await button("Save space").click();
    await expect(text("No balance yet")).toBeVisible();
    await expense("Purchase", "10000", false);
    await expense("Repair", "2000", false, "Ani");
    await expect(text("Ani owes you USD 4,000.00")).toBeVisible();
    await expect(text("Costs · 2")).toBeVisible();
    const summaryBox = await text("Ani owes you USD 4,000.00").boundingBox();
    const addBox = await button("Add expense").boundingBox();
    const costsBox = await text("Costs · 2").boundingBox();
    expect(summaryBox.y + summaryBox.height).toBeLessThanOrEqual(addBox.y);
    expect(addBox.y + addBox.height).toBeLessThanOrEqual(costsBox.y);
    await text("Repair").click();
    await button("Back to space").click();
    await expect(text("Ani owes you USD 4,000.00")).toBeVisible();
    await tab("Spaces");
    await button("Create space").click();
    await page
      .getByRole("radio", { name: "Recurring Events", exact: true })
      .check();
    await button("Next").click();
    await field("Space name").fill("Football");
    await button("Weekly schedule").click();
    await button("Friday").click();
    await button("Next").click();
    await button("Save space").click();
    await button("Add event").click();
    const suggestion = await field("Event date").inputValue();
    expect(new Date(suggestion + "T12:00:00").getDay()).toBe(5);
    await field("Event date").fill("2025-01-03");
    await field("Event title").fill("Past match");
    await field("Total amount (USD)").fill("20");
    await button("Next").click();
    await button("Next").click();
    await button("Save event").click();
    await button("Back to space").click();
    await button("Add event").click();
    await expect(field("Event date")).toHaveValue(suggestion);
    console.log(
      "PASS Personal routing; equal and proportional trip expenses, amount validation, totals, end/settle/archive/reopen; editable recurring suggestions after a backdated event.",
    );
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
