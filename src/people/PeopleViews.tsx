import { byPersonName } from "./order";
import { StackPage } from "../navigation/StackPage";
import React from "react";
import { Text, View } from "react-native";
import { ContextAction, NavigationRow, useUi } from "../offline/ui";
import type { SavedPerson } from "./model";
export function SavedPeopleList({
  people,
  onAdd,
  onSelect,
  disabled = false,
}: {
  people: SavedPerson[];
  onAdd: () => void;
  onSelect: (id: string) => void;
  disabled?: boolean;
}) {
  const { s } = useUi();
  return (
    <>
      <Text accessibilityRole="header" style={s.title}>
        People
      </Text>
      <View style={[s.row, { justifyContent: "space-between" }]}>
        <Text accessibilityRole="header" style={s.section}>
          Saved people
        </Text>
        <ContextAction
          title="Add person"
          icon="person-add-outline"
          onPress={onAdd}
          disabled={disabled}
        />
      </View>
      {people.length ? (
        <View style={s.list}>
          {byPersonName(people).map((person, index) => (
            <React.Fragment key={person.id}>
              {index > 0 && <View style={s.line} />}
              <NavigationRow
                icon="person-outline"
                title={person.name}
                subtitle={
                  person.email ||
                  person.phone ||
                  (person.source === "contact"
                    ? "From contacts"
                    : "Added manually")
                }
                accessibilityLabel={`Open saved person ${person.name}${person.email ? `, ${person.email}` : person.phone ? `, ${person.phone}` : ""}`}
                onPress={() => onSelect(person.id)}
              />
            </React.Fragment>
          ))}
        </View>
      ) : (
        <Text style={s.body}>
          Add someone by name or choose a contact. No invitation is sent.
        </Text>
      )}
    </>
  );
}
export function SavedPersonDetails({
  person,
  onBack,
  onDebt,
  children,
}: {
  person: SavedPerson;
  onBack: () => void;
  onDebt: () => void;
  children?: React.ReactNode;
}) {
  const { s } = useUi();
  return (
    <StackPage
      kind="detail"
      title={person.name}
      backLabel="Back to People"
      onBack={onBack}
    >
      <View style={{ gap: 4 }}>
        <Text style={s.tag}>
          {person.source === "contact" ? "FROM CONTACTS" : "ADDED MANUALLY"}
        </Text>
        {person.email && (
          <Text selectable style={s.body}>
            {person.email}
          </Text>
        )}
        {person.phone && (
          <Text selectable style={s.body}>
            {person.phone}
          </Text>
        )}
        <Text style={s.small}>
          Saved details are not a verified account or permission to contact this
          person.
        </Text>
      </View>
      <ContextAction
        title="Add debt for this person"
        icon="add"
        onPress={onDebt}
      />
      {children}
    </StackPage>
  );
}
