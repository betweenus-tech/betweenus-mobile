// Override the web-only picker response in browser smoke tests. Keep the
// normal unavailable result when the test has no queued picker selections.
const browserFallback =
  'return{status:"unavailable",message:"Phone Contacts is unavailable in this browser. Use custom entry to add a person."}';

async function serveContactPickerFixture(route) {
  const response = await route.fetch();
  const script = await response.text();
  if (!script.includes(browserFallback)) return route.fulfill({ response });
  return route.fulfill({
    response,
    body: script.replace(
      browserFallback,
      "if(window.contactPickerResults?.length)return window.contactPickerResults.shift();" +
        browserFallback,
    ),
  });
}

async function queueContacts(page, ...contacts) {
  await page.evaluate((items) => {
    window.contactPickerResults = items.map((contact) =>
      contact ? { status: "selected", contact } : { status: "cancelled" },
    );
  }, contacts);
}

module.exports = { queueContacts, serveContactPickerFixture };
