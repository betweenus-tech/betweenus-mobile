import { participantLabels } from "../events/participantLabels";
import { WizardProgress } from "../navigation/WizardProgress";
import ExpensePersonPicker from "../people/ExpensePersonPicker";
import { byPersonName } from "../people/order";
import SpaceTypePicker, { offlineSpaceTypes } from "../vaults/SpaceTypePicker";
import { StackPage } from "../navigation/StackPage";
import { usePageStack } from "../navigation/PageStack";
import CurrencySettings, { CurrencyField } from "../currency/CurrencySettings";
import {
  AmountEstimate,
  BalanceLines,
  BalanceTotals,
} from "../currency/Amounts";
import {
  amountInput,
  createValuation,
  exponent,
  LEGACY_CURRENCY,
  type Currency,
} from "../currency/model";
import { recordBalanceRows } from "./model";
import GeneralSettings from "../settings/GeneralSettings";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActionSheetIOS,
  ActivityIndicator,
  BackHandler,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { randomUUID } from "expo-crypto";
import { useAccountCurrency } from "../currency/useAccountCurrency";
import { accountLedger, type LedgerCommand } from "../ledger-api";
import { Ionicons } from "@expo/vector-icons";
import MobileShell, { Tab } from "../navigation/MobileShell";
import { localPeople, backPath, DetailPath } from "../navigation/people";
import { amountToMinor, money } from "../api";
import {
  emptyLedger,
  eventBalances,
  unpaidVaultSharesMinor,
  vaultBalanceRows,
  eventRemaining,
  historyFor,
  Ledger,
  LocalRecord,
  Payment,
  remaining,
  eventShares,
  text,
  validDate,
} from "./model";

import EventDateField from "./EventDateField";
import {
  Button,
  Choice,
  ContextAction,
  Disclosure,
  Field,
  NavigationRow,
  RowIcon,
  useUi,
  countLabel,
} from "./ui";
import SharedExpenseDetails from "./SharedExpenseDetails";
import LedgerOverview from "./LedgerOverview";
import MemberPicker from "../vaults/MemberPicker";
import { validateMemberIds } from "../vaults/roster";
import SavedPersonForm from "../people/SavedPersonForm";
import PersonEditor from "../people/PersonEditor";
import { savedPersonRecords } from "../people/records";
import {
  hasUnpaidPersonObligation,
  unpaidPersonDeletionMessage,
} from "../people/localMutations";
import { SavedPeopleList } from "../people/PeopleViews";
import {
  personFields,
  type SavedPerson,
  type PersonInput,
} from "../people/model";
import EventWizard from "../events/EventWizard";

