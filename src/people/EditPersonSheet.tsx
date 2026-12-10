import React, { useState } from "react";
import { Text } from "react-native";
import { Button, Field, Sheet, useUi } from "../offline/ui";
import { personFields, type SavedPerson } from "./model";
import type { PersonDetails } from "./localMutations";

export default function EditPersonSheet({
  person,
  busy,
  error,
  onSave,
  onClose,
}: {
  person: SavedPerson;
  busy: boolean;
  error: string;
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
    <Sheet visible title="Edit person" onClose={onClose}>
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
      {!!(validation || error) && (
        <Text accessibilityRole="alert" style={s.error}>
          {validation || error}
        </Text>
      )}
      <Button
        title={busy ? "Saving…" : "Save changes"}
        disabled={busy}
        onPress={() => void submit()}
      />
      <Button title="Cancel" secondary disabled={busy} onPress={onClose} />
    </Sheet>
  );
}
