import type { ContactDirectoryStatus } from "../people/PersonEditor";
import { amountInput, LEGACY_CURRENCY, type Currency } from "../currency/model";
import React, { useEffect, useRef, useState } from "react";
import { BackHandler, Text, View } from "react-native";
import { randomUUID } from "expo-crypto";
import { amountToMinor, ApiRequestError, money, request } from "../api";
import {
  Button,
  ContextAction,
  Disclosure,
  Field,
  NavigationRow,
  useUi,
} from "../offline/ui";
import {
  personRequest,
  validateSavedPerson,
  type PersonInput,
  type SavedPerson,
} from "../people/model";
import EventWizard from "./EventWizard";
import type { EventSubmission } from "./draft";
import {
  moneyIntentKey,
  PendingMoneyIntents,
  type AccountEvent,
  type AccountMoneyIntent,
  type EventParticipant,
} from "./accountTypes";

export type AccountEventsProps = {
  token: string;
  ownerId: string;
  vault: {
    id: string;
    title: string;
    archived: boolean;
    memberIds: string[];
    currency?: Currency;
  };
  people: SavedPerson[];
  contactDirectoryStatus?: ContactDirectoryStatus;
  onPersonCreated: (person: SavedPerson) => void;
  selectedEventId: string | null;
  onSelectEvent: (id: string | null) => void;
  onChanged: () => void;
  vaultCurrencyActions?: React.ReactNode;
};

// Keep exact unconfirmed writes across navigation in the current app runtime.
const unresolvedMoneyIntents = new Map<string, AccountMoneyIntent>();

const ledgerRejections: Readonly<Record<string, number>> = {
  VALIDATION_ERROR: 400,
  NOT_FOUND: 404,
  VAULT_ARCHIVED: 409,
  VAULT_CURRENCY_MISMATCH: 409,
  PAYER_PAYMENT: 409,
  FULL_PAYMENT_REQUIRED: 409,
  OVERPAYMENT: 409,
};

