import { eventRemaining, remaining, type Ledger } from "../offline/model";

export const unpaidPersonDeletionMessage =
  "Settle all amounts you owe each other, including in archived vaults, before deleting this person.";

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
      const self = event.participants.find((person) => person.isSelf);
      if (
        !self ||
        !event.participants.some(
          (person) => !person.isSelf && person.id === personId,
        )
      )
        return false;

      if (event.payerId === self.id) return eventRemaining(event, personId) > 0;
      if (event.payerId === personId) return eventRemaining(event, self.id) > 0;
      return false;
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
