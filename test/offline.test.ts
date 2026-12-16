import { createValuation } from "../src/currency/model";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addPayment,
  createEvent,
  deleteArchivedVault,
  emptyLedger,
  eventBalances,
  eventPayment,
  eventRemaining,
  eventUndo,
  historyFor,
  migrateLedger,
  participants,
  remaining,
  split,
  setVaultArchived,
  unpaidVaultSharesMinor,
  homeOutstanding,
  setLocalVaultCurrency,
  totals,
  undoPayment,
  validateLedger,
  validDate,
  type Ledger,
} from "../src/offline/model";
import { createLedgerStore, LEDGER_KEY } from "./fixtures/legacy-ledger-store";
const football = () =>
  createEvent({
    title: "Friday football",
    date: "2026-11-21",
    totalMinor: 63000,
    names: ["You", ...Array.from({ length: 13 }, (_, i) => `Player ${i + 1}`)],
    selfIndex: 0,
    payerIndex: 0,
  });
test("AED 630 split among 14 leaves AED 45 for the payer and AED 585 due from others", () => {
  const event = football();
  assert.deepEqual(
    Object.values(split(event.totalMinor, event.participants)),
    Array(14).fill(4500),
  );
  assert.deepEqual(eventBalances(event), {
    receivableMinor: 58500,
    payableMinor: 0,
  });
  assert.equal(eventRemaining(event, event.payerId), 0);
});
test("equal split preserves every cent and assigns remainder in saved order", () => {
  const people = participants(["You", "Alex", "Sam"], 0);
  assert.deepEqual(Object.values(split(100, people)), [34, 33, 33]);
  assert.equal(
    Object.values(split(1, people)).reduce((a, b) => a + b),
    1,
  );
  assert.deepEqual(Object.values(split(2, people)), [1, 1, 0]);
});
test("event creation rejects invalid participant selections, dates, and amounts", () => {
  const input = {
    title: "Lunch",
    date: "2026-11-21",
    totalMinor: 10000,
    names: ["You", "Alex"],
    selfIndex: 0,
    payerIndex: 0,
  };
  assert.throws(() => participants(["Alex", "alex"], 0), /unique/);
  assert.throws(() => participants([" Alex ", "Ａｌｅｘ"], 0), /unique/);
  assert.throws(() => participants(["You", ""], 0), /Participant name/);
  assert.throws(() => participants(["You", "Alex"], 2), /yourself/);
  assert.throws(() => participants(["You"], 0), /2–100/);
  assert.throws(() => createEvent({ ...input, selfIndex: -1 }), /yourself/);
  assert.throws(() => createEvent({ ...input, payerIndex: -1 }), /who paid/);
  assert.throws(() => createEvent({ ...input, payerIndex: 2 }), /who paid/);
  assert.throws(
    () => createEvent({ ...input, totalMinor: 1_000_000_001 }),
    /positive amount/,
  );
  assert.throws(() => validDate("2026-02-30"), /valid date/);
});
test("a participant payer produces only own payable share in your overview", () => {
  const e = createEvent({
    title: "Lunch",
    date: "2026-11-21",
    totalMinor: 10000,
    names: ["You", "Alex", "Sam"],
    selfIndex: 0,
    payerIndex: 1,
  });
  assert.deepEqual(eventBalances(e), {
    receivableMinor: 0,
    payableMinor: 3334,
  });
  assert.equal(eventRemaining(e, e.participants[2].id), 3333);
  assert.throws(() => eventPayment(e, e.payerId, 1), /payer/);
});
test("partial/full event payments cannot overpay and undo preserves audit history", () => {
  let e = football();
  const person = e.participants[1].id;
  e = eventPayment(e, person, 2000);
  assert.equal(eventRemaining(e, person), 2500);
  assert.equal(eventBalances(e).receivableMinor, 56500);
  assert.throws(() => eventPayment(e, person, 2501), /remaining/);
  e = eventPayment(e, person, 2500);
  assert.equal(eventRemaining(e, person), 0);
  const full = historyFor(e, person)[1].id;
  e = eventUndo(e, person, full);
  assert.equal(eventRemaining(e, person), 2500);
  assert.equal(historyFor(e, person).length, 3);
  assert.throws(() => eventUndo(e, person, full), /cannot be undone/);
});
test("personal loans use exact remaining minor units and reversible repayments", () => {
  let p = addPayment(1001, [], 1);
  p = addPayment(1001, p, 1000);
  assert.equal(remaining(1001, p), 0);
  assert.throws(() => addPayment(1001, p, 1), /remaining/);
  p = undoPayment(p, p[0].id);
  assert.equal(remaining(1001, p), 1);
  assert.throws(() => addPayment(1001, p, 0), /positive/);
});
test("confirmed archiving settles outstanding shares, preserves history and excludes archived vaults", () => {
  const ledger: Ledger = {
    version: 1,
    records: [
      {
        id: "record",
        name: "Sam",
        direction: "borrowed",
        amountMinor: 500,
        date: "2026-11-21",
        note: "",
        payments: [],
      },
    ],
    vaults: [
      {
        id: "vault",
        title: "Football",
        kind: "permanent",
        archived: false,
        events: [football(), football()],
      },
    ],
  };
  assert.deepEqual(totals(ledger), {
    receivableMinor: 117000,
    payableMinor: 500,
  });
  const event = ledger.vaults[0].events[0];
  const person = event.participants[1].id;
  ledger.vaults[0].events[0] = eventPayment(event, person, 100);
  const other = ledger.vaults[0].events[1];
  other.payerId = other.participants[1].id;
  assert.equal(unpaidVaultSharesMinor(ledger.vaults[0]), 116900n);
  const archived = setVaultArchived(ledger, "vault", true);
  assert.equal(unpaidVaultSharesMinor(archived.vaults[0]), 0n);
  assert.deepEqual(totals(archived), { receivableMinor: 0, payableMinor: 500 });
  assert.deepEqual(
    historyFor(archived.vaults[0].events[0], person).map((p) => [
      p.amountMinor,
      p.source,
    ]),
    [
      [100, undefined],
      [4400, "archive"],
    ],
  );
  for (const e of archived.vaults[0].events) {
    for (const p of e.participants) assert.equal(eventRemaining(e, p.id), 0);
    assert.equal(historyFor(e, e.payerId).length, 0);
  }
  assert.equal(setVaultArchived(archived, "vault", true), archived);
  const reopened = setVaultArchived(archived, "vault", false);
  assert.deepEqual(totals(reopened), totals(archived));
  assert.equal(validateLedger(archived), archived);
  assert.equal(validateLedger(ledger), ledger);
});
test("deleting an archived space removes only its records and nested history", () => {
  const event = { ...football(), currency: "USD" as const };
  const space = {
    id: "football",
    title: "Football",
    kind: "permanent" as const,
    archived: false,
    currency: event.currency,
    events: [event],
  };
  const person = {
    id: "sam",
    name: "Sam",
    source: "custom" as const,
    phone: null,
    email: null,
    createdAt: "2026-12-01T00:00:00Z",
  };
  const personal = {
    id: "personal",
    name: person.name,
    personId: person.id,
    direction: "lent" as const,
    currency: event.currency,
    amountMinor: 1000,
    date: event.date,
    note: "",
    payments: addPayment(1000, [], 400),
  };
  const other = { ...space, id: "another", events: [] };
  const ledger = {
    ...emptyLedger(),
    people: [person],
    vaults: [space, other],
    records: [personal, { ...personal, id: "linked", vaultId: space.id }],
  };
  assert.throws(() => deleteArchivedVault(ledger, space.id), /Only archived/);
  const archived = setVaultArchived(ledger, space.id, true);
  const deleted = validateLedger(deleteArchivedVault(archived, space.id));
  assert.deepEqual(deleted, {
    ...ledger,
    vaults: [other],
    records: [personal],
  });
  assert.deepEqual(homeOutstanding(deleted), homeOutstanding(archived));
  assert.throws(() => deleteArchivedVault(deleted, space.id), /not found/);
});

