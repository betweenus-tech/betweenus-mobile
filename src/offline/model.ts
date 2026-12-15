import { percentageShares, toBasisPoints } from "../events/percentages";
import { validateMemberIds } from "../vaults/roster";
import { validateSavedPerson, type SavedPerson } from "../people/model";
import {
  defaultSettings,
  isCurrency,
  LEGACY_CURRENCY,
  MAX_MINOR,
  validateSettings,
  type Currency,
  type CurrencySettings,
} from "../currency/model";
export { MAX_MINOR } from "../currency/model";

/** Personal ledger snapshot. Currency is explicit in version 4; older amounts are AED. */
export type Payment = {
  id: string;
  amountMinor: number;
  createdAt: string;
  reversesId?: string;
  source?: "archive";
};
export type Person = { id: string; name: string; isSelf: boolean };
export type LocalRecord = {
  id: string;
  name: string;
  direction: "lent" | "borrowed";
  amountMinor: number;
  date: string;
  note: string;
  payments: Payment[];
  currency?: Currency;
  personId?: string;
  formerPersonId?: string;
  vaultId?: string;
};
export type Event = {
  id: string;
  title: string;
  date: string;
  totalMinor: number;
  currency?: Currency;
  payerId: string;
  participants: Person[];
  payments: Record<string, Payment[]>;
  splitMode?: "equal" | "manual";
  partialPayments?: boolean;
  shares?: Record<string, number>;
  percentages?: Record<string, string>;
};
export type Vault = {
  id: string;
  title: string;
  kind: "temporary" | "permanent" | "debt";
  archived: boolean;
  currency?: Currency;
  events: Event[];
  trip?: true;
  ended?: boolean;
  weekday?: number;
  memberIds?: string[];
};
export type Ledger = {
  version: 1 | 2 | 3 | 4 | 5;
  currencySettings?: CurrencySettings;
  records: LocalRecord[];
  vaults: Vault[];
  people?: SavedPerson[];
};
export const emptyLedger = (): Ledger => ({
  version: 5,
  currencySettings: defaultSettings(),
  people: [],
  records: [],
  vaults: [],
});
export function id() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 11)}`;
}
export function text(value: string, label: string, max = 200): string {
  const result = value.trim();
  if (!result || result.length > max)
    throw new Error(`${label} must be 1–${max} characters.`);
  return result;
}
export function validDate(value: string): string {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    !Number.isFinite(Date.parse(`${value}T00:00:00Z`)) ||
    new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) !== value
  )
    throw new Error("Use a valid date in YYYY-MM-DD format.");
  return value;
}
export function validMinor(value: number) {
  if (!Number.isSafeInteger(value) || value <= 0 || value > MAX_MINOR)
    throw new Error("Enter a positive amount up to 1,000,000,000 minor units.");
  return value;
}
export function historyFor(event: Event, personId: string): Payment[] {
  return Object.prototype.hasOwnProperty.call(event.payments, personId)
    ? event.payments[personId]
    : [];
}
export function paid(payments: Payment[]) {
  return payments.reduce((sum, p) => sum + p.amountMinor, 0);
}
export function remaining(amountMinor: number, payments: Payment[]) {
  return amountMinor - paid(payments);
}
export function addPayment(
  amountMinor: number,
  payments: Payment[],
  value: number,
  source?: Payment["source"],
): Payment[] {
  validMinor(value);
  if (value > remaining(amountMinor, payments))
    throw new Error("Payment cannot exceed the remaining amount.");
  return [
    ...payments,
    {
      id: id(),
      amountMinor: value,
      createdAt: new Date().toISOString(),
      ...(source && { source }),
    },
  ];
}
export function undoPayment(payments: Payment[], paymentId: string): Payment[] {
  const original = payments.find((p) => p.id === paymentId);
  if (
    !original ||
    original.amountMinor <= 0 ||
    payments.some((p) => p.reversesId === paymentId)
  )
    throw new Error("This payment cannot be undone.");
  return [
    ...payments,
    {
      id: id(),
      amountMinor: -original.amountMinor,
      createdAt: new Date().toISOString(),
      reversesId: paymentId,
    },
  ];
}
export function participants(names: string[], selfIndex: number): Person[] {
  if (names.length < 2 || names.length > 100)
    throw new Error("Add 2–100 participants, including yourself.");
  if (
    !Number.isInteger(selfIndex) ||
    selfIndex < 0 ||
    selfIndex >= names.length
  )
    throw new Error("Select yourself in the participant list.");
  const clean = names.map((name) => text(name, "Participant name", 80));
  if (
    new Set(clean.map((n) => n.normalize("NFKC").toLocaleLowerCase())).size !==
    clean.length
  )
    throw new Error("Participant names must be unique.");
  return clean.map((name, index) => ({
    id: id(),
    name,
    isSelf: index === selfIndex,
  }));
}
// Remainder minor units go to participants in saved order; the payer keeps their own share.
export function split(
  totalMinor: number,
  people: Person[],
): Record<string, number> {
  validMinor(totalMinor);
  if (!people.length) throw new Error("Participants are required.");
  const each = Math.floor(totalMinor / people.length),
    extra = totalMinor % people.length;
  return Object.fromEntries(
    people.map((p, index) => [p.id, each + (index < extra ? 1 : 0)]),
  );
}
export function createEvent(input: {
  title: string;
  date: string;
  totalMinor: number;
  names: string[];
  selfIndex: number;
  payerIndex: number;
}): Event {
  const people = participants(input.names, input.selfIndex);
  if (!Number.isInteger(input.payerIndex) || !people[input.payerIndex])
    throw new Error("Choose who paid.");
  return {
    id: id(),
    title: text(input.title, "Event title"),
    date: validDate(input.date),
    totalMinor: validMinor(input.totalMinor),
    payerId: people[input.payerIndex].id,
    participants: people,
    payments: {},
  };
}
export function eventShares(event: Event): Record<string, number> {
  return event.shares || split(event.totalMinor, event.participants);
}
export function eventRemaining(event: Event, personId: string) {
  if (!event.participants.some((p) => p.id === personId))
    throw new Error("Participant not found.");
  return personId === event.payerId
    ? 0
    : remaining(eventShares(event)[personId], historyFor(event, personId));
}
function personalEventBalance(event: Event) {
  const payer = expensePayer(event);
  const shares = eventShares(event);
  const counterparties: string[] = [];
  let receivableMinor = 0;
  let payableMinor = 0;
  for (const person of event.participants) {
    if (person.id === event.payerId || (!payer.isSelf && !person.isSelf))
      continue;
    const due = remaining(shares[person.id], historyFor(event, person.id));
    if (!due) continue;
    if (payer.isSelf) {
      receivableMinor += due;
      counterparties.push(person.name);
    } else {
      payableMinor = due;
      counterparties.push(payer.name);
    }
  }
  return { receivableMinor, payableMinor, counterparties };
}
export function eventBalances(event: Event) {
  const { receivableMinor, payableMinor } = personalEventBalance(event);
  return { receivableMinor, payableMinor };
}
export function eventPayment(
  event: Event,
  personId: string,
  value: number,
): Event {
  if (personId === event.payerId)
    throw new Error("The payer has no repayment due.");
  const due = eventRemaining(event, personId);
  if (event.partialPayments === false && value < due)
    throw new Error("Record the full remaining share.");
  const share = eventShares(event)[personId];
  return {
    ...event,
    payments: {
      ...event.payments,
      [personId]: addPayment(share, historyFor(event, personId), value),
    },
  };
}
export function eventUndo(
  event: Event,
  personId: string,
  paymentId: string,
): Event {
  return {
    ...event,
    payments: {
      ...event.payments,
      [personId]: undoPayment(historyFor(event, personId), paymentId),
    },
  };
}
function unpaidEventMinor(event: Event) {
  const shares = eventShares(event);
  return event.participants.reduce(
    (sum, person) =>
      person.id === event.payerId
        ? sum
        : sum + remaining(shares[person.id], historyFor(event, person.id)),
    0,
  );
}
/** The list and its two totals use exactly the same unsettled obligations. */
export function homeOutstanding(ledger: Ledger) {
  const spaces = new Map(ledger.vaults.map((vault) => [vault.id, vault]));
  const records = ledger.records.flatMap((record) => {
    const space = spaces.get(record.vaultId ?? "");
    if (space?.archived) return [];
    const balance = recordBalance(record);
    if (!balance.receivableMinor && !balance.payableMinor) return [];
    return [
      {
        ...balance,
        id: record.id,
        date: record.date,
        title: record.name,
        spaceName: space?.title ?? "Personal",
        note: record.note,
        counterparties: [record.name],
        source: "record" as const,
      },
    ];
  });
  const events = ledger.vaults
    .filter((space) => !space.archived)
    .flatMap((space) =>
      space.events.flatMap((event) => {
        const balance = personalEventBalance(event);
        if (!balance.receivableMinor && !balance.payableMinor) return [];
        return [
          {
            ...balance,
            id: event.id,
            date: event.date,
            title: event.title,
            spaceName: space.title,
            vaultId: space.id,
            currency: space.currency ?? LEGACY_CURRENCY,
            source: space.trip ? ("expense" as const) : ("event" as const),
          },
        ];
      }),
    );
  return [...records, ...events].sort((a, b) => b.date.localeCompare(a.date));
}
export function expensePayer(expense: Event): Person {
  // A saved expense can be paid by you even when you are outside its split.
  return (
    expense.participants.find((person) => person.id === expense.payerId) ?? {
      id: "self",
      isSelf: true,
      name: "You",
    }
  );
}

type PairBalance = { debtor: Person; creditor: Person; amountMinor: bigint };

// Offset opposing unpaid shares only between the same two people.
// Legacy expenses used a different participant ID for "you" on each expense.
export function sharedExpenseBalances(expenses: readonly Event[]) {
  const pairs = new Map<string, PairBalance>();
  for (const expense of expenses) {
    const payer = expensePayer(expense);
    const payerKey = payer.isSelf ? "" : payer.id;
    const shares = eventShares(expense);
    for (const person of expense.participants) {
      if (person.id === expense.payerId) continue;
      const due = BigInt(
        remaining(shares[person.id], historyFor(expense, person.id)),
      );
      if (due === 0n) continue;
      const personKey = person.isSelf ? "" : person.id;
      const forward = personKey < payerKey;
      const key = JSON.stringify(
        forward ? [personKey, payerKey] : [payerKey, personKey],
      );
      const pair = pairs.get(key) ?? {
        debtor: forward ? person : payer,
        creditor: forward ? payer : person,
        amountMinor: 0n,
      };
      pair.amountMinor += forward ? due : -due;
      pairs.set(key, pair);
    }
  }
  const balances: PairBalance[] = [];
  for (const pair of pairs.values()) {
    if (pair.amountMinor > 0n) balances.push(pair);
    if (pair.amountMinor < 0n)
      balances.push({
        debtor: pair.creditor,
        creditor: pair.debtor,
        amountMinor: -pair.amountMinor,
      });
  }
  return balances;
}
export function unpaidVaultSharesMinor(vault: Vault): bigint {
  return vault.events.reduce(
    (sum, event) => sum + BigInt(unpaidEventMinor(event)),
    0n,
  );
}

export function setVaultArchived(
  ledger: Ledger,
  vaultId: string,
  archived: boolean,
): Ledger {
  const vault = ledger.vaults.find((item) => item.id === vaultId);
  if (!vault) throw new Error("Space not found.");
  if (vault.trip) {
    const next = archived
      ? {
          ...vault,
          ended: true,
          archived: unpaidVaultSharesMinor(vault) === 0n,
        }
      : { ...vault, ended: false, archived: false };
    return {
      ...ledger,
      vaults: ledger.vaults.map((item) => (item.id === vaultId ? next : item)),
    };
  }
  if (vault.archived === archived) return ledger;
  const events = archived
    ? vault.events.map((event) => {
        const shares = eventShares(event);
        const settlements: [string, Payment[]][] = [];
        for (const person of event.participants) {
          if (person.id === event.payerId) continue;
          const history = historyFor(event, person.id);
          const due = remaining(shares[person.id], history);
          if (due > 0) {
            settlements.push([
              person.id,
              addPayment(shares[person.id], history, due, "archive"),
            ]);
          }
        }
        return {
          ...event,
          payments: { ...event.payments, ...Object.fromEntries(settlements) },
        };
      })
    : vault.events;
  return {
    ...ledger,
    records: archived
      ? ledger.records.map((record) => {
          if (record.vaultId !== vaultId) return record;
          const due = remaining(record.amountMinor, record.payments);
          return due > 0
            ? {
                ...record,
                payments: addPayment(
                  record.amountMinor,
                  record.payments,
                  due,
                  "archive",
                ),
              }
            : record;
        })
      : ledger.records,
    vaults: ledger.vaults.map((item) =>
      item.id === vaultId ? { ...item, archived, events } : item,
    ),
  };
}
export function deleteArchivedVault(ledger: Ledger, vaultId: string): Ledger {
  const vault = ledger.vaults.find((item) => item.id === vaultId);
  if (!vault) throw new Error("Space not found.");
  if (!vault.archived) throw new Error("Only archived spaces can be deleted.");
  return {
    ...ledger,
    vaults: ledger.vaults.filter((item) => item.id !== vaultId),
    records: ledger.records.filter((record) => record.vaultId !== vaultId),
  };
}

export function totals(ledger: Ledger) {
  let receivableMinor = 0,
    payableMinor = 0;
  for (const record of ledger.records) {
    const value = remaining(record.amountMinor, record.payments);
    if (record.direction === "lent") receivableMinor += value;
    else payableMinor += value;
  }
  for (const vault of ledger.vaults) {
    if (vault.archived) continue;
    for (const event of vault.events) {
      const balance = eventBalances(event);
      receivableMinor += balance.receivableMinor;
      payableMinor += balance.payableMinor;
    }
  }
  return { receivableMinor, payableMinor };
}
export function updateEvent(
  ledger: Ledger,
  vaultId: string,
  eventId: string,
  change: (event: Event) => Event,
): Ledger {
  const vault = ledger.vaults.find((v) => v.id === vaultId);
  if (!vault || vault.archived)
    throw new Error("Reactivate this space before changing events.");
  if (!vault.events.some((e) => e.id === eventId))
    throw new Error("Event not found.");
  const updated = {
    ...vault,
    events: vault.events.map((e) => (e.id === eventId ? change(e) : e)),
  };
  if (updated.trip && updated.ended)
    updated.archived = unpaidVaultSharesMinor(updated) === 0n;
  return {
    ...ledger,
    vaults: ledger.vaults.map((v) => (v.id === vaultId ? updated : v)),
  };
}
function validatePayments(amount: number, items: Payment[]) {
  if (!Array.isArray(items)) throw new Error("Invalid payment history.");
  const seen = new Map<string, Payment>();
  const reversed = new Set<string>();
  let balance = 0;
  for (const p of items) {
    text(p.id, "Payment ID");
    if (
      seen.has(p.id) ||
      !Number.isSafeInteger(p.amountMinor) ||
      p.amountMinor === 0 ||
      !Number.isFinite(Date.parse(p.createdAt))
    )
      throw new Error("Invalid payment history.");
    if (p.amountMinor < 0) {
      const original = seen.get(p.reversesId || "");
      if (
        !original ||
        original.amountMinor <= 0 ||
        original.amountMinor !== -p.amountMinor ||
        reversed.has(original.id)
      )
        throw new Error("Invalid payment correction.");
      reversed.add(original.id);
    } else if (p.reversesId) throw new Error("Invalid payment correction.");
    balance += p.amountMinor;
    if (balance < 0 || balance > amount)
      throw new Error("Invalid payment balance.");
    seen.set(p.id, p);
  }
}
/** Refuse corrupt/unsupported data rather than replacing it with an empty ledger. */
export function validateLedger(value: unknown): Ledger {
  const data = value as Ledger;
  if (
    !data ||
    ![1, 2, 3, 4, 5].includes(data.version) ||
    !Array.isArray(data.records) ||
    !Array.isArray(data.vaults)
  )
    throw new Error("Unsupported or damaged local records.");
  if (data.version === 1 && data.people !== undefined)
    throw new Error("Unsupported legacy People data.");
  if (data.version >= 2 && !Array.isArray(data.people))
    throw new Error("Invalid saved People data.");
  if (data.version >= 4) validateSettings(data.currencySettings);

  function validateCurrency(currency: Currency | undefined) {
    if (
      data.version >= 4
        ? !isCurrency(currency)
        : currency !== undefined && currency !== LEGACY_CURRENCY
    )
      throw new Error("Invalid saved currency.");
  }

  const personIds = new Set<string>();
  for (const person of data.people || []) {
    validateSavedPerson(person);
    if (personIds.has(person.id)) throw new Error("Duplicate saved person ID.");
    personIds.add(person.id);
  }
  const ids = new Set<string>();
  function unique(value: string) {
    text(value, "Record ID");
    if (ids.has(value)) throw new Error("Duplicate local record ID.");
    ids.add(value);
  }
  const vaultById = new Map(data.vaults.map((vault) => [vault.id, vault]));
  for (const r of data.records) {
    unique(r.id);
    validateCurrency(r.currency);
    text(r.name, "Name", 100);
    if (
      r.personId !== undefined &&
      (typeof r.personId !== "string" || !personIds.has(r.personId))
    )
      throw new Error("Saved person link is invalid.");
    if (
      r.formerPersonId !== undefined &&
      (typeof r.formerPersonId !== "string" ||
        !r.formerPersonId ||
        r.formerPersonId.length > 200 ||
        r.personId !== undefined ||
        personIds.has(r.formerPersonId))
    )
      throw new Error("Former saved person link is invalid.");
    if (
      !["lent", "borrowed"].includes(r.direction) ||
      typeof r.note !== "string" ||
      r.note.length > 500
    )
      throw new Error("Invalid local record.");
    validDate(r.date);
    validMinor(r.amountMinor);
    validatePayments(r.amountMinor, r.payments);
    if (r.vaultId !== undefined) {
      const vault = vaultById.get(r.vaultId);
      if (
        !vault ||
        vault.trip ||
        (data.version >= 5 && vault.kind !== "debt") ||
        vault.currency !== r.currency
      )
        throw new Error("Debt must belong to a space with the same currency.");
      if (vault.archived && remaining(r.amountMinor, r.payments) !== 0)
        throw new Error("Reactivate this space before changing debts.");
    }
  }
  for (const v of data.vaults) {
    unique(v.id);
    validateCurrency(v.currency);
    text(v.title, "Space title");
    if (
      !(
        ["temporary", "permanent"].includes(v.kind) ||
        (data.version >= 5 && v.kind === "debt")
      ) ||
      typeof v.archived !== "boolean" ||
      !Array.isArray(v.events) ||
      (v.kind === "debt" && v.events.length > 0)
    )
      throw new Error("Invalid space.");
    if (
      (v.weekday !== undefined &&
        (v.kind !== "permanent" ||
          !Number.isInteger(v.weekday) ||
          v.weekday < 0 ||
          v.weekday > 6)) ||
      (v.trip !== undefined && (v.trip !== true || v.kind !== "temporary")) ||
      (v.ended !== undefined && (!v.trip || typeof v.ended !== "boolean"))
    )
      throw new Error("Invalid space settings.");
    if (v.memberIds !== undefined) {
      if (data.version < 2) throw new Error("Unsupported legacy roster data.");
      validateMemberIds(v.memberIds, personIds);
    }
    for (const e of v.events) {
      unique(e.id);
      validateCurrency(e.currency);
      if ((e.currency ?? LEGACY_CURRENCY) !== (v.currency ?? LEGACY_CURRENCY))
        throw new Error("Event currency must match the space currency.");
      text(e.title, "Event title");
      validDate(e.date);
      validMinor(e.totalMinor);
      if (
        e.partialPayments !== undefined &&
        typeof e.partialPayments !== "boolean"
      )
        throw new Error("Invalid partial payments setting.");
      const snapshot = e.splitMode !== undefined || e.shares !== undefined;
      if (
        !Array.isArray(e.participants) ||
        e.participants.some((person) => typeof person.isSelf !== "boolean")
      )
        throw new Error("Invalid participants.");
      if (snapshot) {
        if (
          data.version < 3 ||
          !["equal", "manual"].includes(e.splitMode!) ||
          !e.shares ||
          typeof e.shares !== "object" ||
          Array.isArray(e.shares) ||
          e.participants.length < 1 ||
          e.participants.length > 100 ||
          e.participants.filter((person) => person.isSelf).length > 1
        )
          throw new Error("Invalid split snapshot.");
        for (const person of e.participants) {
          text(person.name, "Participant name", 100);
          if (person.isSelf !== (person.id === "self"))
            throw new Error("Invalid self participant.");
        }
      } else {
        if (e.participants.filter((person) => person.isSelf).length !== 1)
          throw new Error("Invalid legacy self participant.");
        participants(
          e.participants.map((person) => person.name),
          e.participants.findIndex((person) => person.isSelf),
        );
      }
      const pids = new Set<string>();
      for (const p of e.participants) {
        text(p.id, "Participant ID");
        if (pids.has(p.id)) throw new Error("Duplicate participant ID.");
        pids.add(p.id);
      }
      if (
        (!pids.has(e.payerId) && !(snapshot && e.payerId === "self")) ||
        !e.payments ||
        typeof e.payments !== "object" ||
        Array.isArray(e.payments)
      )
        throw new Error("Invalid event payer.");
      const shares = eventShares(e);
      if (e.percentages !== undefined) {
        if (
          (data.version >= 5 ? v.kind !== "temporary" : !v.trip) ||
          e.splitMode !== "manual" ||
          !e.percentages ||
          Object.keys(e.percentages).length !== pids.size
        )
          throw new Error("Invalid expense percentages.");
        const values = e.participants.map((person) =>
          toBasisPoints(e.percentages![person.id]),
        );
        const amounts = percentageShares(e.totalMinor, values);
        if (
          e.participants.some(
            (person, index) => shares[person.id] !== amounts[index],
          )
        )
          throw new Error("Percentages must match the saved shares.");
      }
      if (snapshot) {
        if (
          Object.keys(shares).length !== pids.size ||
          Object.keys(shares).some((pid) => !pids.has(pid)) ||
          e.participants.some(
            (person) =>
              !Object.hasOwn(shares, person.id) ||
              !Number.isSafeInteger(shares[person.id]) ||
              shares[person.id] < 0 ||
              shares[person.id] > MAX_MINOR,
          ) ||
          Object.values(shares).reduce((sum, share) => sum + share, 0) !==
            e.totalMinor
        )
          throw new Error("Invalid allocated shares.");
        if (e.splitMode === "equal") {
          const expected = split(e.totalMinor, e.participants);
          if (
            e.participants.some(
              (person) => expected[person.id] !== shares[person.id],
            )
          )
            throw new Error("Invalid equal split snapshot.");
        }
      }
      for (const [pid, history] of Object.entries(e.payments)) {
        if (!pids.has(pid) || pid === e.payerId)
          throw new Error("Invalid payment participant.");
        validatePayments(shares[pid], history);
      }
    }
    if (
      v.trip &&
      v.archived !== (!!v.ended && unpaidVaultSharesMinor(v) === 0n)
    )
      throw new Error("Invalid trip settlement status.");
  }
  return data;
}

/** Preserve the original disk data until the next successful commit. */
export function migrateLedger(value: unknown): Ledger {
  const data = validateLedger(value);
  if (data.version === 5) return data;
  const normalized =
    data.version === 4
      ? data
      : {
          ...data,
          currencySettings: defaultSettings(),
          people: data.people ?? [],
          records: data.records.map((record) => ({
            ...record,
            currency: LEGACY_CURRENCY,
          })),
          vaults: data.vaults.map((vault) => ({
            ...vault,
            currency: LEGACY_CURRENCY,
            events: vault.events.map((event) => ({
              ...event,
              currency: LEGACY_CURRENCY,
            })),
          })),
        };
  const debtOrigins = new Set(
    normalized.records.map((record) => record.vaultId),
  );
  const destinations = new Map<string, string>();
  const usedIds = new Set([
    ...normalized.records.map((record) => record.id),
    ...normalized.vaults.flatMap((vault) => [
      vault.id,
      ...vault.events.map((event) => event.id),
    ]),
  ]);
  let sequence = 0;
  const vaults: Vault[] = [];
  for (const vault of normalized.vaults) {
    if (!debtOrigins.has(vault.id)) {
      vaults.push(vault);
    } else if (vault.kind === "temporary" && !vault.events.length) {
      vaults.push({ ...vault, kind: "debt" });
    } else {
      let debtId: string;
      do {
        debtId = `migrated-debts-${++sequence}`;
      } while (usedIds.has(debtId));
      destinations.set(vault.id, debtId);
      vaults.push(vault, {
        id: debtId,
        title: vault.title,
        kind: "debt",
        currency: vault.currency,
        archived: vault.archived,
        memberIds: vault.memberIds,
        events: [],
      });
    }
  }
  return validateLedger({
    ...normalized,
    version: 5,
    vaults,
    records: normalized.records.map((record) => {
      const destination = record.vaultId && destinations.get(record.vaultId);
      return destination ? { ...record, vaultId: destination } : record;
    }),
  });
}

export function setLocalVaultCurrency(
  ledger: Ledger,
  vaultId: string,
  currency: Currency,
): Ledger {
  const vault = ledger.vaults.find((item) => item.id === vaultId);
  if (!vault) throw new Error("Space not found.");
  if ((vault.currency ?? LEGACY_CURRENCY) === currency) return ledger;
  if (vault.events.length)
    throw new Error("Currency is locked once a space has an event.");
  if (ledger.records.some((record) => record.vaultId === vaultId))
    throw new Error("Currency is locked once a space has a debt.");
  return {
    ...ledger,
    vaults: ledger.vaults.map((item) =>
      item.id === vault.id ? { ...item, currency } : item,
    ),
  };
}

function recordBalance(record: LocalRecord) {
  const due = remaining(record.amountMinor, record.payments);
  return {
    currency: record.currency ?? LEGACY_CURRENCY,
    receivableMinor: record.direction === "lent" ? due : 0,
    payableMinor: record.direction === "borrowed" ? due : 0,
  };
}

export function recordBalanceRows(records: LocalRecord[]) {
  return records.map(recordBalance);
}

export function vaultBalanceRows(vaults: Vault[]) {
  return vaults.flatMap((vault) =>
    vault.events.map((event) => ({
      currency: vault.currency ?? LEGACY_CURRENCY,
      ...eventBalances(event),
    })),
  );
}
