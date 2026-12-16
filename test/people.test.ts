import { byPersonName } from "../src/people/order";

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  emptyLedger,
  eventPayment,
  type Event,
  type Vault,
  migrateLedger,
  validateLedger,
  type Ledger,
} from "../src/offline/model";
import { createLedgerStore } from "./fixtures/legacy-ledger-store";
import {
  personFields,
  personRequest,
  type SavedPerson,
} from "../src/people/model";
import { matchingSavedPeople } from "../src/people/contactMatches";
import { savedPersonRecords } from "../src/people/records";
import {
  deleteLocalPerson,
  editLocalPerson,
  hasUnpaidPersonObligation,
} from "../src/people/localMutations";
import { createLocalEvent } from "../src/events/local";
const person = (id: string): SavedPerson => ({
  id,
  name: "Sam",
  source: "custom",
  email: null,
  phone: null,
  createdAt: "2026-11-21T00:00:00Z",
});
const old: Ledger = {
  version: 1,
  records: [
    {
      id: "record",
      name: "Sam",
      direction: "lent",
      amountMinor: 100,
      date: "2020-02-29",
      note: "old",
      payments: [],
    },
  ],
  vaults: [
    {
      id: "vault",
      title: "Old",
      kind: "temporary",
      archived: true,
      events: [],
    },
  ],
};
test("v1 upgrade preserves old arrays, dates, archive and names without invented people or links", () => {
  const before = JSON.stringify(old),
    next = migrateLedger(old);
  assert.equal(next.version, 5);
  assert.deepEqual(next.people, []);
  assert.deepEqual(next.records, [{ ...old.records[0], currency: "AED" }]);
  assert.deepEqual(next.vaults, [{ ...old.vaults[0], currency: "AED" }]);
  assert.equal(next.records[0].personId, undefined);
  assert.equal(JSON.stringify(old), before);
  assert.equal(migrateLedger(next), next);
});
test("migration is read-only until successful write; failed person save leaves v1 disk intact and retry works", async () => {
  let disk = JSON.stringify(old),
    fail = true,
    writes = 0;
  const store = createLedgerStore({
    getItem: async () => disk,
    setItem: async (_key, value) => {
      writes++;
      if (fail) throw new Error("Device full");
      disk = value;
    },
  });
  await store.load();
  assert.equal(writes, 0);
  await assert.rejects(
    store.commit((current) => ({
      ...current,
      people: [person("one")],
    })),
    /Device full/,
  );
  assert.equal(disk, JSON.stringify(old));
  fail = false;
  const saved = await store.commit((current) => ({
    ...current,
    people: [person("one")],
  }));
  assert.equal(saved.people?.length, 1);
  assert.equal(JSON.parse(disk).version, 5);
  assert.deepEqual(JSON.parse(disk).records, [
    { ...old.records[0], currency: "AED" },
  ]);
});
test("same-name saved IDs stay separate and only explicit personal record links contribute", () => {
  const base = emptyLedger();
  const ledger: Ledger = {
    ...base,
    people: [person("one"), person("two")],
    records: [
      { ...old.records[0], currency: "AED" },
      {
        ...old.records[0],
        currency: "AED",
        id: "linked",
        personId: "two",
        amountMinor: 1234,
      },
    ],
  };
  validateLedger(ledger);
  assert.equal(savedPersonRecords(ledger.records, "one").records.length, 0);
  assert.equal(savedPersonRecords(ledger.records, "two").receivableMinor, 1234);
  assert.equal(savedPersonRecords(ledger.records, "two").records.length, 1);
  assert.throws(
    () =>
      validateLedger({
        ...ledger,
        records: [{ ...old.records[0], currency: "AED", personId: "missing" }],
      }),
    /link/,
  );
  assert.throws(
    () => validateLedger({ ...ledger, people: [person("one"), person("one")] }),
    /Duplicate saved person/,
  );
});
test("person privacy boundary normalizes only allowed fields, with one optional email and phone", () => {
  const request = personRequest({
    name: " Sam ",
    source: "contact",
    email: " SAM@example.com ",
    phone: "+971 (50) 123-4567",
    nativeContactId: "private",
    photo: "private",
  } as never);
  assert.deepEqual(request, {
    name: "Sam",
    source: "contact",
    email: "sam@example.com",
    phone: "+971 (50) 123-4567",
  });
  assert.throws(
    () =>
      personFields({ name: "Sam", source: "custom", phone: "not-a-number" }),
    /phone/,
  );
  assert.throws(() => personFields({ name: "", source: "custom" }), /name/);
  assert.deepEqual(personRequest({ name: "Sam", source: "custom" }), {
    name: "Sam",
    source: "custom",
  });
});
test("unsupported or malformed saved People never become an empty ledger", () => {
  assert.throws(
    () => migrateLedger({ version: 99, records: [], vaults: [] }),
    /Unsupported/,
  );
  assert.throws(
    () =>
      migrateLedger({
        version: 3,
        records: [],
        vaults: [],
        people: [{ ...person("one"), phone: 55 }],
      }),
    /Invalid/,
  );
});