test("saved prototype-like participant IDs cannot read inherited payment history", () => {
  const e = football();
  e.participants[1].id = "constructor";
  assert.deepEqual(historyFor(e, "constructor"), []);
  assert.equal(eventRemaining(e, "constructor"), 4500);
});
test("malformed saved repayments and unsupported versions are refused", () => {
  const e = football();
  e.payments[e.participants[1].id] = [
    { id: "bad", amountMinor: 4501, createdAt: new Date().toISOString() },
  ];
  assert.throws(
    () =>
      validateLedger({
        version: 1,
        records: [],
        vaults: [
          {
            id: "vault",
            title: "Trip",
            kind: "temporary",
            archived: false,
            events: [e],
          },
        ],
      }),
    /balance/,
  );
  assert.throws(
    () => validateLedger({ version: 99, records: [], vaults: [] }),
    /Unsupported/,
  );
});
test("durable store roundtrips vaults and serializes rapid writes", async () => {
  const values = new Map<string, string>();
  const storage = {
    getItem: async (key: string) => values.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      values.set(key, value);
    },
  };
  const store = createLedgerStore(storage);
  await store.load();
  const vault = {
    id: "v",
    title: "Football",
    kind: "permanent" as const,
    archived: false,
    currency: "AED" as const,
    events: [{ ...football(), currency: "AED" as const }],
  };
  await Promise.all([
    store.commit((current) => ({ ...current, vaults: [vault] })),
    store.commit((current) => ({
      ...current,
      vaults: current.vaults.map((v) => ({
        ...v,
        events: [...v.events, { ...football(), currency: "AED" }],
      })),
    })),
  ]);
  const restored = await createLedgerStore(storage).load();
  assert.equal(restored.vaults[0].events.length, 2);
  assert.equal(totals(restored).receivableMinor, 117000);
});
test("failed persistence does not publish unsaved data; queue can retry", async () => {
  let disk: string | null = null;
  let fail = false;
  const store = createLedgerStore({
    getItem: async () => disk,
    setItem: async (_key, value) => {
      if (fail) throw new Error("Device full");
      disk = value;
    },
  });
  await store.load();
  await store.commit((current) => ({
    ...current,
    vaults: [
      {
        id: "v",
        title: "Trip",
        kind: "temporary",
        archived: false,
        currency: "AED",
        events: [],
      },
    ],
  }));
  fail = true;
  await assert.rejects(
    store.commit((current) => ({ ...current, vaults: [] })),
    /Device full/,
  );
  fail = false;
  const after = await store.commit((current) => ({ ...current, records: [] }));
  assert.equal(after.vaults.length, 1);
  assert.equal(JSON.parse(disk!).vaults.length, 1);
});
test("loads and writes issued together run in call order", async () => {
  let disk: string | null = null;
  const store = createLedgerStore({
    getItem: async () => disk,
    setItem: async (_key, value) => {
      disk = value;
    },
  });
  const firstLoad = store.load();
  const saved = store.commit((current) => ({
    ...current,
    vaults: [
      {
        id: "v",
        title: "Football",
        kind: "permanent",
        archived: false,
        currency: "AED" as const,
        events: [{ ...football(), currency: "AED" as const }],
      },
    ],
  }));
  const secondLoad = store.load();
  assert.deepEqual(await firstLoad, emptyLedger());
  assert.deepEqual(await secondLoad, await saved);
  assert.equal((await secondLoad).vaults.length, 1);
});
test("damaged persisted data is not overwritten on load", async () => {
  let writes = 0;
  const store = createLedgerStore({
    getItem: async (key) => (key === LEDGER_KEY ? "broken json" : null),
    setItem: async () => {
      writes++;
    },
  });
  await assert.rejects(store.load());
  assert.equal(writes, 0);
  await assert.rejects(
    store.commit(() => emptyLedger()),
    /Load/,
  );
  assert.equal(writes, 0);
});

