import type { SavedPerson } from "../people/model";

type Participant = { id: string; name: string; isSelf: boolean };

/** Keep the event's snapshot name, looking up optional contact details only by ID. */
export function participantLabels(
  people: readonly SavedPerson[],
  participants: readonly Participant[] = [],
) {
  const contacts = new Map(people.map((p) => [p.id, p.email || p.phone]));
  const labels = new Map(people.map((p) => [p.id, p.name]));
  const owners = new Set(["self"]);
  for (const p of participants) {
    if (p.isSelf) owners.add(p.id);
    else labels.set(p.id, p.name);
  }

  const groups = new Map<string, string[]>();
  for (const [id, name] of labels) {
    const key = name.normalize("NFKC").trim().toLocaleLowerCase();
    const ids = groups.get(key) ?? [];
    ids.push(id);
    groups.set(key, ids);
  }
  for (const [key, ids] of groups) {
    if (ids.length === 1 && key !== "you") continue;
    // Number ties by ID so sorting the directory or changing split order cannot swap them.
    ids.sort();
    const distinct = new Set(ids.map((id) => contacts.get(id)));
    ids.forEach((id, index) => {
      const contact = contacts.get(id);
      const needsNumber =
        key === "you" || !contact || distinct.size < ids.length;
      const kind = contacts.has(id) ? "Saved person" : "Participant";
      const detail = [contact, needsNumber && `${kind} ${index + 1}`]
        .filter(Boolean)
        .join(" · ");
      labels.set(id, `${labels.get(id)}, ${detail}`);
    });
  }
  for (const id of owners) labels.set(id, "You");
  return labels;
}
