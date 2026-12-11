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
      <View style={s.rowBetween}>
        <Text accessibilityRole="header" style={s.section}>
          Saved people
        </Text>
        <ContextAction
          title="+ Add person"
          onPress={onAdd}
          disabled={disabled}
        />
      </View>
      {people.length ? (
        <View style={s.list}>
          {people.map((person, index) => (
            <React.Fragment key={person.id}>
              {index > 0 && <View style={s.line} />}
              <NavigationRow
                title={person.name}
                subtitle={
                  person.email ||
                  person.phone ||
                  (person.source === "contact"
                    ? "Selected contact"
                    : "Custom person")
                }
                accessibilityLabel={`Open saved person ${person.name}${person.email ? `, ${person.email}` : person.phone ? `, ${person.phone}` : ""}`}
                onPress={() => onSelect(person.id)}
              />
            </React.Fragment>
          ))}
        </View>
      ) : (
        <Text style={s.body}>
          Save a name or choose a phone contact. Saving a person doesn’t send an
          invitation.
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
          {person.source === "contact" ? "SELECTED CONTACT" : "CUSTOM PERSON"}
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