test("Home shows only my remaining share when another participant paid", () => {
  // AED 630 split 17 ways. The payer and I each have a 37.06 share.
  const event = createEvent({
    title: "Town Square football",
    date: "2026-12-11",
    totalMinor: 63000,
    names: [
      "You",
      "Alex",
      ...Array.from({ length: 15 }, (_, i) => `Player ${i + 1}`),
    ],
    selfIndex: 0,
    payerIndex: 1,
  });
  const self = event.participants[0].id;
  const space = {
    id: "v",
    title: "Friday Football",
    kind: "permanent" as const,
    archived: false,
    events: [event],
  };
  const rows = (expense: typeof event) =>
    homeOutstanding({
      ...emptyLedger(),
      vaults: [{ ...space, events: [expense] }],
    });
  assert.equal(unpaidVaultSharesMinor(space), 59294n);
  assert.equal(rows(event)[0].payableMinor, 3706);
  assert.equal(rows(event)[0].receivableMinor, 0);
  assert.deepEqual(rows(event)[0].counterparties, ["Alex"]);
  const partial = eventPayment(event, self, 1000);
  assert.equal(rows(partial)[0].payableMinor, 2706);
  const settled = eventPayment(partial, self, 2706);
  assert.ok(unpaidVaultSharesMinor({ ...space, events: [settled] }) > 0n);
  assert.deepEqual(rows(settled), []);
  assert.equal(
    rows(eventUndo(settled, self, settled.payments[self][1].id))[0]
      .payableMinor,
    2706,
  );
  const outsideSplit = {
    ...event,
    participants: event.participants.filter((p) => !p.isSelf),
  };
  assert.deepEqual(rows(outsideSplit), []);
});