export default function AccountEvents(props: AccountEventsProps) {
  const { s } = useUi();
  const { vault, people, selectedEventId } = props;
  const vaultCurrency = vault.currency ?? LEGACY_CURRENCY;
  const latest = useRef(props);
  latest.current = props;
  const active = useRef(false),
    generation = useRef(0);
  const listSequence = useRef(0),
    detailSequence = useRef(0);
  const lock = useRef(false);
  const undoIntents = useRef(new PendingMoneyIntents(randomUUID));
  const scope = JSON.stringify([props.ownerId, vault.id]);
  const pending = unresolvedMoneyIntents.get(scope);
  const [events, setEvents] = useState<AccountEvent[]>([]);
  const [event, setEvent] = useState<AccountEvent | null>(null);
  const [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [wizard, setWizard] = useState(false),
    [wizardError, setWizardError] = useState("");
  const [paying, setPaying] = useState<EventParticipant | null>(null);
  const [amount, setAmount] = useState(""),
    [paymentError, setPaymentError] = useState("");
  const [addedPeople, setAddedPeople] = useState<SavedPerson[]>([]);
  useEffect(() => {
    if (!paying) return;
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        if (!lock.current) setPaying(null);
        return true;
      },
    );
    return () => subscription.remove();
  }, [paying]);
  const allPeople = [
    ...people,
    ...addedPeople.filter((p) => !people.some((item) => item.id === p.id)),
  ];
  function context() {
    return {
      generation: generation.current,
      owner: latest.current.ownerId,
      vault: latest.current.vault.id,
    };
  }
  function current(captured: ReturnType<typeof context>) {
    return (
      active.current &&
      captured.generation === generation.current &&
      captured.owner === latest.current.ownerId &&
      captured.vault === latest.current.vault.id
    );
  }
  async function loadList() {
    const captured = context(),
      sequence = ++listSequence.current;
    setLoading(true);
    setError("");
    try {
      const result = await request<{ events: AccountEvent[] }>(
        `/vaults/${encodeURIComponent(captured.vault)}/events`,
        latest.current.token,
      );
      if (current(captured) && sequence === listSequence.current)
        setEvents(result.events);
    } catch (e) {
      if (current(captured) && sequence === listSequence.current)
        setError((e as Error).message);
    } finally {
      if (current(captured) && sequence === listSequence.current)
        setLoading(false);
    }
  }
  async function loadDetail(id: string) {
    const captured = context(),
      sequence = ++detailSequence.current;
    setLoading(true);
    setError("");
    try {
      const result = await request<{ event: AccountEvent }>(
        `/events/${encodeURIComponent(id)}`,
        latest.current.token,
      );
      if (
        current(captured) &&
        sequence === detailSequence.current &&
        latest.current.selectedEventId === id
      ) {
        if (result.event.vaultId !== captured.vault)
          throw new Error("This event does not belong to the selected vault.");
        setEvent(result.event);
      }
    } catch (e) {
      if (current(captured) && sequence === detailSequence.current)
        setError((e as Error).message);
    } finally {
      if (current(captured) && sequence === detailSequence.current)
        setLoading(false);
    }
  }
  useEffect(() => {
    active.current = true;
    generation.current++;
    lock.current = false;
    undoIntents.current.clear();
    setEvents([]);
    setEvent(null);
    setBusy(false);
    setWizard(false);
    setWizardError("");
    setPaying(null);
    setAddedPeople([]);
    return () => {
      active.current = false;
      generation.current++;
    };
  }, [props.ownerId, vault.id]);
  useEffect(() => {
    detailSequence.current++;
    listSequence.current++;
    setError("");
    setPaying(null);
    if (selectedEventId) {
      setEvent((value) => (value?.id === selectedEventId ? value : null));
      void loadDetail(selectedEventId);
    } else {
      setEvent(null);
      void loadList();
    }
  }, [props.ownerId, vault.id, selectedEventId]);

  function publish(saved: AccountEvent) {
    // Invalidate reads started before the mutation; they must not overwrite fresh state.
    listSequence.current++;
    detailSequence.current++;
    setLoading(false);
    setEvents((items) => [
      saved,
      ...items.filter((item) => item.id !== saved.id),
    ]);
    if (latest.current.selectedEventId === saved.id) setEvent(saved);
    latest.current.onChanged();
  }
  async function submitMoney(intent: AccountMoneyIntent) {
    const captured = context();
    const existing = unresolvedMoneyIntents.get(scope);
    if (
      lock.current ||
      !current(captured) ||
      captured.owner !== props.ownerId ||
      captured.vault !== vault.id ||
      (existing && existing !== intent)
    )
      return false;
    lock.current = true;
    unresolvedMoneyIntents.set(scope, intent);
    setBusy(true);
    setError("");
    setPaymentError("");
    setWizardError("");
    const path =
      intent.kind === "event"
        ? `/vaults/${encodeURIComponent(captured.vault)}/events`
        : `/events/${encodeURIComponent(intent.eventId)}/payments`;
    function settle() {
      if (unresolvedMoneyIntents.get(scope) === intent)
        unresolvedMoneyIntents.delete(scope);
    }
    try {
      const { event: saved } = await request<{ event: AccountEvent }>(
        path,
        latest.current.token,
        { ...intent.body, clientRequestId: intent.clientRequestId },
      );
      if (
        !saved?.id ||
        saved.vaultId !== captured.vault ||
        (intent.kind === "payment" && saved.id !== intent.eventId)
      )
        throw new Error("The server did not confirm the ledger entry.");
      if (!current(captured)) return false;
      settle();
      publish(saved);
      if (intent.kind === "event") {
        setWizard(false);
        latest.current.onSelectEvent(saved.id);
      } else {
        setPaying(null);
      }
      return true;
    } catch (e) {
      if (!current(captured)) return false;
      // These are explicit ledger rejections. An idempotent replay of an
      // existing entry returns the event before checking these write rules.
      const rejected =
        e instanceof ApiRequestError &&
        ledgerRejections[e.code ?? ""] === e.status;
      let message = (e as Error).message;
      if (rejected) {
        settle();
        if (
          !paying &&
          (e.code === "FULL_PAYMENT_REQUIRED" || e.code === "OVERPAYMENT")
        )
          message += " Reload the event to see the current remaining share.";
      } else {
        message +=
          " The result is uncertain. Retry this request to confirm it or finish saving it.";
      }
      setError(message);
      if (intent.kind === "event") setWizardError(message);
      else setPaymentError(message);
      return false;
    } finally {
      if (current(captured)) {
        lock.current = false;
        setBusy(false);
      }
    }
  }
  async function saveEvent(body: EventSubmission) {
    const prior = unresolvedMoneyIntents.get(scope);
    if (prior) {
      if (
        prior.kind === "event" &&
        moneyIntentKey("", prior.body) === moneyIntentKey("", body)
      )
        return submitMoney(prior);
      setWizardError(
        "Close this draft and resolve the pending request before saving a changed expense.",
      );
      return false;
    }
    if (latest.current.vault.archived) {
      setWizardError(
        "This vault is archived. Close the draft and reactivate the vault before saving a new expense.",
      );
      return false;
    }
    return submitMoney({ kind: "event", body, clientRequestId: randomUUID() });
  }
  async function createPerson(input: PersonInput): Promise<SavedPerson | null> {
    if (lock.current) return null;
    const body = personRequest(input);
    lock.current = true;
    setBusy(true);
    const captured = context();
    try {
      const { person } = await request<{ person: SavedPerson }>(
        "/people",
        latest.current.token,
        body,
      );
      if (!current(captured)) return null;
      validateSavedPerson(person);
      setAddedPeople((items) => [
        ...items.filter((p) => p.id !== person.id),
        person,
      ]);
      latest.current.onPersonCreated(person);
      return person;
    } catch (e) {
      if (!current(captured)) return null;
      throw new Error(
        `${(e as Error).message} If the save response was interrupted, check People before saving again to avoid duplicates.`,
      );
    } finally {
      if (current(captured)) {
        lock.current = false;
        setBusy(false);
      }
    }
  }
  async function savePayment() {
    if (!event || !paying || lock.current) return;
    const prior = unresolvedMoneyIntents.get(scope);
    if (prior) {
      if (
        prior.kind === "payment" &&
        prior.eventId === event.id &&
        prior.body.participantId === paying.participantId
      )
        await submitMoney(prior);
      return;
    }
    await recordPayment(
      event,
      paying.participantId,
      amountToMinor(amount, event.currency),
    );
  }
  async function recordPayment(
    target: AccountEvent,
    participantId: string,
    amountMinor: number | null,
  ) {
    if (
      latest.current.vault.archived ||
      latest.current.selectedEventId !== target.id ||
      unresolvedMoneyIntents.has(scope) ||
      lock.current
    )
      return;
    const participant = target.participants.find(
      (p) => p.participantId === participantId,
    );
    if (
      !amountMinor ||
      !participant ||
      participantId === target.payerId ||
      amountMinor > participant.remainingMinor
    ) {
      setPaymentError(
        "Enter a positive amount no greater than the remaining share.",
      );
      return;
    }
    await submitMoney({
      kind: "payment",
      eventId: target.id,
      eventTitle: target.title,
      currency: target.currency,
      participantName: participant.isSelf ? "you" : participant.name,
      body: { participantId, amountMinor },
      clientRequestId: randomUUID(),
    });
  }
  async function undoPayment(paymentId: string) {
    if (!event || lock.current || latest.current.vault.archived) return;
    lock.current = true;
    setBusy(true);
    setError("");
    const captured = context();
    const path = `/events/${encodeURIComponent(event.id)}/payments/${encodeURIComponent(paymentId)}/undo`;
    const key = moneyIntentKey(path, {});
    try {
      const clientRequestId = undoIntents.current.idFor(key);
      const { event: saved } = await request<{ event: AccountEvent }>(
        path,
        latest.current.token,
        { clientRequestId },
      );
      if (!current(captured)) return;
      undoIntents.current.succeeded(key);
      publish(saved);
    } catch (e) {
      if (current(captured))
        setError(
          `${(e as Error).message} Retry the same undo safely; its reference is retained.`,
        );
    } finally {
      if (current(captured)) {
        lock.current = false;
        setBusy(false);
      }
    }
  }
  async function setArchived(archived: boolean) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    const captured = context();
    try {
      await request(
        `/vaults/${encodeURIComponent(captured.vault)}/archive`,
        latest.current.token,
        { archived },
      );
      if (current(captured)) latest.current.onChanged();
    } catch (e) {
      if (current(captured))
        setError(
          `${(e as Error).message} Refresh the vault to inspect its archive state, or retry this same action.`,
        );
    } finally {
      if (current(captured)) {
        lock.current = false;
        setBusy(false);
      }
    }
  }
  const visibleEvent = event?.id === selectedEventId ? event : null;
  const paymentCurrency = visibleEvent?.currency ?? vaultCurrency;
  function participantName(participant: EventParticipant) {
    if (participant.isSelf) return "You";
    return participant.name.normalize("NFKC").trim().toLocaleLowerCase() ===
      "you"
      ? `${participant.name} · saved person`
      : participant.name;
  }

  const paymentEditor = paying && (
    <View style={s.card}>
      <Text accessibilityRole="header" style={s.label}>
        Record payment · {participantName(paying)}
      </Text>
      <Text style={s.small}>
        Remaining {money(paying.remainingMinor, paymentCurrency)}. Records a
        payment already made.
      </Text>
      <Field
        label={`Payment amount · ${paymentCurrency}`}
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        editable={!busy && !pending}
      />
      <ContextAction
        title="Use full remaining"
        disabled={busy || !!pending}
        onPress={() =>
          setAmount(amountInput(paying.remainingMinor, paymentCurrency))
        }
      />
      {!!paymentError && (
        <Text accessibilityRole="alert" style={s.error}>
          {paymentError}
        </Text>
      )}
      <View style={s.row}>
        <Button
          title={
            busy
              ? "Saving payment…"
              : pending
                ? "Retry payment"
                : "Save payment"
          }
          disabled={busy || (vault.archived && !pending)}
          onPress={() => void savePayment()}
        />
        <ContextAction
          title="Cancel payment"
          disabled={busy}
          onPress={() => setPaying(null)}
        />
      </View>
    </View>
  );
  return (
    <View style={{ gap: 16 }}>
      {pending && !wizard && !paying && (
        <View style={s.card}>
          <Text accessibilityRole="alert" style={s.cardTitle}>
            {pending.kind === "event"
              ? "Expense save unconfirmed"
              : "Payment save unconfirmed"}
          </Text>
          <Text style={s.body}>
            {pending.kind === "event"
              ? `${pending.body.title} · ${money(pending.body.totalMinor, pending.body.currency)}`
              : `${pending.eventTitle} · ${pending.participantName} · ${money(pending.body.amountMinor, pending.currency ?? vaultCurrency)}`}
          </Text>
          <Text style={s.small}>
            Retry the original request to confirm it or finish saving it. Then
            you can record a new expense or payment.
          </Text>
          <Button
            title={
              pending.kind === "event" ? "Retry event save" : "Retry payment"
            }
            disabled={busy}
            onPress={() => void submitMoney(pending)}
          />
        </View>
      )}
      {selectedEventId ? (
        <>
          <ContextAction
            title="Back to vault"
            icon="chevron-back"
            disabled={busy}
            onPress={() => latest.current.onSelectEvent(null)}
          />
          {visibleEvent && (
            <>
              <View style={{ gap: 4 }}>
                <Text accessibilityRole="header" style={s.title}>
                  {visibleEvent.title}
                </Text>
                <Text style={s.body}>
                  {visibleEvent.date} ·{" "}
                  {visibleEvent.splitMode === "manual"
                    ? "Manual shares"
                    : "Equal shares"}
                </Text>
                <Text style={s.small}>
                  {money(visibleEvent.totalMinor, visibleEvent.currency)} paid
                  by{" "}
                  {visibleEvent.payerId === "self"
                    ? "you"
                    : visibleEvent.participants.find(
                        (p) => p.participantId === visibleEvent.payerId,
                      )?.name || "saved participant"}
                </Text>
              </View>
              <View style={s.card}>
                <Text accessibilityRole="header" style={s.cardTitle}>
                  Outstanding balances
                </Text>
                <View style={s.row}>
                  <Text style={s.label}>
                    Owed to you ·{" "}
                    {money(
                      visibleEvent.balance.receivableMinor,
                      visibleEvent.currency,
                    )}
                  </Text>
                  <Text style={s.label}>
                    You owe ·{" "}
                    {money(
                      visibleEvent.balance.payableMinor,
                      visibleEvent.currency,
                    )}
                  </Text>
                </View>
                <Text style={s.small}>
                  Private to this vault. Recording payments updates your ledger.
                </Text>
              </View>
              <Text accessibilityRole="header" style={s.section}>
                Participants
              </Text>
              <View style={s.list}>
                {visibleEvent.participants.map((participant, index) => {
                  const isPayer =
                    participant.participantId === visibleEvent.payerId;
                  const editing =
                    paying?.participantId === participant.participantId;
                  const name = participantName(participant);
                  return (
                    <React.Fragment key={participant.participantId}>
                      {index > 0 && <View style={s.line} />}
                      <View style={[s.navigationRow, { flexWrap: "wrap" }]}>
                        <View
                          style={{
                            flexGrow: 1,
                            flexShrink: 1,
                            minWidth: 100,
                            gap: 3,
                          }}
                        >
                          <Text style={s.cardTitle}>{name}</Text>
                          <Text style={s.small}>
                            Share{" "}
                            {money(
                              participant.shareMinor,
                              visibleEvent.currency,
                            )}
                            {isPayer
                              ? " · Payer"
                              : participant.remainingMinor === 0
                                ? " · Paid in full"
                                : ""}
                          </Text>
                          {!isPayer && participant.remainingMinor > 0 && (
                            <Text style={s.label}>
                              Remaining{" "}
                              {money(
                                participant.remainingMinor,
                                visibleEvent.currency,
                              )}
                            </Text>
                          )}
                        </View>
                        {!isPayer &&
                          participant.remainingMinor > 0 &&
                          !vault.archived &&
                          !editing && (
                            <ContextAction
                              title={
                                visibleEvent.partialPayments === false
                                  ? "Paid"
                                  : "Record payment"
                              }
                              accessibilityLabel={
                                visibleEvent.partialPayments === false
                                  ? `Mark ${participant.isSelf ? "your share" : name} paid`
                                  : `Record payment for ${participant.isSelf ? "you" : name}`
                              }
                              disabled={busy || !!pending || !!paying}
                              onPress={() => {
                                if (visibleEvent.partialPayments === false) {
                                  void recordPayment(
                                    visibleEvent,
                                    participant.participantId,
                                    participant.remainingMinor,
                                  );
                                  return;
                                }
                                setPaying(participant);
                                setAmount("");
                                setPaymentError("");
                              }}
                            />
                          )}
                      </View>
                      {editing && (
                        <View style={{ padding: 10 }}>{paymentEditor}</View>
                      )}
                    </React.Fragment>
                  );
                })}
              </View>
              <Disclosure
                key={visibleEvent.id}
                title="Payment history"
                summary={`${visibleEvent.payments.length} entries`}
              >
                {!visibleEvent.payments.length && (
                  <Text style={s.small}>No payments recorded.</Text>
                )}
                {visibleEvent.payments.map((payment) => {
                  const participant = visibleEvent.participants.find(
                    (p) => p.participantId === payment.participantId,
                  );
                  const reversed = visibleEvent.payments.some(
                    (p) => p.reversesId === payment.id,
                  );
                  return (
                    <View key={payment.id} style={s.history}>
                      <Text style={s.label}>
                        {payment.amountMinor < 0
                          ? "Payment reversed"
                          : "Payment recorded"}{" "}
                        ·{" "}
                        {participant?.isSelf
                          ? "You"
                          : participant?.name || "Participant"}
                      </Text>
                      <Text style={s.body}>
                        {money(payment.amountMinor, visibleEvent.currency)} ·{" "}
                        {new Date(payment.createdAt).toLocaleString()}
                      </Text>
                      {!!payment.reversesId && (
                        <Text style={s.small}>
                          Correction of payment {payment.reversesId}
                        </Text>
                      )}
                      {reversed && (
                        <Text style={s.small}>
                          Reversed; the original entry is retained.
                        </Text>
                      )}
                      {payment.amountMinor > 0 && !reversed && (
                        <ContextAction
                          title="Undo payment"
                          accessibilityLabel={`Undo payment ${payment.id}`}
                          disabled={busy || vault.archived}
                          onPress={() => void undoPayment(payment.id)}
                        />
                      )}
                    </View>
                  );
                })}
              </Disclosure>
            </>
          )}
        </>
      ) : (
        <>
          <View style={[s.row, { justifyContent: "space-between" }]}>
            <Text accessibilityRole="header" style={s.section}>
              {loading && !events.length
                ? "Events"
                : `Events · ${events.length}`}
            </Text>
            {!vault.archived && (
              <ContextAction
                title="Add event expense"
                icon="add"
                disabled={busy || !!pending}
                onPress={() => {
                  setWizardError("");
                  setWizard(true);
                }}
              />
            )}
          </View>
          {!loading && !events.length && !error && (
            <Text style={s.body}>No saved expenses yet.</Text>
          )}
          {!!events.length && (
            <View style={s.list}>
              {events.map((item, index) => {
                const { receivableMinor, payableMinor } = item.balance;
                const outstanding = [
                  receivableMinor
                    ? `Owed to you ${money(receivableMinor, item.currency)}`
                    : null,
                  payableMinor
                    ? `You owe ${money(payableMinor, item.currency)}`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <React.Fragment key={item.id}>
                    {index > 0 && <View style={s.line} />}
                    <NavigationRow
                      title={item.title}
                      subtitle={`${item.date} · ${outstanding || "Settled"}`}
                      trailing={money(item.totalMinor, item.currency)}
                      accessibilityLabel={`Open event ${item.title}, ${item.date}, total ${money(item.totalMinor, item.currency)}, ${outstanding || "Settled"}`}
                      disabled={busy}
                      onPress={() => latest.current.onSelectEvent(item.id)}
                    />
                  </React.Fragment>
                );
              })}
            </View>
          )}
          <Disclosure
            title="Vault settings"
            summary={vault.archived ? "Archived" : "Active"}
          >
            {props.vaultCurrencyActions}
            <Text style={s.small}>
              Archiving retains all expenses, balances and payment history.
            </Text>
            <ContextAction
              title={vault.archived ? "Reactivate vault" : "Archive vault"}
              disabled={busy}
              onPress={() => void setArchived(!vault.archived)}
            />
          </Disclosure>
        </>
      )}
      {vault.archived && (
        <Text style={s.body}>
          This vault is archived. Outstanding balances and history are retained.
          Reactivate it from the event list before recording new expenses or
          payments.
        </Text>
      )}
      {loading && (
        <Text accessibilityRole="status" style={s.body}>
          Loading expenses…
        </Text>
      )}
      {!!error && (!paying || error !== paymentError) && (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      )}
      <ContextAction
        title={selectedEventId ? "Reload event" : "Refresh expenses"}
        icon="refresh"
        disabled={busy || loading}
        onPress={() =>
          void (selectedEventId ? loadDetail(selectedEventId) : loadList())
        }
      />
      <EventWizard
        visible={wizard}
        vaultTitle={vault.title}
        currency={vaultCurrency}
        rosterIds={vault.memberIds}
        people={allPeople}
        contactDirectoryStatus={props.contactDirectoryStatus}
        onClose={() => {
          if (!busy) setWizard(false);
        }}
        onSave={saveEvent}
        onCreatePerson={createPerson}
        busy={busy}
        error={wizardError}
        retrying={pending?.kind === "event"}
      />
    </View>
  );
}
