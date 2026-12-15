import { StackPage } from "../navigation/StackPage";
import React, { useState } from "react";
import { Text } from "react-native";
import { Button, Field, useUi } from "../offline/ui";
import { personFields, type SavedPerson } from "./model";
import type { PersonDetails } from "./localMutations";

export default function SavedPersonForm({
  person,
  busy,
  children,
  deletionReason,
  saveError,
  onDelete,
  onSave,
  onClose,
}: {
  person: SavedPerson;
  busy: boolean;
  children: React.ReactNode;
  deletionReason?: string;
  saveError?: string;
  onDelete: () => void;
  onSave: (details: PersonDetails) => Promise<void>;
  onClose: () => void;
}) {
  const { s } = useUi();
  const [name, setName] = useState(person.name);
  const [email, setEmail] = useState(person.email ?? "");
  const [phone, setPhone] = useState(person.phone ?? "");
  const [validation, setValidation] = useState("");

  async function submit() {
    try {
      const fields = personFields({
        name,
        email,
        phone,
        source: person.source,
      });
      setValidation("");
      await onSave(fields);
    } catch (e) {
      setValidation((e as Error).message);
    }
  }

  return (
    <StackPage
      title={person.name}
      backLabel="Back to People"
      onBack={onClose}
      busy={busy}
    >
      <Field
        label="Person name"
        value={name}
        onChangeText={setName}
        maxLength={100}
        editable={!busy}
      />
      <Field
        label="Email · optional"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        maxLength={254}
        editable={!busy}
      />
      <Field
        label="Phone · optional"
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        maxLength={40}
        editable={!busy}
      />
      {children}
      {validation || saveError ? (
        <Text accessibilityRole="alert" style={s.error}>
          {validation || saveError}
        </Text>
      ) : null}
      <Button
        title={busy ? "Saving…" : "Save"}
        large
        disabled={busy}
        onPress={() => void submit()}
      />
      <Button
        large
        title="Delete"
        destructive
        disabled={busy || !!deletionReason}
        onPress={onDelete}
      />
      {!!deletionReason && <Text style={s.small}>{deletionReason}</Text>}
    </StackPage>
  );
}