test("Home includes only unpaid counterparties and active records in the two currency totals", () => {
  const event = football();
  const settled = eventPayment(event, event.participants[1].id, 4500);
  const partial = eventPayment(settled, event.participants[2].id, 1000);
  const space = {
    id: "v",
    title: "Football",
    kind: "permanent" as const,
    archived: false,
    events: [partial],
  };
  const record = {
    id: "loan",
    name: "Sam",
    direction: "borrowed" as const,
    currency: "USD" as const,
    amountMinor: 500,
    payments: [],
    date: "2026-12-11",
    note: "",
  };
  const rows = homeOutstanding({
    ...emptyLedger(),
    vaults: [space, { ...space, id: "archive", archived: true }],
    records: [record, { ...record, id: "old", vaultId: "archive" }],
  });
  assert.equal(rows.length, 2);
  assert.equal(rows[0].id, "loan");
  assert.deepEqual(rows[0].counterparties, ["Sam"]);
  assert.equal(rows[1].receivableMinor, 53000);
  assert.deepEqual(
    rows[1].counterparties,
    event.participants.slice(2).map((p) => p.name),
  );
  const totals = createValuation({
    mainCurrency: "AED",
    rates: [
      {
        baseCurrency: "USD",
        quoteCurrency: "AED",
        rate: "3.67",
        source: "manual",
        asOf: "2026-12-11",
      },
    ],
  }).balances(rows);
  assert.equal(totals.receivableMinor, 53000n);
  assert.equal(totals.payableMinor, 1835n);
  assert.deepEqual(
    createValuation({ mainCurrency: "AED", rates: [] }).balances(rows)
      .missingCurrencies,
    ["USD"],
  );
});
test("a debt in an eventless vault keeps its currency and settles once on archive", () => {
  const ledger: Ledger = {
    ...emptyLedger(),
    vaults: [
      {
        id: "v",
        title: "Trip",
        currency: "USD",
        archived: false,
        kind: "debt",
        events: [],
      },
    ],
    records: [
      {
        id: "debt",
        vaultId: "v",
        name: "Sam",
        direction: "lent",
        currency: "USD",
        amountMinor: 1000,
        date: "2026-12-01",
        note: "",
        payments: addPayment(1000, [], 400),
      },
    ],
  };
  assert.throws(() => setLocalVaultCurrency(ledger, "v", "AED"), /locked/);
  assert.equal(totals(validateLedger(ledger)).receivableMinor, 600);
  const archived = validateLedger(setVaultArchived(ledger, "v", true));
  assert.equal(archived.records[0].payments[1].amountMinor, 600);
  assert.equal(archived.records[0].payments[1].source, "archive");
  assert.equal(
    totals(setVaultArchived(archived, "v", false)).receivableMinor,
    0,
  );
  assert.throws(
    () => validateLedger({ ...archived, records: ledger.records }),
    /Reactivate/,
  );
  assert.throws(() => validateLedger({ ...ledger, vaults: [] }), /belong/);
});

