import { WizardProgress } from "../navigation/WizardProgress";
import { alphabetical, byPersonName } from "../people/order";
import { controlRadius } from "../appearance/shape";
import { StackPage } from "../navigation/StackPage";
import { money, type Currency } from "../currency/model";
import { palettes } from "../appearance/colors";
import type { AppColorScheme } from "../appearance/preference";
import React, { useEffect, useRef, useState } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import EventDateField from "../offline/EventDateField";
import {
  Button,
  ContextAction,
  Disclosure,
  Field,
  useUi,
  uiStyles,
} from "../offline/ui";
import PersonEditor, {
  type ContactDirectoryStatus,
} from "../people/PersonEditor";
import type { PersonInput, SavedPerson } from "../people/model";
import {
  buildEventSubmission,
  draftParticipantIds,
  newEventDraft,
  previewAllocations,
  type EventDraft,
  type EventSubmission,
} from "./draft";

export type EventWizardProps = {
  visible: boolean;
  expense?: boolean;
  suggestedDate?: string;
  vaultTitle: string;
  currency: Currency;
  rosterIds: string[];
  people: SavedPerson[];
  contactDirectoryStatus?: ContactDirectoryStatus;
  onClose: () => void;
  onSave: (
    submission: EventSubmission,
    percentages?: Record<string, string>,
  ) => Promise<boolean>;
  onCreatePerson: (input: PersonInput) => Promise<SavedPerson | null>;
  busy?: boolean;
  error?: string;
  retrying?: boolean;
};

const steps = ["Details", "People", "Split and review"] as const;

function Selection({
  label,
  detail,
  checked,
  role = "checkbox",
  disabled,
  onPress,
}: {
  label: string;
  detail?: string;
  checked: boolean;
  role?: "checkbox" | "radio";
  disabled?: boolean;
  onPress: () => void;
}) {
  const { scheme, c, s } = useUi();
  const styles = stylesByScheme[scheme];
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      accessibilityState={{ checked, disabled }}
      aria-checked={checked}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.selection,
        role === "checkbox" && styles.groupedSelection,
        (checked || pressed) && styles.selected,
        disabled && { opacity: 0.55 },
      ]}
    >
      <View style={styles.personText}>
        <Text style={s.label}>{label}</Text>
        {!!detail && <Text style={s.small}>{detail}</Text>}
      </View>
      <Ionicons
        name={
          role === "radio"
            ? checked
              ? "radio-button-on"
              : "radio-button-off"
            : checked
              ? "checkbox"
              : "square-outline"
        }
        color={c.accent}
        size={22}
        accessible={false}
      />
    </Pressable>
  );
}

export function EventWizard(props: EventWizardProps) {
  return props.visible ? <WizardSession {...props} /> : null;
}

export default EventWizard;

