import { byPersonName } from "./order";
import { StackPage } from "../navigation/StackPage";
import React, { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { Choice, Button, Field, useUi } from "../offline/ui";
import { choosePhoneContact, type PhoneContact } from "./phoneContacts";
import { matchingSavedPeople } from "./contactMatches";
import {
  personFields,
  type PersonInput,
  type PersonSource,
  type SavedPerson,
} from "./model";

export type ContactDirectoryStatus = {
  loading: boolean;
  retry: () => void;
};

export default function PersonEditor({
  visible,
  onClose,
  onSave,
  people,
  onUseSavedPerson,
  contactDirectoryStatus,
  busy = false,
  error = "",
  note,
  backLabel,
}: {
  visible: boolean;
  onClose: () => void;
  onSave: (input: PersonInput) => Promise<boolean>;
  people: readonly SavedPerson[];
  onUseSavedPerson: (id: string) => void;
  contactDirectoryStatus?: ContactDirectoryStatus;
  busy?: boolean;
  error?: string;
  note?: string;
  backLabel?: string;
}) {
  const { s } = useUi();
  const [name, setName] = useState(""),
    [email, setEmail] = useState(""),
    [phone, setPhone] = useState("");
  const [source, setSource] = useState<PersonSource>("custom");
  const [contact, setContact] = useState<PhoneContact | null>(null);
  const [addSeparately, setAddSeparately] = useState(false);
  const [selecting, setSelecting] = useState(false),
    [message, setMessage] = useState("");
  const generation = useRef(0);
  const matches = contact
    ? byPersonName(matchingSavedPeople(contact, people))
    : [];
  const choosingMatch = matches.length > 0 && !addSeparately;
  const checkingDirectory = !!contact && !!contactDirectoryStatus;
  const showingEditor = !choosingMatch && !checkingDirectory;
  useEffect(() => {
    generation.current++;
    if (visible) {
      setName("");
      setEmail("");
      setPhone("");
      setSource("custom");
      setContact(null);
      setAddSeparately(false);
      setMessage("");
      setSelecting(false);
    }
  }, [visible]);
  async function pick() {
    setSelecting(true);
    setMessage("");
    const current = generation.current;
    const result = await choosePhoneContact();
    if (current !== generation.current) return;
    setSelecting(false);
    if (result.status === "selected") {
      setContact(result.contact);
      setAddSeparately(false);
      setName(result.contact.name);
      setEmail(result.contact.emails[0] ?? "");
      setPhone(result.contact.phones[0] ?? "");
      setSource("contact");
      return;
    }
    if (contact) {
      setMessage(
        result.status === "cancelled"
          ? "No replacement contact selected."
          : "Could not choose another contact. You can try again.",
      );
      return;
    }
    setMessage(
      result.message || "No contact selected. You can enter details yourself.",
    );
  }
  async function save() {
    if (choosingMatch || checkingDirectory || selecting || busy) return;
    try {
      const fields = personFields({ name, email, phone, source });
      setMessage("");
      await onSave(fields);
    } catch (e) {
      setMessage((e as Error).message);
    }
  }
  function close() {
    if (!busy) {
      generation.current++;
      onClose();
    }
  }
  const title =
    choosingMatch && !checkingDirectory ? "Possible match" : "Add a person";
  const content = (
    <>
      {showingEditor && (
        <>
          <Text style={s.body}>
            Only a name is required. Adding someone won’t send an invitation.
          </Text>
          {!!note && <Text style={s.small}>{note}</Text>}
        </>
      )}
      {contactDirectoryStatus ? (
        <>
          <Text accessibilityRole="status" style={s.body}>
            {contactDirectoryStatus.loading
              ? "Loading saved people…"
              : "Load saved people before choosing a phone contact."}
          </Text>
          {!contactDirectoryStatus.loading && (
            <Button
              title="Reload people"
              secondary
              disabled={busy}
              onPress={contactDirectoryStatus.retry}
            />
          )}
        </>
      ) : (
        <Button
          title={
            selecting
              ? "Opening phone contacts…"
              : contact
                ? "Choose another contact"
                : "Choose phone contact"
          }
          secondary
          disabled={selecting || busy}
          onPress={() => void pick()}
        />
      )}
      {!!message && (
        <Text accessibilityRole="status" style={s.body}>
          {message}
        </Text>
      )}
      {choosingMatch && !checkingDirectory && (
        <>
          <Text accessibilityRole="status" style={s.body}>
            {contact?.name
              ? `${contact.name} shares contact details with saved people.`
              : "This contact shares details with saved people."}
          </Text>
          {matches.map((person, index) => {
            const details = [person.email, person.phone]
              .filter(Boolean)
              .join(" · ");
            const sameDetails = matches.some(
              (other) =>
                other.id !== person.id &&
                other.name === person.name &&
                other.email === person.email &&
                other.phone === person.phone,
            );
            const label = sameDetails
              ? `${person.name} (match ${index + 1}, saved ${new Date(person.createdAt).toLocaleDateString()})`
              : person.name;
            return (
              <View key={person.id} style={s.card}>
                <Text style={s.cardTitle}>{label}</Text>
                <Text style={s.body}>{details}</Text>
                <Button
                  title="Use saved person"
                  accessibilityLabel={`Use saved person, ${label}, ${details}`}
                  disabled={selecting || busy}
                  onPress={() => {
                    generation.current++;
                    onUseSavedPerson(person.id);
                  }}
                />
              </View>
            );
          })}
          <Button
            title="Add separately"
            secondary
            disabled={selecting || busy}
            onPress={() => setAddSeparately(true)}
          />
        </>
      )}
      {showingEditor && (
        <>
          {contact && !message && (
            <Text accessibilityRole="status" style={s.body}>
              Choose which contact details to keep.
            </Text>
          )}
          <Field
            editable={!busy && !selecting}
            label="Person name"
            value={name}
            onChangeText={setName}
            maxLength={100}
          />
          <Field
            editable={!busy && !selecting}
            label="Email · optional"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            maxLength={254}
          />
          {contact && contact.emails.length > 1 && (
            <>
              <Text style={s.label}>Contact email addresses</Text>
              <View style={s.row}>
                {contact.emails.map((item) => (
                  <Choice
                    key={item}
                    title={`Use ${item}`}
                    active={email === item}
                    disabled={selecting || busy}
                    onPress={() => setEmail(item)}
                  />
                ))}
              </View>
            </>
          )}
          <Field
            editable={!busy && !selecting}
            label="Phone · optional"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            maxLength={40}
          />
          {contact && contact.phones.length > 1 && (
            <>
              <Text style={s.label}>Contact phone numbers</Text>
              <View style={s.row}>
                {contact.phones.map((item) => (
                  <Choice
                    key={item}
                    title={`Use ${item}`}
                    active={phone === item}
                    disabled={selecting || busy}
                    onPress={() => setPhone(item)}
                  />
                ))}
              </View>
            </>
          )}
          <Text style={s.small}>
            Only the name, email and phone you choose are saved. Your address
            book, contact IDs and photos stay private.
          </Text>
          {!!error && (
            <Text accessibilityRole="alert" style={s.error}>
              {error}
            </Text>
          )}
          <Button
            large
            title={busy ? "Saving person…" : "Save person"}
            disabled={busy || selecting}
            onPress={() => void save()}
          />
        </>
      )}
    </>
  );
  return (
    <StackPage
      busy={busy}
      backLabel={backLabel}
      visible={visible}
      title={title}
      scrollKey={choosingMatch ? "matches" : "form"}
      onBack={close}
    >
      {content}
    </StackPage>
  );
}
