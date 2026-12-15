import { alphabetical } from "../people/order";
import React, { useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";
import { ContextAction, Field, useUi } from "../offline/ui";
import type { SavedPerson } from "../people/model";

export default function MemberPicker({
  people,
  selectedIds,
  onChange,
  onAddPerson,
  disabled = false,
}: {
  people: SavedPerson[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  onAddPerson: () => void;
  disabled?: boolean;
}) {
  const { c, s } = useUi();
  const selected = new Set(selectedIds);
  const [query, setQuery] = useState("");
  const search = query.trim().toLocaleLowerCase();
  const names = new Map<string, number>();
  for (const { name } of people) {
    const key = name.trim().toLocaleLowerCase();
    names.set(key, (names.get(key) ?? 0) + 1);
  }
  const rows = alphabetical(
    people.map((person, index) => ({ person, ordinal: index + 1 })),
    ({ person }) => person.name,
  ).filter(({ person }) =>
    [person.name, person.email, person.phone].some((value) =>
      value?.toLocaleLowerCase().includes(search),
    ),
  );
  return (
    <View style={{ gap: 12 }}>
      <Text style={s.label}>Members · {selected.size} / 100 selected</Text>
      <Text style={s.small}>
        Choose who to include, or add members later. You’re already included.
        Members won’t receive an invitation or access to this space.
      </Text>
      {people.length > 8 && (
        <Field
          label="Find a saved person"
          value={query}
          onChangeText={setQuery}
          editable={!disabled}
        />
      )}
      {!rows.length && (
        <Text accessibilityRole="status" style={s.body}>
          {people.length
            ? "No saved people match your search."
            : "No saved people yet."}
        </Text>
      )}
      {!!rows.length && (
        <View style={s.list}>
          {rows.map(({ person, ordinal }, index) => {
            const checked = selected.has(person.id);
            const blocked = disabled || (!checked && selected.size >= 100);
            const contact = person.email || person.phone;
            const nameKey = person.name.trim().toLocaleLowerCase();
            const description = [
              contact,
              !contact || nameKey === "you" || (names.get(nameKey) ?? 0) > 1
                ? `Saved person ${ordinal}`
                : null,
            ]
              .filter(Boolean)
              .join(" · ");
            return (
              <React.Fragment key={person.id}>
                {index > 0 && <View style={s.line} />}
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityLabel={`${person.name}, ${description}`}
                  accessibilityState={{ checked, disabled: blocked }}
                  aria-checked={checked}
                  disabled={blocked}
                  onPress={() =>
                    onChange(
                      checked
                        ? selectedIds.filter((id) => id !== person.id)
                        : [...selectedIds, person.id],
                    )
                  }
                  style={({ pressed }) => [
                    s.navigationRow,
                    (checked || pressed) && {
                      backgroundColor: c.pale,
                    },
                    blocked && { opacity: 0.55 },
                  ]}
                >
                  <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                    <Text style={s.label}>{person.name}</Text>
                    <Text style={s.small}>{description}</Text>
                  </View>
                  <Ionicons
                    name={checked ? "checkbox" : "square-outline"}
                    size={22}
                    color={c.accent}
                    accessible={false}
                  />
                </Pressable>
              </React.Fragment>
            );
          })}
        </View>
      )}
      <ContextAction
        title="Add a person"
        icon="person-add-outline"
        disabled={disabled}
        onPress={onAddPerson}
      />
      <Text style={s.small}>
        A person saved here stays in People even if you cancel this space.
      </Text>
    </View>
  );
}