import { updateEvent, sharedExpenseBalances } from "../src/offline/model";
import { percentageShares, toBasisPoints } from "../src/events/percentages";
test("proportional splits conserve every minor unit and break tied remainders by participant order", () => {
  assert.deepEqual(
    percentageShares(101, ["50", "25.00", "25"].map(toBasisPoints)),
    [51, 25, 25],
  );
  assert.deepEqual(percentageShares(1, [5000, 5000]), [1, 0]);
  assert.throws(() => percentageShares(100, [2000, 5000]), /100%/);
  assert.throws(() => toBasisPoints("1.234"), /decimal/);
});
test("ending a trip preserves unpaid shares and payment history until its last expense settles", () => {
  const first = createEvent({
    title: "Taxi",
    date: "2026-12-10",
    totalMinor: 101,
    names: ["You", "Ani"],
    selfIndex: 0,
    payerIndex: 0,
  });
  const second = {
    ...first,
    id: "hotel",
    title: "Hotel",
    payerId: first.participants[1].id,
  };
  const vault = {
    id: "trip",
    title: "Trip",
    kind: "temporary" as const,
    trip: true as const,
    archived: false,
    events: [first, second],
  };
  const ledger: Ledger = { version: 1, records: [], vaults: [vault] };
  assert.deepEqual(
    sharedExpenseBalances(vault.events).map((row) => [
      row.debtor.isSelf,
      row.creditor.name,
      row.amountMinor,
    ]),
    [[true, "Ani", 1n]],
  );
  const ended = setVaultArchived(ledger, vault.id, true);
  assert.equal(ended.vaults[0].archived, false);
  assert.deepEqual(ended.vaults[0].events, vault.events);
  const pay = (current: Ledger, event: typeof first, index: number) =>
    updateEvent(current, vault.id, event.id, (entry) =>
      eventPayment(
        entry,
        entry.participants[index].id,
        eventRemaining(entry, entry.participants[index].id),
      ),
    );
  const paidFirst = pay(ended, first, 1);
  assert.equal(paidFirst.vaults[0].archived, false);
  const settled = validateLedger(pay(paidFirst, second, 0));
  assert.equal(settled.vaults[0].archived, true);
  assert.equal(
    setVaultArchived(settled, vault.id, false).vaults[0].ended,
    false,
  );
  assert.equal(
    setVaultArchived(
      { ...ledger, vaults: [{ ...vault, events: [] }] },
      vault.id,
      true,
    ).vaults[0].archived,
    true,
  );
});

test("mixed legacy spaces keep events, repayments and balances when debts move", () => {
  const event = { ...football(), currency: "USD" as const };
  const old: Ledger = {
    ...emptyLedger(),
    version: 4,
    vaults: [
      {
        id: "weekly",
        title: "Friday",
        kind: "permanent",
        weekday: 5,
        currency: "USD",
        archived: false,
        events: [event],
      },
      {
        id: "only",
        title: "Loans",
        kind: "temporary",
        currency: "USD",
        archived: false,
        events: [],
      },
    ],
    records: ["weekly", "only"].map((vaultId, index) => ({
      id: index === 0 ? "migrated-debts-1" : "other",
      vaultId,
      name: "Lee",
      currency: "USD",
      direction: "lent",
      date: "2026-12-01",
      amountMinor: 1280,
      note: "Bus",
      payments: addPayment(1280, [], 320),
    })),
  };
  const original = JSON.stringify(old);
  const migrated = migrateLedger(old);
  assert.equal(JSON.stringify(old), original);
  assert.equal(migrateLedger(migrated), migrated);
  const destination = migrated.records[0].vaultId;
  assert.ok(
    destination &&
      destination !== "weekly" &&
      destination !== "migrated-debts-1",
  );
  assert.equal(migrated.vaults.find((v) => v.id === destination)?.kind, "debt");
  assert.equal(migrated.vaults.find((v) => v.id === "only")?.kind, "debt");
  assert.deepEqual(
    migrated.vaults.find((v) => v.id === "weekly"),
    old.vaults[0],
  );
  assert.deepEqual(migrated.records[0], {
    ...old.records[0],
    vaultId: destination,
  });
  assert.deepEqual(totals(migrated), totals(old));
  assert.throws(
    () => validateLedger({ ...migrated, records: old.records }),
    /Debt must belong/,
  );
  assert.throws(
    () =>
      validateLedger({
        ...migrated,
        vaults: [{ ...old.vaults[0], kind: "debt" }],
        records: [],
      }),
    /Invalid space/,
  );
});
