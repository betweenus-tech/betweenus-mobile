import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import type { CurrencySettings } from "../src/currency/model";
import type { LedgerCommand } from "../src/ledger-api";

// Isolated test process. Configure the public origin before importing the client.
const origin = "https://api-test.invalid";
process.env.EXPO_PUBLIC_API_URL = origin;

function mockServer(
  t: TestContext,
  respond: (request: Request) => Promise<Response>,
) {
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const req = new Request(url, init);
    assert.equal(new URL(req.url).origin, origin);
    assert.equal(req.cache, "no-store");
    assert.match(req.headers.get("cache-control") ?? "", /no-store/);
    return respond(req);
  });
}

const person = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Sam",
  source: "custom",
  email: null,
  phone: null,
  createdAt: "2026-01-01T12:00:00.000Z",
};
const debt = {
  id: "22222222-2222-4222-8222-222222222222",
  name: "Sam",
  personId: person.id,
  direction: "lent",
  amountMinor: 1200,
  date: "2026-01-01",
  currency: "AED",
  note: "Lunch",
  payments: [],
};
const empty = { version: 5, people: [], vaults: [], records: [] };
const ledger = { ...empty, people: [person], records: [debt] };
const write: { revision: number; command: LedgerCommand } = {
  revision: 2,
  command: { type: "pay", target: { recordId: debt.id }, amountMinor: 400 },
};

test("account reads are fresh, isolated and never fall back to the last successful read", async (t) => {
  const { accountLedger } = await import("../src/ledger-api");
  let connected = true;
  mockServer(t, async (req) => {
    assert.equal(req.url, origin + "/v1/ledger");
    assert.equal(req.method, "GET");
    if (!connected) throw new Error("Network unavailable");
    switch (req.headers.get("authorization")) {
      case "Bearer alice":
        return Response.json({ revision: 2, ledger });
      case "Bearer bob":
        return Response.json({ revision: 0, ledger: empty });
      default:
        throw new Error("Unexpected account");
    }
  });
  await assert.rejects(accountLedger(""), /sign-in/);
  assert.deepEqual((await accountLedger("alice")).ledger.records, [debt]);
  connected = false;
  await assert.rejects(accountLedger("alice"), /Network unavailable/);
  connected = true;
  assert.deepEqual((await accountLedger("bob")).ledger.people, []);
});

test("only a confirmed payment with the next revision can replace a ledger", async (t) => {
  const { accountLedger } = await import("../src/ledger-api");
  const payment = {
    id: "33333333-3333-4333-8333-333333333333",
    createdAt: person.createdAt,
    amountMinor: 400,
  };
  const replies = [
    Response.json(
      { error: { code: "STALE_LEDGER", message: "Reload" } },
      { status: 409 },
    ),
    Response.json({ revision: 2, ledger }),
    Response.json({ revision: 3, ledger: { ...ledger, people: [] } }),
    Response.json({
      revision: 3,
      ledger: { ...ledger, records: [{ ...debt, payments: [payment] }] },
    }),
  ];
  mockServer(t, async (req) => {
    assert.equal(req.url, origin + "/v1/ledger/commands");
    assert.equal(req.method, "POST");
    assert.equal(req.headers.get("authorization"), "Bearer alice");
    assert.deepEqual(await req.json(), write);
    return replies.shift()!;
  });
  await assert.rejects(accountLedger("alice", write), {
    status: 409,
    code: "STALE_LEDGER",
  });
  await assert.rejects(accountLedger("alice", write), /Reload/);
  await assert.rejects(accountLedger("alice", write), /person link/);
  const saved = await accountLedger("alice", write);
  assert.equal(saved.revision, 3);
  assert.deepEqual(saved.ledger.records[0].payments, [payment]);
});

test("appearance and rates use authenticated settings endpoints and propagate failed saves", async (t) => {
  const { accountAppearance, accountCurrency } =
    await import("../src/account-settings");
  const settings: CurrencySettings = {
    mainCurrency: "AED",
    rates: [
      {
        baseCurrency: "USD",
        quoteCurrency: "AED",
        rate: "3.6725",
        source: "manual",
        asOf: person.createdAt,
      },
    ],
  };
  let available = false;
  const stored = new Map<string, unknown>([
    ["/v1/preferences", { appearance: "system" }],
    ["/v1/currency-settings", { mainCurrency: "USD", rates: [] }],
  ]);
  mockServer(t, async (req) => {
    assert.equal(req.headers.get("authorization"), "Bearer alice");
    const path = new URL(req.url).pathname;
    assert.ok(stored.has(path));
    if (req.method === "PUT") {
      if (!available)
        return Response.json({ message: "Unavailable" }, { status: 503 });
      stored.set(path, await req.json());
    } else assert.equal(req.method, "GET");
    return Response.json(stored.get(path));
  });
  await assert.rejects(accountAppearance("alice", "dark"), /Unavailable/);
  await assert.rejects(accountCurrency("alice", settings), /Unavailable/);
  assert.equal(await accountAppearance("alice"), "system");
  assert.deepEqual(await accountCurrency("alice"), {
    mainCurrency: "USD",
    rates: [],
  });
  available = true;
  for (const choice of ["dark", "light", "system"] as const) {
    await accountAppearance("alice", choice);
    assert.equal(await accountAppearance("alice"), choice);
  }
  await accountCurrency("alice", settings);
  assert.deepEqual(await accountCurrency("alice"), settings);
  stored.set("/v1/preferences", { appearance: "invalid" });
  stored.set("/v1/currency-settings", { mainCurrency: "invalid", rates: [] });
  await assert.rejects(
    accountAppearance("alice"),
    /Invalid account appearance/,
  );
  await assert.rejects(accountCurrency("alice"), /Invalid currency settings/);
});