import type { EventSubmission } from "../events/draft";
import { localCalendarDate, suggestedEventDate, weekdays } from "./eventDate";
type Form = "record" | "vault" | "roster" | "payment" | "vaultCurrency" | null;
const today = localCalendarDate;
const spaceSteps = ["Type", "Details", "Members"] as const;
export default function LedgerHome({
  token,
  email,
  identity,
  signOut,
  openRequests,
}: {
  token: string;
  email: string;
  identity: string;
  signOut: () => Promise<void>;
  openRequests: () => void;
}) {
  const { c, s, scheme } = useUi();
  const listRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const loadSequence = useRef(0);
  const revision = useRef(0);
  const latestToken = useRef(token);
  latestToken.current = token;
  const currency = useAccountCurrency(identity, token);
  const active = useRef(true);
  const saving = useRef(false);
  const [ledger, setLedger] = useState<Ledger>(emptyLedger);
  const currencySettings = currency.settings;
  const valuation = useMemo(
    () => createValuation(currencySettings),
    [currencySettings],
  );
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("home");
  const [paths, setPaths] = useState<Record<Tab, DetailPath>>({
    home: {},
    people: {},
    vaults: {},
    settings: {},
  });
  const path = paths[tab];
  const recordId = path.recordId;
  const vaultId = path.vaultId;
  const eventId = path.eventId;
  function updatePath(change: (path: DetailPath) => DetailPath) {
    setPaths((current) => ({ ...current, [tab]: change(current[tab]) }));
  }
  function setRecordId(value: string | null) {
    updatePath((p) => ({ ...p, recordId: value || undefined }));
  }
  function setVaultId(value: string | null) {
    updatePath(() => (value ? { vaultId: value } : {}));
  }
  function setEventId(value: string | null) {
    updatePath((p) => ({ ...p, eventId: value || undefined }));
  }
  const [archived, setArchived] = useState(false);
  const [personId, setPersonId] = useState<string | null>(null);
  const [form, setForm] = useState<Form>(null);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [draftCurrency, setDraftCurrency] = useState<Currency>("USD");
  const [date, setDate] = useState(today);
  const [editingRecordDate, setEditingRecordDate] = useState(false);
  const [wizardTarget, setWizardTarget] = useState<{
    vaultId: string;
    tab: Tab;
  } | null>(null);
  const wizardVault = ledger.vaults.find(
    (item) => item.id === wizardTarget?.vaultId,
  );
  const formStack = usePageStack();
  const [personEditor, setPersonEditor] = useState(false);
  const [confirmation, setConfirmation] = useState<
    "archive" | "deleteSpace" | "delete" | null
  >(null);
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [personForRoster, setPersonForRoster] = useState(false);
  const [recordPersonId, setRecordPersonId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [direction, setDirection] = useState<"lent" | "borrowed">("lent");
  const [spaceStep, setSpaceStep] = useState(0);
  const [weekday, setWeekday] = useState<number>();
  const [kind, setKind] = useState<Ledger["vaults"][number]["kind"]>("debt");
  const record = ledger.records.find((r) => r.id === recordId);
  const vault = ledger.vaults.find((v) => v.id === vaultId);
  const vaultDebts = ledger.records.filter(
    (r) => vault && r.vaultId === vault.id,
  );
  const personalExpenses = ledger.records.filter((record) => !record.vaultId);
  const recordVault = record?.vaultId
    ? ledger.vaults.find((v) => v.id === record.vaultId)
    : undefined;
  const event = vault?.events.find((e) => e.id === eventId);
  const vaultCurrency = vault?.currency ?? LEGACY_CURRENCY;
  const recordCurrency = record?.currency ?? LEGACY_CURRENCY;
  const paymentCurrency = record ? recordCurrency : vaultCurrency;
  const person = event?.participants.find((p) => p.id === personId);
  const savedPeople = ledger.people || [];
  const labels = useMemo(
    () => participantLabels(savedPeople, event?.participants),
    [savedPeople, event],
  );
  const payerLabel = event && labels.get(event.payerId);
  const selectedSavedPerson = savedPeople.find(
    (p) => p.id === path.savedPersonId,
  );
  const people = localPeople(
    ledger.records.filter(
      (record) => !record.personId && !record.formerPersonId,
    ),
  );
  const selectedPerson = people.find((p) => p.key === path.personKey);
  const linked = savedPersonRecords(ledger.records, selectedSavedPerson?.id);
  const deletedPersonRecords = ledger.records.filter(
    (record) => record.formerPersonId,
  );
  const deletionBlocked =
    !!selectedSavedPerson &&
    hasUnpaidPersonObligation(ledger, selectedSavedPerson.id);

  function cancelConfirmation() {
    if (!ready || busy || saving.current) return;
    setConfirmation(null);
    setError("");
  }

  function archivePrompt() {
    if (!vault) return;
    if (vault.trip)
      return {
        title: `End ${vault.title}?`,
        message:
          unpaidVaultSharesMinor(vault) > 0n
            ? "You can still record repayments. This space will archive when every share is paid."
            : "Every share is settled. Ending this space will archive it.",
        action: "End space",
      };
    const debtDue = vaultDebts.reduce(
      (sum, r) => sum + BigInt(remaining(r.amountMinor, r.payments)),
      0n,
    );
    const unpaid = unpaidVaultSharesMinor(vault) + debtDue;
    return {
      title: `Archive ${vault.title}?`,
      message:
        unpaid > 0n
          ? `Mark ${money(unpaid, vaultCurrency)} in unpaid ${debtDue ? "debts and shares" : "shares"} as paid? They stay paid if you reopen this space.`
          : "Everything is settled. You can reopen this space at any time.",
      action: unpaid > 0n ? "Mark paid and archive" : "Archive space",
    };
  }
  function spacePrompt(action: "archive" | "deleteSpace") {
    if (action === "archive") return archivePrompt();
    if (!vault?.archived) return;
    return {
      title: `Delete ${vault.title}?`,
      message:
        "This permanently deletes the space and all its expenses, events, debts and repayment history from your account. This cannot be undone.",
      action: "Delete permanently",
    };
  }
  function confirmSpaceAction(action: "archive" | "deleteSpace") {
    if (action === "archive") return changeArchiveState(true);
    if (!vault) return;
    void save({ type: "deleteSpace", id: vault.id }, () => {
      setConfirmation(null);
      setVaultId(null);
      if (tab === "vaults") setArchived(true);
    });
  }
  function requestSpaceAction(action: "archive" | "deleteSpace") {
    const prompt = spacePrompt(action);
    if (!prompt || saving.current) return;
    setError("");
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title: prompt.title,
          message: prompt.message,
          options: [prompt.action, "Cancel"],
          destructiveButtonIndex: 0,
          cancelButtonIndex: 1,
          userInterfaceStyle: scheme,
        },
        (index) => {
          if (index === 0 && active.current) confirmSpaceAction(action);
        },
      );
    } else setConfirmation(action);
  }
  function changeArchiveState(archived: boolean) {
    if (!vault) return;
    void save({ type: "archive", id: vault.id, archived }, () =>
      setConfirmation(null),
    );
  }

  async function submitPersonDeletion() {
    if (!selectedSavedPerson) return;
    const personId = selectedSavedPerson.id;
    await save({ type: "deletePerson", id: personId }, () => {
      setConfirmation(null);
      setPaths((current) => ({ ...current, people: {} }));
    });
  }
  async function load() {
    const sequence = ++loadSequence.current;
    setBusy(true);
    setError("");
    try {
      const saved = await accountLedger(latestToken.current);
      if (active.current && sequence === loadSequence.current) {
        revision.current = saved.revision;
        setLedger(saved.ledger);
        setReady(true);
      }
    } catch {
      if (active.current && sequence === loadSequence.current)
        setError(
          "Could not load your account records. Check your connection and try again.",
        );
    } finally {
      if (active.current && sequence === loadSequence.current) setBusy(false);
    }
  }
  useEffect(() => {
    active.current = true;
    void load();
    return () => {
      active.current = false;
      loadSequence.current++;
    };
  }, []);
  async function save(command: LedgerCommand, after?: (saved: Ledger) => void) {
    if (!ready || busy || saving.current) return;
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      const saved = await accountLedger(latestToken.current, {
        revision: revision.current,
        command,
      });
      if (active.current) {
        revision.current = saved.revision;
        setLedger(saved.ledger);
        after?.(saved.ledger);
      }
    } catch (e) {
      if (active.current && !form && !backPath(path))
        listRef.current?.scrollTo({ y: 0, animated: true });
      if (active.current)
        setError(
          `${(e as Error).message} If you’re unsure whether this saved, close the form and reload Home before retrying.`,
        );
    } finally {
      saving.current = false;
      if (active.current) setBusy(false);
    }
  }
  function openForm(next: Form, forPerson?: SavedPerson) {
    setError("");
    setName(forPerson?.name || "");
    setRecordPersonId(forPerson?.id || null);
    setAmount("");
    setDraftCurrency(
      next === "vaultCurrency" || (next === "record" && vault)
        ? vaultCurrency
        : currencySettings.mainCurrency,
    );
    setDate(today());
    setNote("");
    setDirection("lent");
    setKind("debt");
    setSpaceStep(0);
    setWeekday(undefined);
    setMemberIds(next === "roster" ? [...(vault?.memberIds || [])] : []);
    setForm(next);
  }
  function close() {
    if (busy) return;
    setError("");
    if (personEditor) {
      setPersonEditor(false);
      return;
    }
    if (form) {
      setForm(null);
      return;
    }
    const parent = backPath(path);
    if (parent) updatePath(() => parent);
  }
  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        if (formStack.hasPage()) return false;
        if (busy) return true;
        if (form === "roster") {
          close();
          return true;
        }
        if (form || personEditor || confirmation) return false;
        const parent = backPath(path);
        if (parent) {
          setError("");
          updatePath(() => parent);
          return true;
        }
        if (tab !== "home") {
          setTab("home");
          return true;
        }
        return false;
      },
    );
    return () => subscription.remove();
  }, [tab, path, form, busy, personEditor, confirmation]);
  function finishPersonEditor(personId: string) {
    setPersonEditor(false);
    if (personForRoster)
      setMemberIds((previous) =>
        previous.length < 100 && !previous.includes(personId)
          ? [...previous, personId]
          : previous,
      );
  }
  async function addPerson(input: PersonInput) {
    const id = randomUUID();
    let success = false;
    await save({ type: "addPerson", id, details: personFields(input) }, () => {
      success = true;
      finishPersonEditor(id);
    });
    return success;
  }
  async function createWizardPerson(
    input: PersonInput,
  ): Promise<SavedPerson | null> {
    const id = randomUUID();
    let result: SavedPerson | null = null;
    await save(
      { type: "addPerson", id, details: personFields(input) },
      (saved) => {
        result = saved.people?.find((p) => p.id === id) ?? null;
      },
    );
    return result;
  }
  async function saveWizardEvent(
    input: EventSubmission,
    percentages?: Record<string, string>,
  ) {
    if (!wizardTarget) return false;
    const target = wizardTarget;
    const eventId = randomUUID();
    let success = false;
    await save(
      {
        type: "addEvent",
        id: target.vaultId,
        event: { ...input, clientRequestId: eventId },
        percentages,
      },
      () => {
        success = true;
        setWizardTarget(null);
        setPaths((current) => ({
          ...current,
          [target.tab]: { vaultId: target.vaultId, eventId },
        }));
        setTab(target.tab);
      },
    );
    return success;
  }
  function minor(currency: Currency) {
    const value = amountToMinor(amount, currency);
    if (value === null) {
      const places = exponent(currency);
      throw new Error(
        `Enter a positive ${currency} amount with ${places ? `up to ${places} decimal places` : "no decimal places"}.`,
      );
    }
    return value;
  }
  async function submit() {
    try {
      if (form === "record") {
        const newRecord = {
          id: randomUUID(),
          name: text(name, "Name", 100),
          ...(vault ? { vaultId: vault.id } : {}),
          ...(recordPersonId ? { personId: recordPersonId } : {}),
          direction,
          amountMinor: minor(draftCurrency),
          currency: draftCurrency,
          date: validDate(date),
          note: note.trim(),
        };
        if (newRecord.note.length > 500)
          throw new Error("Keep the note within 500 characters.");
        await save({ type: "addRecord", record: newRecord }, () =>
          setForm(null),
        );
      } else if (form === "vault") {
        const newVault = {
          id: randomUUID(),
          title: text(name, "Space name", 100),
          memberIds: validateMemberIds(
            memberIds,
            savedPeople.map((person) => person.id),
          ),
          kind,
          weekday: kind === "permanent" ? weekday : undefined,
          currency: draftCurrency,
        };
        await save({ type: "addSpace", space: newVault }, () => {
          setForm(null);
          setPaths((current) => ({
            ...current,
            [tab]: { vaultId: newVault.id },
          }));
        });
      } else if (form === "vaultCurrency" && vault) {
        await save(
          { type: "setCurrency", id: vault.id, currency: draftCurrency },
          () => setForm(null),
        );
      } else if (form === "roster" && vault) {
        await save({ type: "setMembers", id: vault.id, memberIds }, () =>
          setForm(null),
        );
      } else if (form === "payment") {
        const value = minor(paymentCurrency);
        const target = record
          ? { recordId: record.id }
          : vault && event && person
            ? { vaultId: vault.id, eventId: event.id, personId: person.id }
            : null;
        if (target)
          await save({ type: "pay", target, amountMinor: value }, () =>
            setForm(null),
          );
      }
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function undo(paymentId: string, targetPersonId?: string) {
    const target = record
      ? { recordId: record.id }
      : vault && event && targetPersonId
        ? { vaultId: vault.id, eventId: event.id, personId: targetPersonId }
        : null;
    if (target) void save({ type: "undo", target, paymentId });
  }
  function history(payments: Payment[], targetPersonId?: string) {
    return payments.length ? (
      <View>
        {payments.map((p) => (
          <View key={p.id} style={s.history}>
            <View style={[s.row, { justifyContent: "space-between" }]}>
              <Text style={s.label}>
                {p.amountMinor < 0
                  ? "Correction"
                  : p.source === "archive"
                    ? "Marked paid on archive"
                    : "Payment recorded"}{" "}
                · {money(Math.abs(p.amountMinor), paymentCurrency)}
              </Text>
              {p.amountMinor > 0 &&
                !payments.some((c) => c.reversesId === p.id) &&
                !(recordVault?.archived || vault?.archived) && (
                  <ContextAction
                    title="Undo payment"
                    accessibilityLabel={
                      targetPersonId
                        ? `Undo payment · ${labels.get(targetPersonId)}`
                        : undefined
                    }
                    icon="arrow-undo-outline"
                    disabled={busy}
                    onPress={() => undo(p.id, targetPersonId)}
                  />
                )}
            </View>
            <Text style={s.small}>
              {new Date(p.createdAt).toLocaleString()}
              {p.reversesId ? " · Original payment reversed" : ""}
            </Text>
          </View>
        ))}
      </View>
    ) : (
      <Text style={s.small}>No payments recorded yet.</Text>
    );
  }
  const paymentDue = record
    ? remaining(record.amountMinor, record.payments)
    : event && person
      ? eventRemaining(event, person.id)
      : 0;
  const formTitle =
    form && form !== "roster"
      ? {
          record: vault ? "Add expense" : "Add personal expense",
          vault: "Create a space",
          vaultCurrency: "Change space currency",
          payment: "Record a payment",
        }[form]
      : event
        ? "Event details"
        : vault
          ? "Space details"
          : "Personal record";
  function recordList(rows: LocalRecord[]) {
    return (
      <View style={s.list}>
        {rows.map((r, index) => (
          <React.Fragment key={r.id}>
            {index > 0 && <View style={s.line} />}
            {recordRow(r)}
          </React.Fragment>
        ))}
      </View>
    );
  }
  function recordRow(r: LocalRecord) {
    const currency = r.currency ?? LEGACY_CURRENCY;
    const due = remaining(r.amountMinor, r.payments);
    return (
      <NavigationRow
        icon="receipt-outline"
        title={r.name}
        subtitle={
          <>
            <Text style={s.small}>
              {r.direction === "lent" ? "Owes you" : "You owe"} · {r.date}
              {due === 0 ? " · Settled" : ""}
            </Text>
            {!!r.note && (
              <Text numberOfLines={1} style={s.small}>
                {r.note}
              </Text>
            )}
          </>
        }
        trailing={
          <>
            <Text
              style={[
                s.label,
                {
                  textAlign: "right",
                  color:
                    due === 0
                      ? c.ink
                      : r.direction === "lent"
                        ? c.accent
                        : c.payable,
                },
              ]}
            >
              {money(due, currency)}
            </Text>
            <AmountEstimate
              minor={due}
              currency={currency}
              valuation={valuation}
            />
          </>
        }
        onPress={() => {
          setError("");
          setRecordId(r.id);
        }}
      />
    );
  }
  function vaultRow(v: Ledger["vaults"][number]) {
    const currency = v.currency ?? LEGACY_CURRENCY;
    const debts = ledger.records.filter((r) => r.vaultId === v.id);
    const count =
      v.kind === "debt"
        ? countLabel(debts.length, "debt")
        : countLabel(
            v.events.length,
            v.kind === "permanent" ? "event" : "expense",
          );
    const balance = createValuation({
      mainCurrency: currency,
      rates: [],
    }).balances([...recordBalanceRows(debts), ...vaultBalanceRows([v])]);
    return (
      <NavigationRow
        icon={offlineSpaceTypes.find((type) => type.value === v.kind)!.icon}
        key={v.id}
        title={v.title}
        subtitle={
          <>
            <Text style={s.small}>
              {count}
              {v.archived
                ? " · Archived"
                : v.ended
                  ? " · Awaiting repayment"
                  : ""}
            </Text>
            <BalanceTotals totals={balance} />
          </>
        }
        onPress={() => {
          setError("");
          setVaultId(v.id);
        }}
      />
    );
  }
  const managing = form === "roster";
  const memberPicker = (
    <MemberPicker
      people={savedPeople}
      selectedIds={memberIds}
      onChange={setMemberIds}
      disabled={busy}
      onAddPerson={() => {
        setError("");
        setPersonForRoster(true);
        setPersonEditor(true);
      }}
    />
  );
  const addPersonEditor = (
    <PersonEditor
      visible={personEditor}
      backLabel={managing ? "Back to manage members" : undefined}
      onClose={managing ? close : () => setPersonEditor(false)}
      people={savedPeople}
      onUseSavedPerson={(personId) => {
        finishPersonEditor(personId);
        if (!personForRoster) updatePath(() => ({ savedPersonId: personId }));
      }}
      onSave={addPerson}
      note={
        personForRoster
          ? "Saving this person keeps them in People even if you cancel the space form."
          : undefined
      }
      busy={busy}
      error={error}
    />
  );
  const spaceAction =
    confirmation === "archive" || confirmation === "deleteSpace"
      ? confirmation
      : null;
  const spaceSheet = spaceAction && spacePrompt(spaceAction);
  const detailError = !!error && !form && !confirmation && (
    <Text accessibilityRole="alert" style={s.error}>
      {error}
    </Text>
  );
  const hasDetails = !!record || !!vault || !!path.personalSpace;
  return (
    <MobileShell
      tab={tab}
      onTabChange={(next) => {
        if (saving.current || confirmation) return;
        setForm(null);
        setPersonEditor(false);
        setWizardTarget(null);
        if (next === "home" || next === "people" || next === "vaults") {
          setPaths((current) => ({ ...current, [next]: {} }));
          if (next === "vaults") setArchived(false);
          listRef.current?.scrollTo({ y: 0, animated: false });
        }
        setError("");
        setTab(next);
      }}
      addAction={
        (tab === "home" || tab === "vaults") && !hasDetails
          ? {
              label: tab === "vaults" ? "Create space" : "Add personal expense",
              onPress: () => openForm(tab === "vaults" ? "vault" : "record"),
              disabled: !ready || busy,
            }
          : undefined
      }
      tabsDisabled={saving.current || !!confirmation}
    >
      <ScrollView
        ref={listRef}
        key={tab}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          s.page,
          (tab === "home" || tab === "vaults") && { paddingBottom: 88 },
        ]}
      >
        {!!error && !form && !confirmation && (
          <Text accessibilityRole="alert" style={s.error}>
            {error}
          </Text>
        )}
        {!ready && busy && <ActivityIndicator color={c.accent} />}
        {!ready && !busy && (
          <Button title="Retry opening records" onPress={() => void load()} />
        )}
        {tab === "home" && ready && !!currency.unavailable && (
          <Text accessibilityRole="alert" style={s.error}>
            {currency.unavailable}
          </Text>
        )}
        {tab === "home" && ready && (
          <LedgerOverview
            ledger={ledger}
            valuation={valuation}
            ready={ready}
            busy={busy}
            onCreateVault={() => openForm("vault")}
            onEvent={(vaultId, eventId) =>
              updatePath(() => ({ vaultId, eventId, eventFromHome: true }))
            }
            onRecord={(recordId) => {
              setError("");
              setRecordId(recordId);
            }}
          />
        )}
        {tab === "home" && (
          <>
            <View style={s.list}>
              <NavigationRow
                icon="swap-horizontal-outline"
                title="Shared requests"
                subtitle="Confirmed debts, invitations and shared spaces"
                disabled={saving.current}
                onPress={openRequests}
              />
            </View>
            {ready && (
              <ContextAction
                title="Reload records"
                icon="refresh"
                disabled={busy}
                onPress={() => {
                  void load();
                  void currency.reload();
                }}
              />
            )}
          </>
        )}
        {tab === "people" && (
          <>
            <SavedPeopleList
              people={savedPeople}
              disabled={!ready || busy}
              onAdd={() => {
                setError("");
                setPersonForRoster(false);
                setPersonEditor(true);
              }}
              onSelect={(savedPersonId) =>
                updatePath(() => ({ savedPersonId }))
              }
            />
            <View style={[s.row, { justifyContent: "space-between" }]}>
              <Text accessibilityRole="header" style={s.section}>
                People from past expenses
              </Text>
              <ContextAction
                icon="add"
                title="Add debt"
                disabled={!ready || busy}
                onPress={() => openForm("record")}
              />
            </View>
            {people.length > 0 ? (
              <View style={s.list}>
                {byPersonName(people).map((person, index) => (
                  <React.Fragment key={person.key}>
                    {index > 0 && <View style={s.line} />}
                    <NavigationRow
                      icon="person-outline"
                      title={person.name}
                      subtitle={`${person.records.length} ${person.records.length === 1 ? "record" : "records"}`}
                      onPress={() =>
                        updatePath(() => ({ personKey: person.key }))
                      }
                    />
                  </React.Fragment>
                ))}
              </View>
            ) : (
              <Text style={s.body}>No names from past expenses.</Text>
            )}
            <Text style={s.small}>
              Expenses entered by name are grouped here.
            </Text>
            {deletedPersonRecords.length > 0 && (
              <Disclosure title="Records for deleted people">
                {recordList(deletedPersonRecords)}
              </Disclosure>
            )}
          </>
        )}
        {tab === "vaults" && (
          <>
            <Text accessibilityRole="header" style={s.title}>
              Spaces
            </Text>
            <View style={s.row}>
              <Choice
                title="Active spaces"
                active={!archived}
                onPress={() => setArchived(false)}
              />
              <Choice
                title="Archived spaces"
                active={archived}
                onPress={() => setArchived(true)}
              />
            </View>
            {offlineSpaceTypes.map((type) => {
              const rows = ledger.vaults.filter(
                (item) =>
                  item.kind === type.value && item.archived === archived,
              );
              const personal = !archived && type.value === "debt";
              if (archived && !rows.length) return null;
              return (
                <View key={type.value} style={{ gap: 8 }}>
                  <Text accessibilityRole="header" style={s.section}>
                    {type.label}
                  </Text>
                  {personal || rows.length > 0 ? (
                    <View style={s.list}>
                      {personal && (
                        <NavigationRow
                          icon="wallet-outline"
                          title="Personal"
                          subtitle="Default debt space"
                          onPress={() =>
                            updatePath(() => ({ personalSpace: true }))
                          }
                        />
                      )}
                      {rows.map((item, index) => (
                        <React.Fragment key={item.id}>
                          {(index > 0 || personal) && <View style={s.line} />}
                          {vaultRow(item)}
                        </React.Fragment>
                      ))}
                    </View>
                  ) : (
                    <Text style={s.small}>
                      {type.value === "permanent"
                        ? "No recurring events yet."
                        : "No shared expense spaces yet."}
                    </Text>
                  )}
                </View>
              );
            })}
            {archived && !ledger.vaults.some((v) => v.archived) && (
              <View style={s.empty}>
                <Ionicons name="layers-outline" size={32} color={c.accent} />
                <Text style={s.cardTitle}>Nothing archived</Text>
                <Text style={[s.body, { textAlign: "center" }]}>
                  Archived spaces will appear here.
                </Text>
              </View>
            )}
          </>
        )}
        {tab === "settings" && (
          <>
            <CurrencySettings
              settings={currencySettings}
              unavailable={currency.unavailable}
              save={currency.save}
              onRetry={() => void currency.reload()}
            />
            <GeneralSettings
              account={email}
              storage="Your records are saved to your account. You need an internet connection to load or change them."
            >
              <Button
                secondary
                title="Sign out"
                disabled={saving.current}
                onPress={() => void signOut()}
              />
            </GeneralSettings>
          </>
        )}

        {busy && ready && <ActivityIndicator color={c.accent} />}
      </ScrollView>

      {tab === "people" && selectedSavedPerson && (
        <SavedPersonForm
          key={selectedSavedPerson.id}
          person={selectedSavedPerson}
          saveError={confirmation ? undefined : error}
          busy={busy}
          onClose={close}
          onSave={(details) =>
            save(
              {
                type: "editPerson",
                id: selectedSavedPerson.id,
                details: {
                  name: details.name,
                  email: details.email,
                  phone: details.phone,
                },
              },
              () => updatePath(() => ({})),
            )
          }
          deletionReason={
            deletionBlocked ? unpaidPersonDeletionMessage : undefined
          }
          onDelete={() => {
            Keyboard.dismiss();
            setError("");
            setConfirmation("delete");
          }}
        >
          <Disclosure icon="receipt-outline" title="Debts and records">
            <ContextAction
              title="Add debt for this person"
              icon="add"
              onPress={() => openForm("record", selectedSavedPerson)}
            />
            <View style={[s.card, { backgroundColor: c.pale }]}>
              <BalanceTotals
                totals={valuation.balances(recordBalanceRows(linked.records))}
              />
            </View>
            <Text style={s.section}>Personal records</Text>
            {linked.records.length ? (
              recordList(linked.records)
            ) : (
              <Text style={s.body}>No personal records for this person.</Text>
            )}
          </Disclosure>
          {/* Present from the visible native page. The ledger root is covered here. */}
          {confirmation === "delete" && (
            <Modal
              transparent
              animationType="slide"
              onRequestClose={cancelConfirmation}
            >
              <View
                style={{
                  flex: 1,
                  justifyContent: "center",
                  alignItems: "center",
                  padding: 24,
                  backgroundColor: "rgba(0,0,0,0.5)",
                }}
              >
                <View
                  accessibilityViewIsModal
                  style={[
                    s.card,
                    { width: "100%", maxWidth: 340, padding: 20, gap: 16 },
                  ]}
                >
                  <Text accessibilityRole="header" style={s.section}>
                    Delete {selectedSavedPerson.name}?
                  </Text>
                  {!!error && (
                    <Text accessibilityRole="alert" style={s.error}>
                      {error}
                    </Text>
                  )}
                  <View style={{ flexDirection: "row", gap: 12 }}>
                    <View style={{ flex: 1 }}>
                      <Button
                        title="No"
                        secondary
                        disabled={busy}
                        onPress={cancelConfirmation}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Button
                        title="Yes"
                        destructive
                        disabled={busy}
                        onPress={() => void submitPersonDeletion()}
                      />
                    </View>
                  </View>
                </View>
              </View>
            </Modal>
          )}
        </SavedPersonForm>
      )}
      {tab === "people" && selectedPerson && (
        <StackPage
          key={selectedPerson.key}
          kind="detail"
          title={selectedPerson.name}
          backLabel="Back to People"
          onBack={close}
          busy={busy}
        >
          <ContextAction
            title="Add debt for this person"
            icon="add"
            onPress={() => {
              openForm("record");
              setName(selectedPerson.name);
            }}
            disabled={!ready || busy}
          />
          <View style={[s.card, { backgroundColor: c.pale }]}>
            <BalanceTotals
              totals={valuation.balances(
                recordBalanceRows(selectedPerson.records),
              )}
            />
          </View>
          <Text style={s.small}>
            Records with matching names are grouped here.
          </Text>
          <Text style={s.section}>
            Personal records · {selectedPerson.records.length}
          </Text>
          {recordList(selectedPerson.records)}
        </StackPage>
      )}
      {path.personalSpace && (
        <StackPage
          kind="detail"
          title="Personal"
          backLabel="Back to Spaces"
          onBack={close}
          busy={busy}
        >
          <BalanceTotals
            totals={valuation.balances(recordBalanceRows(personalExpenses))}
          />
          <ContextAction
            title="Add personal expense"
            icon="add"
            disabled={!ready || busy}
            onPress={() => openForm("record")}
          />
          {personalExpenses.length > 0 ? (
            recordList(personalExpenses)
          ) : (
            <Text style={s.body}>No personal expenses yet.</Text>
          )}
        </StackPage>
      )}
      {vault && !path.eventFromHome && (
        <StackPage
          key={vault.id}
          kind="detail"
          title={vault.title}
          backLabel={tab === "home" ? "Back to Home" : "Back to Spaces"}
          onBack={close}
          busy={busy}
        >
          <Text style={s.small}>
            {offlineSpaceTypes.find((type) => type.value === vault.kind)!.label}{" "}
            · {vaultCurrency}
            {vault.archived
              ? " · Archived"
              : vault.ended
                ? " · Awaiting repayment"
                : ""}
            {vault.weekday !== undefined
              ? ` · Every ${weekdays[vault.weekday]}`
              : ""}
          </Text>
          {!vault.archived &&
            !vault.ended &&
            !vault.events.length &&
            !vaultDebts.length && (
              <ContextAction
                title="Change space currency"
                disabled={busy}
                onPress={() => openForm("vaultCurrency")}
              />
            )}
          {vault.kind === "temporary" ? (
            <SharedExpenseDetails
              vault={vault}
              people={savedPeople}
              busy={busy}
              onAdd={() => {
                setError("");
                setWizardTarget({ vaultId: vault.id, tab });
              }}
              onSelect={setEventId}
            />
          ) : (
            <View style={[s.card, { backgroundColor: c.pale }]}>
              <BalanceTotals
                totals={valuation.balances([
                  ...recordBalanceRows(vaultDebts),
                  ...vaultBalanceRows([vault]),
                ])}
              />
            </View>
          )}
          {vault.kind === "debt" && (
            <>
              <View style={s.rowBetween}>
                <Text accessibilityRole="header" style={s.section}>
                  Debts · {vaultDebts.length}
                </Text>
                {!vault.archived && (
                  <ContextAction
                    title="Add debt"
                    icon="add"
                    disabled={busy}
                    onPress={() => openForm("record")}
                  />
                )}
              </View>
              {vaultDebts.length > 0 ? (
                recordList(vaultDebts)
              ) : (
                <Text style={s.body}>No debts yet.</Text>
              )}
            </>
          )}
          {vault.kind === "permanent" && (
            <>
              <View style={s.rowBetween}>
                <Text
                  accessibilityRole="header"
                  style={[s.section, { flexShrink: 1 }]}
                >
                  Events · {vault.events.length}
                </Text>
                {!vault.archived && !vault.ended && (
                  <ContextAction
                    title="Add event"
                    icon="add"
                    disabled={busy}
                    onPress={() => {
                      setError("");
                      setWizardTarget({ vaultId: vault.id, tab });
                    }}
                  />
                )}
              </View>
              {vault.events.length > 0 ? (
                <View style={s.list}>
                  {vault.events.map((item, index) => {
                    const balance = eventBalances(item);
                    return (
                      <React.Fragment key={item.id}>
                        {index > 0 && <View style={s.line} />}
                        <NavigationRow
                          icon="calendar-outline"
                          title={item.title}
                          subtitle={
                            <>
                              <Text style={s.small}>
                                {item.date} ·{" "}
                                {countLabel(
                                  item.participants.length,
                                  "person",
                                  "people",
                                )}
                              </Text>
                              <Text style={s.small}>
                                Original expense ·{" "}
                                {money(item.totalMinor, vaultCurrency)}
                              </Text>
                              <View
                                style={[s.row, { columnGap: 10, rowGap: 3 }]}
                              >
                                <BalanceLines
                                  balance={balance}
                                  currency={vaultCurrency}
                                />
                              </View>
                            </>
                          }
                          onPress={() => setEventId(item.id)}
                        />
                      </React.Fragment>
                    );
                  })}
                </View>
              ) : (
                <Text style={s.body}>No events yet.</Text>
              )}
            </>
          )}
          <Disclosure
            icon="people-outline"
            title={`Space members · ${vault.memberIds?.length || 0}`}
          >
            <Text style={s.small}>
              Membership does not invite anyone or grant access.
            </Text>
            {vault.memberIds === undefined && (
              <Text style={s.body}>
                This earlier space has no roster. Its event participants are
                kept.
              </Text>
            )}
            {byPersonName(
              savedPeople.filter((member) =>
                vault.memberIds?.includes(member.id),
              ),
            ).map((member) => (
              <View key={member.id} style={s.history}>
                <Text style={s.cardTitle}>{member.name}</Text>
                <Text style={s.small}>
                  {member.email || member.phone || "Saved person"}
                </Text>
              </View>
            ))}
            {!vault.archived && !vault.ended && (
              <ContextAction
                title="Manage members"
                onPress={() => openForm("roster")}
                disabled={busy}
              />
            )}
          </Disclosure>
          <View style={s.row}>
            <ContextAction
              title={
                vault.archived
                  ? "Reactivate space"
                  : vault.trip
                    ? vault.ended
                      ? "Reopen space"
                      : "End space"
                    : "Archive space"
              }
              icon={
                vault.archived || vault.ended
                  ? "refresh-outline"
                  : "archive-outline"
              }
              disabled={busy}
              onPress={() => {
                if (vault.archived || vault.ended) changeArchiveState(false);
                else requestSpaceAction("archive");
              }}
            />
            {vault.archived && (
              <ContextAction
                title="Delete permanently"
                icon="trash-outline"
                danger
                disabled={busy}
                onPress={() => requestSpaceAction("deleteSpace")}
              />
            )}
          </View>
          {detailError}
        </StackPage>
      )}
      {event && vault && (
        <StackPage
          key={event.id}
          kind="detail"
          title={event.title}
          backLabel={path.eventFromHome ? "Back to Home" : "Back to space"}
          onBack={close}
          busy={busy}
        >
          <Text style={s.body}>
            {event.date} · Paid by {payerLabel}
          </Text>
          <View style={[s.card, { backgroundColor: c.pale }]}>
            <BalanceLines
              balance={eventBalances(event)}
              currency={vaultCurrency}
            />
            <Text style={s.small}>
              Original expense · {money(event.totalMinor, vaultCurrency)}
            </Text>
            <Text style={s.small}>
              {event.participants.length}{" "}
              {event.percentages
                ? "proportional"
                : event.splitMode === "manual"
                  ? "manual"
                  : "equal"}{" "}
              {event.participants.length === 1 ? "share" : "shares"}. Your own
              share{" "}
              {money(
                eventShares(event)[
                  event.participants.find((p) => p.isSelf)?.id || ""
                ] || 0,
                vaultCurrency,
              )}{" "}
              is never added to what others owe you.
            </Text>
          </View>
          <Text style={s.section}>Participants & payments</Text>
          {byPersonName(event.participants).map((p) => (
            <View key={p.id} style={[s.history, { paddingHorizontal: 12 }]}>
              <View style={[s.row, { justifyContent: "space-between" }]}>
                <Text style={[s.cardTitle, { flexShrink: 1 }]}>
                  {labels.get(p.id)}
                </Text>
                <Text style={s.label}>
                  {p.id === event.payerId
                    ? "Payer"
                    : money(eventRemaining(event, p.id), vaultCurrency)}
                </Text>
              </View>
              <Text style={s.small}>
                Share {money(eventShares(event)[p.id], vaultCurrency)}
                {event.percentages ? ` (${event.percentages[p.id]}%)` : ""}
                {p.id !== event.payerId
                  ? ` · ${eventRemaining(event, p.id) === 0 ? "Paid in full" : "remaining to payer"}`
                  : " · Paid the original expense"}
              </Text>
              {p.id !== event.payerId &&
                eventRemaining(event, p.id) > 0 &&
                !vault.archived && (
                  <ContextAction
                    title={
                      event.partialPayments === false
                        ? "Paid"
                        : `Record payment · ${labels.get(p.id)}`
                    }
                    accessibilityLabel={
                      event.partialPayments === false
                        ? `Mark ${p.isSelf ? "your share" : labels.get(p.id)} paid`
                        : undefined
                    }
                    icon="checkmark"
                    disabled={busy}
                    onPress={() => {
                      if (event.partialPayments === false) {
                        void save({
                          type: "pay",
                          target: {
                            vaultId: vault.id,
                            eventId: event.id,
                            personId: p.id,
                          },
                          amountMinor: eventRemaining(event, p.id),
                        });
                        return;
                      }
                      setPersonId(p.id);
                      openForm("payment");
                    }}
                  />
                )}
              {p.id !== event.payerId && historyFor(event, p.id).length > 0 && (
                <Disclosure
                  icon="time-outline"
                  title={`Payment history · ${labels.get(p.id)}`}
                  summary={countLabel(
                    historyFor(event, p.id).length,
                    "entry",
                    "entries",
                  )}
                >
                  {history(historyFor(event, p.id), p.id)}
                </Disclosure>
              )}
            </View>
          ))}
          {detailError}
        </StackPage>
      )}
      {record && (
        <StackPage
          key={record.id}
          kind="detail"
          title={record.name}
          backLabel={
            path.personalSpace
              ? "Back to Personal"
              : vault
                ? "Back to space"
                : selectedPerson || selectedSavedPerson
                  ? "Back to person"
                  : tab === "home"
                    ? "Back to Home"
                    : "Back to People"
          }
          onBack={close}
          busy={busy}
        >
          <View style={[s.card, { backgroundColor: c.pale }]}>
            <Text style={s.label}>
              {record.direction === "lent" ? "Owed to you" : "You owe"} ·
              Remaining
            </Text>
            <Text
              style={[
                s.amount,
                paymentDue > 0 && {
                  color: record.direction === "lent" ? c.accent : c.payable,
                },
              ]}
            >
              {money(paymentDue, recordCurrency)}
            </Text>
            <AmountEstimate
              minor={paymentDue}
              currency={recordCurrency}
              valuation={valuation}
            />
            <Text style={s.body}>
              Original {money(record.amountMinor, recordCurrency)} ·{" "}
              {record.date}
            </Text>
          </View>
          {!!record.note && <Text style={s.body}>{record.note}</Text>}
          {!recordVault?.archived &&
            remaining(record.amountMinor, record.payments) > 0 && (
              <ContextAction
                title="Record repayment"
                icon="add"
                disabled={busy}
                onPress={() => openForm("payment")}
              />
            )}
          <Disclosure
            icon="time-outline"
            title="Repayment history"
            summary={countLabel(record.payments.length, "entry", "entries")}
          >
            {history(record.payments)}
          </Disclosure>
          {detailError}
        </StackPage>
      )}
      {wizardVault && (
        <EventWizard
          visible={!!wizardTarget}
          expense={wizardVault.kind === "temporary"}
          suggestedDate={suggestedEventDate(
            wizardVault.weekday,
            wizardVault.events.map((e) => e.date),
          )}
          vaultTitle={wizardVault.title}
          currency={wizardVault.currency ?? LEGACY_CURRENCY}
          rosterIds={wizardVault.memberIds || []}
          people={savedPeople}
          onClose={() => {
            if (!busy) {
              setWizardTarget(null);
              setError("");
            }
          }}
          onSave={saveWizardEvent}
          onCreatePerson={createWizardPerson}
          busy={busy}
          error={error}
        />
      )}
      <StackPage
        visible={managing}
        title="Manage members"
        backLabel="Back to space"
        onBack={close}
        busy={busy}
      >
        {memberPicker}
        {!!error && (
          <Text accessibilityRole="alert" style={s.error}>
            {error}
          </Text>
        )}
        <Button
          large
          title={busy ? "Saving members…" : "Save members"}
          disabled={busy}
          onPress={() => void submit()}
        />
      </StackPage>
      {addPersonEditor}
      {spaceAction && spaceSheet && (
        <Modal
          transparent
          animationType="slide"
          onRequestClose={cancelConfirmation}
        >
          <View
            style={{
              flex: 1,
              justifyContent: "flex-end",
              backgroundColor: "rgba(0,0,0,0.4)",
            }}
          >
            <Pressable
              accessible={false}
              disabled={busy}
              style={StyleSheet.absoluteFill}
              onPress={cancelConfirmation}
            />
            <SafeAreaView
              edges={["bottom", "left", "right"]}
              accessibilityViewIsModal
              style={{
                width: "100%",
                maxWidth: 600,
                maxHeight: "100%",
                alignSelf: "center",
                backgroundColor: c.surface,
                borderTopLeftRadius: 28,
                borderTopRightRadius: 28,
              }}
            >
              <ScrollView
                bounces={false}
                style={{ flexGrow: 0 }}
                contentContainerStyle={{ padding: 20, gap: 12 }}
              >
                <Text accessibilityRole="header" style={s.section}>
                  {spaceSheet.title}
                </Text>
                <Text style={s.body}>{spaceSheet.message}</Text>
                {!!error && (
                  <Text accessibilityRole="alert" style={s.error}>
                    {error}
                  </Text>
                )}
                <Button
                  destructive
                  disabled={busy}
                  title={spaceSheet.action}
                  onPress={() => confirmSpaceAction(spaceAction)}
                />
                <Button
                  secondary
                  disabled={busy}
                  title="Cancel"
                  onPress={cancelConfirmation}
                />
              </ScrollView>
            </SafeAreaView>
          </View>
        </Modal>
      )}
      {form === "vault" &&
        spaceSteps.slice(0, spaceStep + 1).map((step, index) => (
          <StackPage
            key={step}
            title="Create a space"
            busy={busy}
            onBack={() => {
              setError("");
              if (index === 0) close();
              else setSpaceStep(index - 1);
            }}
            footer={
              <Button
                large
                title={index === 2 ? (busy ? "Saving…" : "Save space") : "Next"}
                disabled={busy || (index === 1 && !name.trim())}
                onPress={() => {
                  if (index === 2) void submit();
                  else setSpaceStep(index + 1);
                }}
              />
            }
          >
            <WizardProgress steps={spaceSteps} currentIndex={index} />
            {index === 0 && (
              <SpaceTypePicker
                types={offlineSpaceTypes}
                value={kind}
                onChange={setKind}
                disabled={busy}
              />
            )}
            {index === 1 && (
              <>
                <Field
                  editable={!busy}
                  label="Space name"
                  defaultValue={name}
                  onChangeText={setName}
                  placeholder="Friday football, Summer trip…"
                  maxLength={100}
                />
                <CurrencyField
                  label="Space currency"
                  value={draftCurrency}
                  onChange={setDraftCurrency}
                  disabled={busy}
                />
                {kind === "permanent" && (
                  <Disclosure
                    icon="calendar-outline"
                    title="Weekly schedule"
                    summary={
                      weekday === undefined
                        ? "Optional"
                        : `Every ${weekdays[weekday]}`
                    }
                  >
                    <View style={s.row}>
                      <Choice
                        title="No schedule"
                        active={weekday === undefined}
                        onPress={() => setWeekday(undefined)}
                      />
                      {weekdays.map((day, index) => (
                        <Choice
                          key={day}
                          title={day}
                          active={weekday === index}
                          onPress={() => setWeekday(index)}
                        />
                      ))}
                    </View>
                  </Disclosure>
                )}
              </>
            )}
            {index === 2 && memberPicker}
            {!!error && (
              <Text accessibilityRole="alert" style={s.error}>
                {error}
              </Text>
            )}
          </StackPage>
        ))}
      <StackPage
        busy={busy}
        visible={!!form && form !== "vault" && !managing}
        title={formTitle}
        iosSheet={
          form === "record" &&
          (tab === "home" || !!vault || !!path.personalSpace)
        }
        onBack={close}
      >
        {form === "record" && (
          <>
            <View style={s.row}>
              <RowIcon name={vault ? "layers-outline" : "wallet-outline"} />
              <Text style={[s.label, { flexShrink: 1 }]}>
                {vault ? `${vault.title} · ${draftCurrency}` : "Personal"}
              </Text>
            </View>
            <View style={s.row}>
              <Choice
                icon="arrow-up-outline"
                disabled={busy}
                title="I lent money"
                active={direction === "lent"}
                onPress={() => setDirection("lent")}
              />
              <Choice
                icon="arrow-down-outline"
                disabled={busy}
                title="I borrowed money"
                active={direction === "borrowed"}
                onPress={() => setDirection("borrowed")}
              />
            </View>
            <ExpensePersonPicker
              people={savedPeople}
              name={name}
              selectedId={recordPersonId}
              disabled={busy || !!selectedSavedPerson}
              onChangeText={(value) => {
                setName(value);
                setRecordPersonId(null);
              }}
              onSelect={(person) => {
                setRecordPersonId(person.id);
                setName(person.name);
              }}
            />
            {!vault && (
              <CurrencyField
                label="Debt currency"
                value={draftCurrency}
                onChange={setDraftCurrency}
                disabled={busy}
              />
            )}
            <Field
              editable={!busy}
              label={`Amount · ${draftCurrency}`}
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
            />
            <EventDateField
              label="Expense date"
              value={date}
              onChange={setDate}
              onEditingChange={setEditingRecordDate}
              disabled={busy}
            />
            <Field
              editable={!busy}
              label="Note · optional"
              value={note}
              onChangeText={setNote}
              maxLength={500}
            />
          </>
        )}
        {form === "vaultCurrency" && (
          <CurrencyField
            label="Space currency"
            value={draftCurrency}
            onChange={setDraftCurrency}
            disabled={busy}
          />
        )}
        {form === "payment" && (
          <>
            <Text style={s.cardTitle}>
              {record
                ? record.direction === "lent"
                  ? `Payment from ${record.name}`
                  : `Your payment to ${record.name}`
                : person && `${labels.get(person.id)} paid ${payerLabel}`}
            </Text>
            <Text style={s.body}>
              Remaining {money(paymentDue, paymentCurrency)}. This records money
              paid outside the app. No money moves and no one is notified.
            </Text>
            <Field
              editable={!busy}
              label={`Payment amount · ${paymentCurrency}`}
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
            />
            <Button
              title={`Use full remaining · ${money(paymentDue, paymentCurrency)}`}
              secondary
              disabled={busy}
              onPress={() =>
                setAmount(amountInput(paymentDue, paymentCurrency))
              }
            />
          </>
        )}
        {!!form && (
          <Button
            large
            title={
              busy
                ? "Saving…"
                : form === "payment"
                  ? "Save payment"
                  : form === "vaultCurrency"
                    ? "Save currency"
                    : "Save expense"
            }
            disabled={busy || (form === "record" && editingRecordDate)}
            onPress={() => void submit()}
          />
        )}

        {!!error && (
          <Text accessibilityRole="alert" style={s.error}>
            {error}
          </Text>
        )}
        {busy && <ActivityIndicator color={c.accent} />}
      </StackPage>
    </MobileShell>
  );
}