test("any selected phone or email can match and a person appears only once", () => {
  const phoneMatch = { ...person("phone"), phone: "+971 50\u0085123 4567" };
  const emailMatch = { ...person("email"), email: " SAM@EXAMPLE.COM " };
  const bothMatch = { ...phoneMatch, id: "both", email: emailMatch.email };
  const unmatched = {
    ...person("same-name"),
    phone: "+971501234568",
    email: "another@example.com",
  };
  const contact = {
    name: "Sam",
    phones: ["555000", "+971501234567"],
    emails: ["other@example.com", "sam@example.com"],
  };

  const matches = matchingSavedPeople(contact, [
    phoneMatch,
    unmatched,
    emailMatch,
    bothMatch,
  ]);
  assert.deepEqual(
    matches.map(({ id }) => id),
    ["phone", "email", "both"],
  );
  assert.equal(matches[0], phoneMatch);
  assert.equal(matches[1], emailMatch);
  assert.equal(matches[2], bothMatch);
});

test("directory scope and contact information determine matches, independent of name", () => {
  const contact = {
    name: "Sam",
    phones: [" +1\u0085234\t567 "],
    emails: [" SAM@example.COM "],
  };
  const offline = [
    { ...person("device"), name: "Different name", phone: "+1234567" },
  ];
  const account = [{ ...person("account"), email: "sam@example.com" }];
  const otherAccount = [{ ...person("other"), phone: "+1234-567" }];
  assert.deepEqual(matchingSavedPeople(contact, offline), offline);
  assert.deepEqual(matchingSavedPeople(contact, account), account);
  assert.deepEqual(matchingSavedPeople(contact, otherAccount), []);
  assert.deepEqual(
    matchingSavedPeople({ ...contact, phones: [" "], emails: [" "] }, [
      person("blank"),
    ]),
    [],
  );
});

function archivedVault(events: Event[]): Vault {
  return {
    id: "archived",
    title: "Archived",
    kind: "temporary",
    archived: true,
    currency: "EUR",
    memberIds: ["one", "two"],
    events,
  };
}

function equalExpense(
  payerId: string,
  participantIds = ["self", "one", "two"],
) {
  return createLocalEvent(
    {
      currency: "EUR",
      title: "Dinner",
      date: "2026-11-21",
      totalMinor: 3000,
      payerId,
      participantIds,
      splitMode: "equal",
      partialPayments: true,
    },
    [person("one"), person("two")],
  );
}

test("an owner outside the split is owed each outstanding share independently", () => {
  const people = [person("one"), person("two"), person("unused")];
  const ledger = (event: Event) => ({
    ...emptyLedger(),
    people,
    vaults: [{ ...archivedVault([event]), archived: false }],
  });
  const unpaid = equalExpense("self", ["two", "one"]);
  const partial = eventPayment(unpaid, "one", 1499);
  for (const expense of [unpaid, partial]) {
    assert.equal(hasUnpaidPersonObligation(ledger(expense), "one"), true);
    assert.throws(
      () => deleteLocalPerson(ledger(expense), "one"),
      /Settle all amounts/,
    );
    assert.equal(hasUnpaidPersonObligation(ledger(expense), "unused"), false);
  }
  const settled = ledger(eventPayment(partial, "one", 1));
  assert.equal(hasUnpaidPersonObligation(settled, "one"), false);
  assert.equal(hasUnpaidPersonObligation(settled, "two"), true);
  assert.deepEqual(deleteLocalPerson(settled, "one").people, people.slice(1));
  const others = ledger(equalExpense("two", ["one", "two"]));
  assert.equal(hasUnpaidPersonObligation(others, "one"), false);
  assert.equal(hasUnpaidPersonObligation(others, "two"), false);
});

test("deletion checks personal obligations separately by explicit identity and keeps legacy names separate", () => {
  const base: Ledger = {
    ...emptyLedger(),
    people: [person("one"), person("two"), person("unused")],
    records: [
      { ...old.records[0], currency: "AED" },
      { ...old.records[0], id: "lent", currency: "USD", personId: "one" },
      {
        ...old.records[0],
        id: "borrowed",
        direction: "borrowed",
        currency: "USD",
        personId: "one",
      },
      { ...old.records[0], id: "others", currency: "EUR", personId: "two" },
    ],
  };
  assert.throws(() => deleteLocalPerson(base, "one"), /Settle all amounts/);
  assert.equal(hasUnpaidPersonObligation(base, "unused"), false);
  const result = deleteLocalPerson(base, "unused");
  assert.deepEqual(
    result.people?.map((entry) => entry.id),
    ["one", "two"],
  );
  assert.deepEqual(result.records, base.records);
});

