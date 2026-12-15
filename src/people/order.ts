const collator = new Intl.Collator(undefined, {
  sensitivity: "base",
  numeric: true,
});

/** Sort a display copy so selection order and allocation remainders stay intact. */
export function alphabetical<T>(
  items: readonly T[],
  name: (item: T) => string,
) {
  return [...items].sort((a, b) => collator.compare(name(a), name(b)));
}

export function byPersonName<T extends { name: string }>(people: readonly T[]) {
  return alphabetical(people, (person) => person.name);
}
