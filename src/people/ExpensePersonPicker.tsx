import React, { useMemo } from "react";
import { Keyboard, Pressable, Text, View } from "react-native";
import { Field, useUi } from "../offline/ui";
import type { SavedPerson } from "./model";
import { byPersonName } from "./order";

export default function ExpensePersonPicker({
  people,
  name,
  selectedId,
  disabled,
  onChangeText,
  onSelect,
}: {
  people: SavedPerson[];
  name: string;
  selectedId: string | null;
  disabled: boolean;
  onChangeText: (name: string) => void;
  onSelect: (person: SavedPerson) => void;
}) {
  const { c, s } = useUi();
  const directory = useMemo(() => byPersonName(people), [people]);
  const query = name.trim();
  const matches = useMemo(() => {
    if (!query || disabled || selectedId) return [];
    const literal = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = new RegExp(`(${literal})`, "iu");
    const ranked = directory.flatMap((person, index) => {
      const parts = person.name.split(match);
      const detail = [person.email, person.phone].filter(Boolean).join(" · ");
      const hasNameMatch = parts.length > 1;
      if (!hasNameMatch && !match.test(detail)) return [];
      let rank = 3;
      if (hasNameMatch) {
        if (parts[1].length === person.name.length) rank = 0;
        else if (!parts[0]) rank = 1;
        else rank = 2;
      }
      return [
        {
          person,
          parts,
          rank,
          index,
          detail,
        },
      ];
    });
    return ranked
      .sort((a, b) => a.rank - b.rank)
      .slice(0, 3)
      .sort((a, b) => a.index - b.index);
  }, [directory, query, selectedId, disabled]);
  return (
    <>
      <Field
        label="Person's name"
        value={name}
        onChangeText={onChangeText}
        placeholder="Search or enter a name"
        autoCorrect={false}
        maxLength={100}
        editable={!disabled}
      />
      {matches.length > 0 && (
        <View style={s.list}>
          {matches.map(({ person, parts, detail, index }, position) => (
            <React.Fragment key={person.id}>
              {position > 0 && <View style={s.line} />}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Choose ${person.name}, ${detail || `Saved person ${index + 1}`}`}
                style={({ pressed }) => [
                  s.navigationRow,
                  pressed && { backgroundColor: c.pale },
                ]}
                onPress={() => {
                  onSelect(person);
                  Keyboard.dismiss();
                }}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={s.label}>
                    {parts.map((part, i) =>
                      i % 2 === 1 ? (
                        <Text
                          key={i}
                          style={{ fontWeight: "800", color: c.accent }}
                        >
                          {part}
                        </Text>
                      ) : (
                        part
                      ),
                    )}
                  </Text>
                  {(detail ||
                    directory[index - 1]?.name === person.name ||
                    directory[index + 1]?.name === person.name) && (
                    <Text style={s.small}>
                      {detail || `Saved person ${index + 1}`}
                    </Text>
                  )}
                </View>
              </Pressable>
            </React.Fragment>
          ))}
        </View>
      )}
    </>
  );
}
