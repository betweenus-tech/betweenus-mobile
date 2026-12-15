import {
  eventRemaining,
  expensePayer,
  remaining,
  type Ledger,
} from "../offline/model";

import { personFields, type SavedPerson } from "./model";

export type PersonDetails = Pick<SavedPerson, "name" | "email" | "phone">;

export function editLocalPerson(
  ledger: Ledger,
  id: string,
  details: PersonDetails,
): Ledger {
  const people = ledger.people ?? [];
  const person = people.find((entry) => entry.id === id);
  if (!person) throw new Error("This person is no longer in Saved people.");
  const fields = personFields({ ...details, source: person.source });
  return {
    ...ledger,
    people: people.map((entry) =>
      entry.id === id ? { ...entry, ...fields } : entry,
    ),
  };
}

export const unpaidPersonDeletionMessage =
  "Settle all amounts you owe each other, including in archived spaces, before deleting this person.";

export function hasUnpaidPersonObligation(ledger: Ledger, personId: string) {
  if (
    ledger.records.some(
      (record) =>
        record.personId === personId &&
        remaining(record.amountMinor, record.payments) > 0,
    )
  )
    return true;

  return ledger.vaults.some((vault) =>
    vault.events.some((event) => {
      const payer = expensePayer(event);
      if (payer.isSelf)
        return event.participants.some(
          (person) =>
            !person.isSelf &&
            person.id === personId &&
            eventRemaining(event, personId) > 0,
        );
      if (payer.id !== personId) return false;
      const self = event.participants.find((person) => person.isSelf);
      return !!self && eventRemaining(event, self.id) > 0;
    }),
  );
}

export function deleteLocalPerson(ledger: Ledger, personId: string): Ledger {
  if (!ledger.people?.some((person) => person.id === personId)) return ledger;
  if (hasUnpaidPersonObligation(ledger, personId))
    throw new Error(unpaidPersonDeletionMessage);

  return {
    ...ledger,
    people: ledger.people.filter((person) => person.id !== personId),
    records: ledger.records.map((record) => {
      if (record.personId !== personId) return record;
      const { personId: formerPersonId, ...history } = record;
      return { ...history, formerPersonId };
    }),
    vaults: ledger.vaults.map((vault) =>
      vault.memberIds?.includes(personId)
        ? {
            ...vault,
            memberIds: vault.memberIds.filter((id) => id !== personId),
          }
        : vault,
    ),
  };
}
