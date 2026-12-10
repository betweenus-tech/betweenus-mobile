import type { SavedPerson } from "./model";
import type { PhoneContact } from "./phoneContacts";

const normalizePhone = (value: string) => value.replace(/[\s\u0085]/g, "");
const normalizeEmail = (value: string) => value.trim().toLowerCase();

export function matchingSavedPeople(
  contact: PhoneContact,
  people: readonly SavedPerson[],
): SavedPerson[] {
  const phones = new Set(contact.phones.map(normalizePhone).filter(Boolean));
  const emails = new Set(contact.emails.map(normalizeEmail).filter(Boolean));

  return people.filter(
    (person) =>
      phones.has(normalizePhone(person.phone ?? "")) ||
      emails.has(normalizeEmail(person.email ?? "")),
  );
}