test("partially paid archived obligations block in either payer role; third-party amounts alone do not", () => {
  const selfPaid = eventPayment(equalExpense("self"), "one", 500);
  const personPaid = eventPayment(equalExpense("one"), "self", 500);
  const thirdPartyPaid = equalExpense("two");
  const base = { ...emptyLedger(), people: [person("one"), person("two")] };
  for (const expense of [selfPaid, personPaid])
    assert.throws(
      () =>
        deleteLocalPerson(
          { ...base, vaults: [archivedVault([expense])] },
          "one",
        ),
      /archived spaces/,
    );

  const events = [
    eventPayment(selfPaid, "one", 500),
    eventPayment(personPaid, "self", 500),
    thirdPartyPaid,
  ];
  const result = deleteLocalPerson(
    { ...base, vaults: [archivedVault(events)] },
    "one",
  );
  assert.deepEqual(result.vaults[0].events, events);
  assert.deepEqual(result.vaults[0].memberIds, ["two"]);
  assert.deepEqual(result.people, [person("two")]);
});

test("settled deletion persists roster changes and historical identity through a failed write, retry and reopen", async () => {
  const payments = [
    { id: "first", amountMinor: 100, createdAt: "2026-11-21T00:00:00Z" },
    {
      id: "undo",
      amountMinor: -100,
      createdAt: "2026-11-21T01:00:00Z",
      reversesId: "first",
    },
    { id: "final", amountMinor: 100, createdAt: "2026-11-21T02:00:00Z" },
  ];
  const settled = { ...old.records[0], currency: "JPY" as const, payments };
  const base: Ledger = {
    ...emptyLedger(),
    people: [person("one"), person("two")],
    records: [{ ...settled, personId: "one" }],
    vaults: [
      archivedVault([]),
      { ...archivedVault([]), id: "active", archived: false },
    ],
  };
  let disk = JSON.stringify(base);
  let fail = true;
  const storage = {
    getItem: async () => disk,
    setItem: async (_key: string, next: string) => {
      if (fail) throw new Error("Device full");
      disk = next;
    },
  };
  const store = createLedgerStore(storage);
  await store.load();
  const remove = (current: Ledger) => deleteLocalPerson(current, "one");
  await assert.rejects(store.commit(remove), /Device full/);
  assert.deepEqual(await createLedgerStore(storage).load(), base);
  fail = false;
  const saved = await store.commit(remove);
  assert.deepEqual(saved.people, [person("two")]);
  assert.deepEqual(saved.records, [{ ...settled, formerPersonId: "one" }]);
  assert.deepEqual(
    saved.vaults.map((vault) => vault.memberIds),
    [["two"], ["two"]],
  );
  assert.deepEqual(await createLedgerStore(storage).load(), saved);
  assert.equal(deleteLocalPerson(saved, "one"), saved);
});

test("queued deletion rechecks the latest saved ledger after another write adds a debt", async () => {
  let disk = JSON.stringify({ ...emptyLedger(), people: [person("one")] });
  const store = createLedgerStore({
    getItem: async () => disk,
    setItem: async (_key, next) => {
      disk = next;
    },
  });
  await store.load();

  const write = store.commit((current) => ({
    ...current,
    records: [{ ...old.records[0], personId: "one", currency: "EUR" }],
  }));
  const deletion = store.commit((current) => deleteLocalPerson(current, "one"));
  const saved = await write;
  await assert.rejects(deletion, /Settle all amounts/);
  assert.deepEqual(JSON.parse(disk), saved);
});

test("editing an imported person preserves identity, historical names and the deletion guard", () => {
  const original: SavedPerson = {
    ...person("one"),
    source: "contact",
    email: "sam@example.com",
    phone: "123",
  };
  const ledger: Ledger = {
    ...emptyLedger(),
    people: [original, person("two")],
    records: [{ ...old.records[0], personId: original.id, currency: "USD" }],
    vaults: [archivedVault([equalExpense("one")])],
  };
  const details = { name: "New name", email: "", phone: "" };
  const edited = editLocalPerson(ledger, original.id, details);
  assert.deepEqual(edited.people, [
    { ...original, name: details.name, email: null, phone: null },
    person("two"),
  ]);
  assert.equal(edited.records, ledger.records);
  assert.equal(edited.vaults, ledger.vaults);
  assert.throws(
    () => deleteLocalPerson(edited, original.id),
    /Settle all amounts/,
  );
  assert.throws(
    () => editLocalPerson(ledger, original.id, { ...details, name: " " }),
    /Enter a name/,
  );
  assert.throws(() => editLocalPerson(ledger, "missing", details), /no longer/);
});

test("display order handles accents, case and numbers without reordering the source", () => {
  const people = ["Zoë", "Émile", "player 10", "ana", "Player 2", "ANA"].map(
    (name, id) => ({ id, name }),
  );
  assert.deepEqual(
    byPersonName(people).map((p) => p.id),
    [3, 5, 1, 4, 2, 0],
  );
  assert.deepEqual(
    people.map((p) => p.id),
    [0, 1, 2, 3, 4, 5],
  );
});