function WizardSession({
  expense = false,
  suggestedDate,
  vaultTitle,
  currency,
  rosterIds,
  people,
  contactDirectoryStatus,
  onClose,
  onSave,
  onCreatePerson,
  busy = false,
  error = "",
  retrying = false,
}: EventWizardProps) {
  const amountLabel = (minor: number) => money(minor, currency);
  const { scheme, c, s } = useUi();
  const styles = stylesByScheme[scheme];
  const [draft, setDraft] = useState<EventDraft>(() => ({
    ...newEventDraft(),
    ...(suggestedDate ? { date: suggestedDate } : {}),
    selectedPersonIds: [...new Set(rosterIds)]
      .filter((id) => people.some((person) => person.id === id))
      .slice(0, 99),
  }));
  const [step, setStep] = useState(0);
  const [editingDate, setEditingDate] = useState(false);
  const [addingPerson, setAddingPerson] = useState(false);
  const [createdPeople, setCreatedPeople] = useState<SavedPerson[]>([]);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const active = useRef(true);
  const mutation = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);

  const locked = busy || pending;
  const byId = new Map(people.map((person) => [person.id, person]));
  for (const person of createdPeople) {
    if (!byId.has(person.id)) byId.set(person.id, person);
  }
  const candidates = [...byId.values()];
  const roster = new Set(rosterIds);
  const members = [...roster].flatMap((id) => {
    const person = byId.get(id);
    return person ? [person] : [];
  });
  const savedPeople = candidates.filter((person) => !roster.has(person.id));
  const selected = new Set(draft.selectedPersonIds);
  const count = selected.size + Number(draft.includeMe);
  const payerNeedsReview =
    !draft.payerId ||
    (draft.payerId !== "self" &&
      (!selected.has(draft.payerId) || !byId.has(draft.payerId)));

  const preview =
    step === 2 ? previewAllocations(draft, candidates, currency) : null;
  let submission: EventSubmission | undefined;
  let reviewError = "";
  if (preview) {
    try {
      submission = buildEventSubmission(draft, candidates, currency);
    } catch (cause) {
      reviewError = (cause as Error).message;
    }
  }

  function update(change: Partial<EventDraft>) {
    if (locked) return;
    setMessage("");
    setDraft((current) => ({ ...current, ...change }));
  }

  function next() {
    if (locked || editingDate) return;
    try {
      if (step === 0) {
        buildEventSubmission(
          {
            ...newEventDraft(),
            title: draft.title,
            date: draft.date,
            amount: draft.amount,
          },
          [],
          currency,
        );
      } else {
        draftParticipantIds(draft, candidates);
        if (payerNeedsReview) return;
      }
      setMessage("");
      setStep(step + 1);
    } catch (cause) {
      setMessage((cause as Error).message);
    }
  }

  function togglePerson(id: string) {
    if (selected.has(id)) {
      update({
        selectedPersonIds: draft.selectedPersonIds.filter(
          (value) => value !== id,
        ),
        ...(draft.payerId === id ? { payerId: null } : {}),
      });
    } else if (count < 100) {
      update({ selectedPersonIds: [...draft.selectedPersonIds, id] });
    }
  }

  function useSavedPerson(personId: string) {
    setDraft((current) =>
      current.selectedPersonIds.includes(personId)
        ? current
        : {
            ...current,
            selectedPersonIds: [...current.selectedPersonIds, personId],
          },
    );
    setAddingPerson(false);
    setMessage("");
  }

  async function createPerson(input: PersonInput) {
    if (locked || mutation.current) return false;
    mutation.current = true;
    setPending(true);
    setMessage("");
    try {
      const person = await onCreatePerson(input);
      if (!active.current) return false;
      if (!person) {
        setMessage("Could not save this person. Try again.");
        return false;
      }
      setCreatedPeople((current) => [...current, person]);
      useSavedPerson(person.id);
      return true;
    } catch (cause) {
      if (active.current) setMessage((cause as Error).message);
      return false;
    } finally {
      mutation.current = false;
      if (active.current) setPending(false);
    }
  }

  async function save() {
    if (!submission || editingDate || locked || mutation.current) return;
    mutation.current = true;
    setPending(true);
    setMessage("");
    try {
      const saved = await onSave(
        submission,
        draft.splitMode === "percentage"
          ? Object.fromEntries(
              submission.participantIds.map((id) => [
                id,
                draft.percentages![id].trim(),
              ]),
            )
          : undefined,
      );
      if (!active.current) return;
      if (saved) onClose();
      else setMessage("Could not save the event. Try again.");
    } catch (cause) {
      if (active.current) setMessage((cause as Error).message);
    } finally {
      mutation.current = false;
      if (active.current) setPending(false);
    }
  }

  const personLabel = (id: string) =>
    id === "self" ? "You" : (byId.get(id)?.name ?? "Participant");
  const duplicates = new Map<string, SavedPerson[]>();
  for (const person of candidates) {
    const matches = duplicates.get(person.name);
    if (matches) matches.push(person);
    else duplicates.set(person.name, [person]);
  }
  const personDetail = (id: string) => {
    const person = byId.get(id);
    if (!person) return undefined;
    const matches = duplicates.get(person.name);
    if (
      (matches && matches.length > 1) ||
      person.name.normalize("NFKC").trim().toLocaleLowerCase() === "you"
    ) {
      return [
        person.email || person.phone,
        `Saved person ${candidates.findIndex((candidate) => candidate.id === id) + 1}`,
      ]
        .filter(Boolean)
        .join(" · ");
    }
    return undefined;
  };
  function personRows(group: SavedPerson[]) {
    return (
      <View style={s.list}>
        {byPersonName(group).map((person, index) => (
          <React.Fragment key={person.id}>
            {index > 0 && <View style={s.line} />}
            <Selection
              label={person.name}
              detail={personDetail(person.id)}
              checked={selected.has(person.id)}
              disabled={locked || (!selected.has(person.id) && count >= 100)}
              onPress={() => togglePerson(person.id)}
            />
          </React.Fragment>
        ))}
      </View>
    );
  }

  function back() {
    if (locked || mutation.current) return;
    setMessage("");
    if (step > 0) setStep(step - 1);
    else onClose();
  }
  function close() {
    if (!locked && !mutation.current) onClose();
  }

  const sheet = expense && Platform.OS === "ios";
  const visibleSteps = sheet
    ? [step]
    : steps.map((_, index) => index).slice(0, step + 1);
  return (
    <>
      {visibleSteps.map((pageStep) => (
        <StackPage
          key={sheet ? "expense" : steps[pageStep]}
          iosSheet={sheet}
          scrollKey={sheet ? pageStep : undefined}
          busy={locked}
          title={expense ? "Add expense" : "New event"}
          onBack={sheet ? close : back}
          footer={
            <View style={styles.footer}>
              {pageStep === 2 &&
                preview?.remainingMinor != null &&
                draft.splitMode === "manual" && (
                  <View
                    style={[s.row, { justifyContent: "space-between" }]}
                    accessibilityLiveRegion="polite"
                  >
                    <Text style={s.label}>
                      {preview.remainingMinor < 0
                        ? "Over-allocated"
                        : "Remaining to allocate"}
                    </Text>
                    <Text style={s.label}>
                      {amountLabel(Math.abs(preview.remainingMinor))}
                    </Text>
                  </View>
                )}
              <View style={[s.row, { justifyContent: "space-between" }]}>
                <ContextAction
                  title={sheet && pageStep > 0 ? "Back" : "Cancel"}
                  disabled={locked}
                  onPress={sheet && pageStep > 0 ? back : close}
                />
                {pageStep < 2 ? (
                  <Button
                    title="Next"
                    disabled={
                      locked ||
                      editingDate ||
                      (pageStep === 1 && payerNeedsReview)
                    }
                    onPress={next}
                  />
                ) : (
                  <Button
                    large
                    title={
                      locked
                        ? "Saving…"
                        : retrying
                          ? "Retry event save"
                          : expense
                            ? "Save expense"
                            : "Save event"
                    }
                    disabled={locked || !submission}
                    onPress={() => void save()}
                  />
                )}
              </View>
            </View>
          }
        >
          <WizardProgress
            steps={steps}
            currentIndex={pageStep}
            context={vaultTitle}
          />
          {pageStep === 0 && (
            <>
              <Field
                label={expense ? "Expense name" : "Event title"}
                value={draft.title}
                onChangeText={(title) => update({ title })}
                maxLength={100}
                editable={!locked}
              />
              <EventDateField
                label={expense ? "Expense date" : "Event date"}
                value={draft.date}
                onChange={(date) => update({ date })}
                onEditingChange={setEditingDate}
                disabled={locked}
              />
              <Field
                label={`Total amount (${currency})`}
                value={draft.amount}
                onChangeText={(amount) => update({ amount })}
                keyboardType="decimal-pad"
                inputMode="decimal"
                editable={!locked}
              />
              <View style={styles.selection}>
                <Text style={[s.label, styles.personText]}>
                  Partial payments
                </Text>
                <Switch
                  accessibilityLabel="Partial payments"
                  value={draft.partialPayments}
                  disabled={locked}
                  onValueChange={(partialPayments) =>
                    update({ partialPayments })
                  }
                  trackColor={{ false: c.switchTrack, true: c.action }}
                  ios_backgroundColor={c.switchTrack}
                  thumbColor={c.switchThumb}
                />
              </View>
            </>
          )}

          {pageStep === 1 && (
            <>
              <View style={styles.selection}>
                <Text style={[s.label, styles.personText]}>Include me</Text>
                <Switch
                  accessibilityLabel="Include me"
                  value={draft.includeMe}
                  disabled={locked || (!draft.includeMe && count >= 100)}
                  onValueChange={(includeMe) => update({ includeMe })}
                  trackColor={{ false: c.switchTrack, true: c.action }}
                  ios_backgroundColor={c.switchTrack}
                  thumbColor={c.switchThumb}
                />
              </View>
              <Text style={s.body} accessibilityLiveRegion="polite">
                {count === 1 ? "1 participant" : `${count} participants`}
                {count === 100 ? " · Maximum reached" : ""}
              </Text>
              {!!members.length && (
                <Disclosure
                  icon="people-outline"
                  title="Space members"
                  summary={`${members.filter((person) => selected.has(person.id)).length} selected`}
                  defaultExpanded
                >
                  {personRows(members)}
                </Disclosure>
              )}
              {!!savedPeople.length && (
                <Disclosure
                  title="Saved People"
                  summary={`${savedPeople.filter((person) => selected.has(person.id)).length} selected`}
                  defaultExpanded={!members.length}
                >
                  {personRows(savedPeople)}
                </Disclosure>
              )}
              <ContextAction
                title="Add a person"
                icon="person-add-outline"
                disabled={locked || count >= 100}
                onPress={() => {
                  setMessage("");
                  setAddingPerson(true);
                }}
              />
              <View style={styles.group}>
                <Text style={s.cardTitle} accessibilityRole="header">
                  Who paid?
                </Text>
                {payerNeedsReview && (
                  <Text accessibilityRole="alert" style={s.error}>
                    Choose a payer. A payer other than you must be a selected
                    participant.
                  </Text>
                )}
                {alphabetical(
                  ["self", ...draft.selectedPersonIds],
                  personLabel,
                ).map((id) => (
                  <Selection
                    role="radio"
                    key={id}
                    label={personLabel(id)}
                    detail={
                      id === "self" && !draft.includeMe
                        ? "Paying outside the split"
                        : personDetail(id)
                    }
                    checked={draft.payerId === id}
                    disabled={locked}
                    onPress={() => update({ payerId: id })}
                  />
                ))}
              </View>
            </>
          )}

          {pageStep === 2 && preview && (
            <>
              <View style={styles.summary}>
                <Text style={s.cardTitle}>{draft.title.trim()}</Text>
                <Text style={s.body}>
                  {draft.date} · Paid by{" "}
                  {draft.payerId ? personLabel(draft.payerId) : "—"}
                </Text>
                {!!preview.totalMinor && (
                  <Text style={s.amount}>
                    {amountLabel(preview.totalMinor)}
                  </Text>
                )}
              </View>
              <View style={styles.group}>
                <Text style={s.cardTitle} accessibilityRole="header">
                  Split method
                </Text>
                <Selection
                  role="radio"
                  label="Equal"
                  checked={draft.splitMode === "equal"}
                  disabled={locked}
                  onPress={() => update({ splitMode: "equal" })}
                />
                <Selection
                  role="radio"
                  label={expense ? "Proportional" : "Manual"}
                  checked={
                    draft.splitMode === (expense ? "percentage" : "manual")
                  }
                  disabled={locked}
                  onPress={() =>
                    update({ splitMode: expense ? "percentage" : "manual" })
                  }
                />
              </View>
              <View style={styles.group}>
                {draft.splitMode === "equal"
                  ? alphabetical(preview.allocations, (row) =>
                      personLabel(row.participantId),
                    ).map(({ participantId, shareMinor }) => (
                      <View key={participantId} style={styles.allocation}>
                        <View style={styles.personText}>
                          <Text style={s.label}>
                            {personLabel(participantId)}
                          </Text>
                          {!!personDetail(participantId) && (
                            <Text style={s.small}>
                              {personDetail(participantId)}
                            </Text>
                          )}
                        </View>
                        <Text style={s.label}>{amountLabel(shareMinor)}</Text>
                      </View>
                    ))
                  : draft.splitMode === "percentage"
                    ? alphabetical(preview.participantIds, personLabel).map(
                        (id) => (
                          <View key={id}>
                            <Field
                              label={`${personLabel(id)} share (%)`}
                              value={draft.percentages?.[id] ?? ""}
                              onChangeText={(value) =>
                                update({
                                  percentages: {
                                    ...draft.percentages,
                                    [id]: value,
                                  },
                                })
                              }
                              keyboardType="decimal-pad"
                              editable={!locked}
                            />
                            {preview.valid && (
                              <Text style={s.small}>
                                {amountLabel(
                                  preview.allocations.find(
                                    (row) => row.participantId === id,
                                  )!.shareMinor,
                                )}
                              </Text>
                            )}
                          </View>
                        ),
                      )
                    : alphabetical(preview.participantIds, personLabel).map(
                        (id) => (
                          <Field
                            key={id}
                            label={`${personLabel(id)} share (${currency})${personDetail(id) ? ` · ${personDetail(id)}` : ""}`}
                            value={
                              Object.prototype.hasOwnProperty.call(
                                draft.manualAmounts,
                                id,
                              )
                                ? draft.manualAmounts[id]
                                : ""
                            }
                            onChangeText={(value) =>
                              update({
                                manualAmounts: {
                                  ...draft.manualAmounts,
                                  [id]: value,
                                },
                              })
                            }
                            placeholder="0.00"
                            keyboardType="decimal-pad"
                            inputMode="decimal"
                            editable={!locked}
                          />
                        ),
                      )}
              </View>
              {!!reviewError && (
                <Text accessibilityRole="alert" style={s.error}>
                  {preview.errors.length ? preview.errors[0] : reviewError}
                </Text>
              )}
            </>
          )}
          {!addingPerson && !!(message || (pageStep === 2 && error)) && (
            <Text accessibilityRole="alert" style={s.error}>
              {(pageStep === 2 && error) || message}
            </Text>
          )}
          {pageStep === 1 && (
            <PersonEditor
              visible={addingPerson}
              onClose={() => {
                setAddingPerson(false);
                setMessage("");
              }}
              people={candidates}
              onUseSavedPerson={useSavedPerson}
              contactDirectoryStatus={contactDirectoryStatus}
              onSave={createPerson}
              busy={locked}
              error={error || message}
              note="Saving this person adds them to Saved People and selects them for this event."
            />
          )}
        </StackPage>
      ))}
    </>
  );
}

function createStyles(scheme: AppColorScheme) {
  const c = palettes[scheme];
  const s = uiStyles[scheme];
  return StyleSheet.create({
    group: { gap: 8 },
    footer: { gap: 8 },
    selection: {
      borderRadius: controlRadius,
      ...s.rowBetween,
      minHeight: 48,
      paddingHorizontal: 12,
      paddingVertical: 10,
      backgroundColor: c.surface,
    },
    groupedSelection: { borderRadius: 0 },
    selected: { backgroundColor: c.pale },
    personText: { flex: 1, minWidth: 0 },
    summary: {
      padding: 14,
      gap: 5,
      borderRadius: controlRadius,
      backgroundColor: c.highlight,
    },
    allocation: {
      ...s.rowBetween,
      minHeight: 44,
      paddingHorizontal: 4,
      borderBottomWidth: 1,
      borderBottomColor: c.line,
    },
  });
}

const stylesByScheme = {
  light: createStyles("light"),
  dark: createStyles("dark"),
};
