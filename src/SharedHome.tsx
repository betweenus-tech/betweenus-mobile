import CurrencySettings, { CurrencyField } from "./currency/CurrencySettings";
import {
  AmountEstimate,
  BalanceTotals,
  incompleteLabel,
  totalAmount,
} from "./currency/Amounts";
import { createValuation, type Currency } from "./currency/model";
import { useAccountCurrency } from "./currency/useAccountCurrency";
import { palettes, type ThemeColors } from "./appearance/colors";
import { useAppearance } from "./appearance/AppearanceProvider";
import AppearanceSettings from "./appearance/AppearanceSettings";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { amountToMinor, Balance, Debt, DEMO, money, request } from "./api";
import AuthGate from "./AuthGate";
import MobileShell, { Tab } from "./navigation/MobileShell";
import AccountVaults from "./vaults/AccountVaults";
import PersonEditor from "./people/PersonEditor";
import { SavedPeopleList, SavedPersonDetails } from "./people/PeopleViews";
import {
  personRequest,
  validateSavedPerson,
  type SavedPerson,
  type PersonInput,
} from "./people/model";
import {
  accountPeople,
  confirmedPersonBalances,
} from "./navigation/accountPeople";
import { ContextAction, Disclosure, NavigationRow, useUi } from "./offline/ui";
const labels = {
  pending: "Awaiting confirmation",
  accepted: "Confirmed",
  disputed: "Needs resolution",
};
type Filter = "all" | "pending" | "accepted" | "disputed";
export default function Home({ onExit }: { onExit?: () => void }) {
  if (DEMO) return <DebtHome onExit={onExit} />;
  return (
    <AuthGate onExit={onExit}>
      {(token, signOut, identity) => (
        <DebtHome
          key={identity}
          accessToken={token}
          ownerIdentity={identity}
          signOut={signOut}
          onExit={onExit}
        />
      )}
    </AuthGate>
  );
}

function DebtHome({
  accessToken = "",
  ownerIdentity = "",
  signOut,
  onExit,
}: {
  accessToken?: string;
  ownerIdentity?: string;
  signOut?: () => Promise<void>;
  onExit?: () => void;
}) {
  const { scheme, colors } = useAppearance();
  const s = sByScheme[scheme];
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const [persona, setPersona] = useState<"lender" | "borrower">("lender");
  const token = DEMO ? `demo-${persona}` : accessToken;
  const requestIdentity = useRef(token);
  requestIdentity.current = token;
  const owner = DEMO ? `demo-${persona}` : ownerIdentity;
  const accountCurrency = useAccountCurrency(owner, token);
  const valuation = useMemo(
    () => createValuation(accountCurrency.settings),
    [accountCurrency.settings],
  );
  const peopleOwner = useRef(owner);
  peopleOwner.current = owner;
  const [me, setMe] = useState<{ id: string; email: string } | null>(null);
  const [debts, setDebts] = useState<Debt[]>([]);
  const [balances, setBalances] = useState<Balance[]>([]);
  const [vaultBalances, setVaultBalances] = useState<Balance[] | null>(null);
  const [vaultBalanceError, setVaultBalanceError] = useState("");
  const vaultBalanceSequence = useRef(0);
  async function loadVaultBalances() {
    const operationOwner = owner,
      sequence = ++vaultBalanceSequence.current;
    setVaultBalanceError("");
    try {
      const result = await request<{ balances: Balance[] }>(
        "/vault-balances",
        token,
      );
      if (
        active.current &&
        peopleOwner.current === operationOwner &&
        sequence === vaultBalanceSequence.current
      )
        setVaultBalances(result.balances);
    } catch (cause) {
      if (
        active.current &&
        peopleOwner.current === operationOwner &&
        sequence === vaultBalanceSequence.current
      )
        setVaultBalanceError((cause as Error).message);
    }
  }
  useEffect(() => {
    setVaultBalances(null);
    void loadVaultBalances();
  }, [owner]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [tab, setTab] = useState<Tab>("home");
  const [vaultMemberPageActive, setVaultMemberPageActive] = useState(false);
  const [vaultRootRevision, setVaultRootRevision] = useState(0);
  const [vaultCreateRevision, setVaultCreateRevision] = useState(0);
  const [details, setDetails] = useState<{
    home: string | null;
    people: string | null;
  }>({ home: null, people: null });
  const detailId = tab === "home" || tab === "people" ? details[tab] : null;
  const detail = debts.find((debt) => debt.id === detailId) ?? null;
  function setDetail(debt: Debt | null) {
    const page = tab === "people" ? "people" : "home";
    setDetails((previous) => ({ ...previous, [page]: debt?.id ?? null }));
  }
  const [person, setPerson] = useState<string | null>(null);
  const [allRequests, setAllRequests] = useState(false);
  const [savedPeople, setSavedPeople] = useState<SavedPerson[]>([]);
  const [loadedPeopleOwner, setLoadedPeopleOwner] = useState<string | null>(
    null,
  );
  const [savedId, setSavedId] = useState<string | null>(null);
  const [personEditor, setPersonEditor] = useState(false);
  const [peopleLoading, setPeopleLoading] = useState(false);
  const [peopleCreating, setPeopleCreating] = useState(false);
  const [peopleError, setPeopleError] = useState("");
  const selectedSaved = savedPeople.find((p) => p.id === savedId);
  const pendingPeopleLoad = useRef<{
    owner: string;
    created: Map<string, SavedPerson>;
  } | null>(null);
  async function loadSavedPeople() {
    const load = { owner, created: new Map<string, SavedPerson>() };
    pendingPeopleLoad.current = load;
    const isCurrent = () =>
      active.current &&
      peopleOwner.current === load.owner &&
      pendingPeopleLoad.current === load;
    setPeopleLoading(true);
    setPeopleError("");
    try {
      const result = await request<{ people: SavedPerson[] }>("/people", token);
      const people = result.people.map(validateSavedPerson);
      if (isCurrent()) {
        // The GET snapshot may predate a successful POST during this load.
        const ids = new Set(people.map(({ id }) => id));
        setSavedPeople([
          ...people,
          ...[...load.created.values()].filter(({ id }) => !ids.has(id)),
        ]);
        setLoadedPeopleOwner(load.owner);
      }
    } catch (e) {
      if (isCurrent()) setPeopleError((e as Error).message);
    } finally {
      if (isCurrent()) {
        pendingPeopleLoad.current = null;
        setPeopleLoading(false);
      }
    }
  }
  useEffect(() => {
    setSavedPeople([]);
    setLoadedPeopleOwner(null);
    setSavedId(null);
    setPersonEditor(false);
    setPeopleCreating(false);
    void loadSavedPeople();
  }, [owner]);
  const contactDirectoryStatus =
    peopleLoading || loadedPeopleOwner !== owner
      ? { loading: peopleLoading, retry: () => void loadSavedPeople() }
      : undefined;

  function useSavedPerson(personId: string) {
    setSavedId(personId);
    setPerson(null);
    setAllRequests(false);
    setPersonEditor(false);
  }
  function recordCreatedPerson(person: SavedPerson) {
    if (!active.current || peopleOwner.current !== owner) return false;
    const load = pendingPeopleLoad.current;
    if (load?.owner === owner) load.created.set(person.id, person);
    setSavedPeople((previous) =>
      previous.some(({ id }) => id === person.id)
        ? previous
        : [...previous, person],
    );
    return true;
  }
  async function addSavedPerson(input: PersonInput) {
    const body = personRequest(input),
      operationOwner = owner;
    setPeopleCreating(true);
    setPeopleError("");
    try {
      const result = await request<{ person: SavedPerson }>(
        "/people",
        token,
        body,
      );
      const person = validateSavedPerson(result.person);
      if (!recordCreatedPerson(person)) return false;
      useSavedPerson(person.id);
      return true;
    } catch (e) {
      if (active.current && peopleOwner.current === operationOwner)
        setPeopleError((e as Error).message);
      return false;
    } finally {
      if (active.current && peopleOwner.current === operationOwner)
        setPeopleCreating(false);
    }
  }

  const [creating, setCreating] = useState(false);
  const listRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [email, setEmail] = useState("");
  const [amount, setAmount] = useState("");
  const [draftCurrency, setDraftCurrency] = useState<Currency>("USD");
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  async function refresh() {
    if (!token) return;
    const operationToken = token;
    setBusy(true);
    setError("");
    try {
      const [user, list, total] = await Promise.all([
        request<{ id: string; email: string }>("/me", token),
        request<{ debts: Debt[] }>("/debts", token),
        request<{ balances: Balance[] }>("/balances", token),
      ]);
      if (!active.current || requestIdentity.current !== operationToken) return;
      setMe(user);
      setDebts(list.debts);
      setBalances(total.balances);
      setLoaded(true);
    } catch (e) {
      if (active.current && requestIdentity.current === operationToken)
        setError((e as Error).message);
    } finally {
      if (active.current && requestIdentity.current === operationToken)
        setBusy(false);
    }
  }
  useEffect(() => {
    setMe(null);
    setDebts([]);
    setBalances([]);
    setLoaded(false);
    if (DEMO) {
      setDetails({ home: null, people: null });
      setPerson(null);
      setAllRequests(false);
      setTab("home");
    }
    setCreating(false);
    setEmail("");
    setAmount("");
    setNote("");
    setReason("");
    setError("");
    void refresh();
  }, [token]);
  async function create() {
    const minor = amountToMinor(amount, draftCurrency);
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      !minor ||
      !note.trim()
    ) {
      setError(
        `Enter a valid email, a positive ${draftCurrency} amount with the currency’s allowed precision, and a note.`,
      );
      return;
    }
    if (email.trim().toLowerCase() === me?.email.toLowerCase()) {
      setError("Choose someone other than yourself.");
      return;
    }
    const operationToken = token;
    setBusy(true);
    setError("");
    try {
      await request("/debts", token, {
        borrowerEmail: email.trim().toLowerCase(),
        amountMinor: minor,
        currency: draftCurrency,
        description: note.trim(),
      });
      if (!active.current || requestIdentity.current !== operationToken) return;
      setCreating(false);
      setEmail("");
      setAmount("");
      setNote("");
      await refresh();
    } catch (e) {
      if (active.current && requestIdentity.current === operationToken)
        setError((e as Error).message);
    } finally {
      if (active.current && requestIdentity.current === operationToken)
        setBusy(false);
    }
  }
  async function respond(action: "accept" | "dispute") {
    if (!detail) return;
    if (action === "dispute" && !reason.trim()) {
      setError("Add a reason so you can resolve this together.");
      return;
    }
    const operationToken = token;
    setBusy(true);
    setError("");
    try {
      const result = await request<{ debt: Debt }>(
        `/debts/${detail.id}/${action}`,
        token,
        action === "dispute" ? { reason: reason.trim() } : {},
      );
      if (!active.current || requestIdentity.current !== operationToken) return;
      setDebts((current) =>
        current.map((debt) =>
          debt.id === result.debt.id ? result.debt : debt,
        ),
      );
      setReason("");
      await refresh();
    } catch (e) {
      if (active.current && requestIdentity.current === operationToken)
        setError((e as Error).message);
    } finally {
      if (active.current && requestIdentity.current === operationToken)
        setBusy(false);
    }
  }
  const { s: ui } = useUi();
  const originalBalances = balances.filter(
    (balance) =>
      balance.currency !== valuation.currency &&
      (balance.receivableMinor !== 0 || balance.payableMinor !== 0),
  );
  const privateOriginalBalances =
    vaultBalances?.filter(
      (balance) =>
        balance.currency !== valuation.currency &&
        (balance.receivableMinor !== 0 || balance.payableMinor !== 0),
    ) ?? [];
  const total = valuation.balances(balances);
  const pending = debts.filter((d) => d.status === "pending").length;
  const groups = accountPeople(debts, me?.id);
  const selected = person ? groups.get(person) : null;
  const filtered = (items: Debt[]) =>
    items.filter((d) => filter === "all" || d.status === filter);
  const sorted = [...debts].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
  function navigate(next: Tab) {
    setTab(next);
    setReason("");
    setError("");
  }
  function selectTab(next: Tab) {
    if (creating) return;
    setVaultCreateRevision(0);
    if (next === "vaults") setVaultRootRevision((value) => value + 1);
    if (next === "people") {
      setSavedId(null);
      setDetails((current) => ({ ...current, people: null }));
      setPerson(null);
      setAllRequests(false);
      setFilter("all");
    }
    if (next === "people" || next === "vaults") {
      listRef.current?.scrollTo({ y: 0, animated: false });
    }
    navigate(next);
  }
  function openDebt(debt: Debt) {
    setDetail(debt);
    setReason("");
    setError("");
  }
  function back() {
    if (tab === "vaults" && vaultMemberPageActive) return false;
    if (detail) {
      setDetail(null);
      setReason("");
      setError("");
      return true;
    }
    if (tab === "people" && savedId) {
      setSavedId(null);
      return true;
    }
    if (tab === "people" && (person || allRequests)) {
      setPerson(null);
      setAllRequests(false);
      setFilter("all");
      return true;
    }
    if (tab !== "home") {
      navigate("home");
      return true;
    }
    return false;
  }
  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      back,
    );
    return () => subscription.remove();
  }, [tab, detail, person, allRequests, savedId, vaultMemberPageActive]);
  function button(
    title: string,
    action: () => void,
    secondary = false,
    disabled = busy,
  ) {
    return (
      <Pressable
        accessibilityRole="button"
        disabled={disabled}
        onPress={action}
        style={[s.button, secondary && s.secondary, disabled && s.disabled]}
      >
        <Text style={[s.buttonText, secondary && { color: colors.accent }]}>
          {title}
        </Text>
      </Pressable>
    );
  }
  function startCreate(borrowerEmail = "") {
    setDraftCurrency(valuation.currency);
    setEmail(borrowerEmail);
    setAmount("");
    setNote("");
    setError("");
    setCreating(true);
  }
  function filters() {
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={s.filters}
      >
        {(["all", "pending", "accepted", "disputed"] as Filter[]).map(
          (value) => (
            <Pressable
              key={value}
              accessibilityRole="button"
              accessibilityState={{ selected: filter === value }}
              onPress={() => setFilter(value)}
              style={[s.filter, filter === value && s.activeFilter]}
            >
              <Text
                style={{
                  color: filter === value ? colors.onAction : colors.ink,
                  fontWeight: "600",
                }}
              >
                {
                  {
                    all: "All debts",
                    pending: "Pending",
                    accepted: "Confirmed",
                    disputed: "Needs resolution",
                  }[value]
                }
              </Text>
            </Pressable>
          ),
        )}
      </ScrollView>
    );
  }
  function rows(items: Debt[]) {
    if (!items.length)
      return loaded ? (
        <Text style={s.body}>No matching requests yet.</Text>
      ) : null;
    return (
      <View style={ui.list}>
        {items.map((debt, index) => {
          const lent = debt.lenderId === me?.id;
          const counterparty = lent ? debt.borrowerEmail : debt.lenderEmail;
          const original = money(debt.amountMinor, debt.currency);
          return (
            <React.Fragment key={debt.id}>
              {index > 0 && <View style={ui.line} />}
              <NavigationRow
                title={debt.description}
                subtitle={`${counterparty} · ${lent ? "Owes you" : "You owe"} · ${labels[debt.status]}`}
                trailing={
                  <>
                    <Text style={[s.label, { textAlign: "right" }]}>
                      {original}
                    </Text>
                    <AmountEstimate
                      minor={debt.amountMinor}
                      currency={debt.currency}
                      valuation={valuation}
                    />
                  </>
                }
                accessibilityLabel={`Open debt: ${debt.description}`}
                accessibilityHint={`${counterparty} · ${lent ? "Owes you" : "You owe"} · ${original} · ${labels[debt.status]}`}
                onPress={() => openDebt(debt)}
              />
            </React.Fragment>
          );
        })}
      </View>
    );
  }
  function showRequests(next: Filter = "all") {
    setAllRequests(true);
    setPerson(null);
    setSavedId(null);
    setFilter(next);
    setDetails((current) => ({ ...current, people: null }));
    navigate("people");
    listRef.current?.scrollTo({ y: 0, animated: false });
  }
  function originalAmounts(items: Balance[]) {
    return items.map((balance) => (
      <View key={balance.currency} style={ui.history}>
        <Text style={s.label}>{balance.currency}</Text>
        <Text style={s.body}>
          Owed to you · {money(balance.receivableMinor, balance.currency)}
        </Text>
        <Text style={s.body}>
          You owe · {money(balance.payableMinor, balance.currency)}
        </Text>
      </View>
    ));
  }
  function detailPage(debt: Debt) {
    return (
      <>
        <ContextAction title="‹ Back" onPress={() => back()} />
        <Text accessibilityRole="header" style={s.title}>
          Debt details
        </Text>
        <View style={s.balanceCard}>
          <Text style={s.balanceSmall}>{labels[debt.status]}</Text>
          <Text style={s.balanceAmount}>
            {money(debt.amountMinor, debt.currency)}
          </Text>
          <Text style={s.balanceSmall}>{debt.description}</Text>
        </View>
        <AmountEstimate
          minor={debt.amountMinor}
          currency={debt.currency}
          valuation={valuation}
        />
        <View style={ui.list}>
          <View style={ui.disclosureBody}>
            <Text style={s.body}>Lent by {debt.lenderEmail}</Text>
            <Text style={s.body}>Borrowed by {debt.borrowerEmail}</Text>
          </View>
        </View>
        {debt.status === "pending" &&
          debt.borrowerEmail.toLowerCase() === me?.email.toLowerCase() && (
            <>
              <Text style={s.body}>
                Confirm to include this request in both balances.
              </Text>
              {button("Confirm debt", () => void respond("accept"))}
              <Disclosure key={debt.id} title="Report a problem">
                <TextInput
                  placeholderTextColor={colors.placeholder}
                  selectionColor={colors.selection}
                  keyboardAppearance={scheme}
                  accessibilityLabel="Dispute reason"
                  value={reason}
                  onChangeText={setReason}
                  multiline
                  maxLength={1000}
                  placeholder="What needs correcting?"
                  style={s.input}
                />
                <ContextAction
                  title="Flag for resolution"
                  onPress={() => void respond("dispute")}
                  disabled={busy}
                />
              </Disclosure>
            </>
          )}
        <Disclosure
          key={`history-${debt.id}`}
          title="Shared history"
          summary={`${debt.history.length} entries`}
        >
          {debt.history.map((event, index) => (
            <View key={event.id ?? index} style={ui.history}>
              <Text style={s.cardTitle}>
                {{
                  created: "Debt recorded",
                  accepted: "Confirmed by borrower",
                  disputed: "Flagged for resolution",
                }[event.action || event.type || "created"] ??
                  "History recorded"}
              </Text>
              <Text style={s.small}>
                {new Date(event.createdAt).toLocaleString()}
              </Text>
              {!!event.reason && <Text style={s.body}>{event.reason}</Text>}
            </View>
          ))}
        </Disclosure>
        {debt.status === "disputed" && (
          <Text style={s.body}>
            Talk together to resolve the difference. Editing, settling and
            closing disputes are not available in this pilot.
          </Text>
        )}
      </>
    );
  }
  return (
    <>
      <MobileShell
        tab={tab}
        onTabChange={selectTab}
        mode={DEMO ? "LOCAL DEMO" : "ACCOUNT"}
        tabsDisabled={vaultMemberPageActive}
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <ScrollView
            ref={listRef}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={s.page}
            refreshControl={
              tab === "home" || tab === "people" ? (
                <RefreshControl
                  tintColor={colors.accent}
                  colors={[colors.accent]}
                  progressBackgroundColor={colors.surface}
                  refreshing={busy}
                  onRefresh={() => {
                    void refresh();
                    void loadVaultBalances();
                    void accountCurrency.reload();
                  }}
                />
              ) : undefined
            }
          >
            {!!error && !creating && (
              <Text accessibilityRole="alert" style={s.error}>
                {error}
              </Text>
            )}
            {busy && !loaded && (
              <ActivityIndicator
                accessibilityLabel="Loading requests"
                color={colors.accent}
              />
            )}
            {detail ? (
              detailPage(detail)
            ) : tab === "home" ? (
              <>
                <Text accessibilityRole="header" style={s.title}>
                  Home
                </Text>
                <View style={s.balanceCard}>
                  <Text style={s.balanceSmall}>
                    Confirmed shared balance · {valuation.currency}
                  </Text>
                  <Text style={s.balanceAmount}>
                    {loaded ? totalAmount(total, "netMinor") : "—"}
                  </Text>
                  <Text style={s.balanceSmall}>
                    {total.unknown.netMinor
                      ? "Net estimate unavailable"
                      : total.netMinor < 0n
                        ? "Net amount to pay back"
                        : "Net amount to receive"}
                  </Text>
                  <View style={s.divider} />
                  <View style={ui.row}>
                    <View style={{ flexGrow: 1 }}>
                      <Text style={s.balanceSmall}>Owed to you</Text>
                      <Text style={s.balanceValue}>
                        {loaded ? totalAmount(total, "receivableMinor") : "—"}
                      </Text>
                    </View>
                    <View style={{ flexGrow: 1 }}>
                      <Text style={s.balanceSmall}>You owe</Text>
                      <Text style={s.balanceValue}>
                        {loaded ? totalAmount(total, "payableMinor") : "—"}
                      </Text>
                    </View>
                  </View>
                  <Text style={s.balanceSmall}>
                    {total.missingCurrencies.length
                      ? incompleteLabel(total.missingCurrencies)
                      : "Confirmed debts · Estimated using saved rates"}
                  </Text>
                </View>
                {!!accountCurrency.unavailable && (
                  <Text style={s.small} accessibilityRole="status">
                    {accountCurrency.unavailable}
                  </Text>
                )}
                {originalBalances.length > 0 && (
                  <Disclosure title="Shared balances by currency">
                    {originalAmounts(originalBalances)}
                  </Disclosure>
                )}
                <View style={s.rowBetween}>
                  <Text
                    accessibilityRole="header"
                    style={[s.sectionTitle, { flexShrink: 1 }]}
                  >
                    Recent requests
                  </Text>
                  <ContextAction
                    title="Add debt"
                    icon="add"
                    onPress={() => startCreate()}
                    disabled={busy || !me}
                  />
                </View>
                {pending > 0 && (
                  <View style={ui.list}>
                    <NavigationRow
                      title={`${pending} pending`}
                      subtitle="Requests awaiting confirmation"
                      onPress={() => showRequests("pending")}
                    />
                  </View>
                )}
                {rows(sorted.slice(0, 5))}
                <ContextAction
                  title="All requests"
                  icon="arrow-forward"
                  onPress={() => showRequests()}
                />
                <View style={s.rowBetween}>
                  <Text
                    accessibilityRole="header"
                    style={[s.sectionTitle, { flexShrink: 1 }]}
                  >
                    Private vault balances
                  </Text>
                  <ContextAction
                    title="Create vault"
                    icon="add"
                    onPress={() => {
                      setVaultCreateRevision((value) => value + 1);
                      navigate("vaults");
                    }}
                  />
                </View>
                <View style={s.card}>
                  <Text style={s.small}>Includes archived unpaid events.</Text>
                  {vaultBalances === null ? (
                    <Text style={s.body}>
                      Private balances unavailable until loaded.
                    </Text>
                  ) : (
                    <BalanceTotals
                      totals={valuation.balances(vaultBalances)}
                      accessibilityPrefix="Private vault"
                    />
                  )}
                  {!!vaultBalanceError && (
                    <Text accessibilityRole="alert" style={s.error}>
                      {vaultBalanceError}
                    </Text>
                  )}
                  <ContextAction
                    title="Refresh private balances"
                    icon="refresh"
                    onPress={() => void loadVaultBalances()}
                  />
                </View>
                {privateOriginalBalances.length > 0 && (
                  <Disclosure title="Private balances by currency">
                    {originalAmounts(privateOriginalBalances)}
                  </Disclosure>
                )}
              </>
            ) : tab === "people" ? (
              selectedSaved ? (
                <SavedPersonDetails
                  person={selectedSaved}
                  onBack={() => setSavedId(null)}
                  onDebt={() => {
                    startCreate(selectedSaved.email || "");
                  }}
                >
                  <Text style={s.small}>
                    The debt form requires an explicit email and borrower
                    confirmation. Saved details do not verify an account or link
                    earlier requests.
                  </Text>
                </SavedPersonDetails>
              ) : (
                <>
                  {(selected || allRequests) && (
                    <ContextAction
                      title="‹ All people"
                      onPress={() => {
                        setPerson(null);
                        setAllRequests(false);
                        setDetail(null);
                        setFilter("all");
                      }}
                    />
                  )}
                  {!selected && !allRequests && (
                    <>
                      <SavedPeopleList
                        people={savedPeople}
                        onSelect={(id) => {
                          setSavedId(id);
                          setDetail(null);
                        }}
                        onAdd={() => {
                          setPeopleError("");
                          setPersonEditor(true);
                        }}
                        disabled={peopleLoading || peopleCreating}
                      />
                      {peopleLoading && (
                        <ActivityIndicator
                          accessibilityLabel="Loading saved people"
                          color={colors.accent}
                        />
                      )}
                      <Text style={s.sectionTitle}>
                        Existing debt counterparties
                      </Text>
                    </>
                  )}
                  {!!peopleError && (
                    <>
                      <Text accessibilityRole="alert" style={s.error}>
                        {peopleError}
                      </Text>
                      {button(
                        "Retry saved people",
                        () => void loadSavedPeople(),
                        true,
                        false,
                      )}
                    </>
                  )}
                  {(selected || allRequests) && (
                    <Text accessibilityRole="header" style={s.title}>
                      {selected ? selected.email : "All requests"}
                    </Text>
                  )}
                  {selected && (
                    <Text style={s.small}>Shared debt counterparty</Text>
                  )}
                  <ContextAction
                    title={selected ? "Add debt for this person" : "Add debt"}
                    icon="add"
                    onPress={() => startCreate(selected?.email)}
                    disabled={busy || !me}
                  />
                  {filters()}
                  {selected ? (
                    <>
                      <View style={s.card}>
                        <Text style={s.label}>Confirmed balance estimate</Text>
                        <BalanceTotals
                          totals={valuation.balances(
                            confirmedPersonBalances(selected.debts, me?.id),
                          )}
                        />
                      </View>
                      <Disclosure title="Confirmed balances by currency">
                        {originalAmounts(
                          confirmedPersonBalances(selected.debts, me?.id),
                        )}
                      </Disclosure>
                      {rows(filtered(selected.debts))}
                    </>
                  ) : allRequests ? (
                    rows(filtered(sorted))
                  ) : (
                    <>
                      <View style={ui.list}>
                        {[...groups.values()]
                          .filter((group) => filtered(group.debts).length > 0)
                          .map((group, index) => {
                            const awaiting = group.debts.filter(
                              (debt) => debt.status === "pending",
                            ).length;
                            const disputed = group.debts.filter(
                              (debt) => debt.status === "disputed",
                            ).length;
                            return (
                              <React.Fragment key={group.key}>
                                {index > 0 && <View style={ui.line} />}
                                <NavigationRow
                                  title={group.email}
                                  subtitle={`${group.debts.length} ${group.debts.length === 1 ? "request" : "requests"}${awaiting ? ` · ${awaiting} pending` : ""}${disputed ? ` · ${disputed} need resolution` : ""}`}
                                  accessibilityLabel={`Open person ${group.email}`}
                                  onPress={() => setPerson(group.key)}
                                />
                              </React.Fragment>
                            );
                          })}
                      </View>
                      {loaded &&
                        ![...groups.values()].some(
                          (g) => filtered(g.debts).length,
                        ) && (
                          <View style={s.card}>
                            <Text style={s.cardTitle}>No people here yet</Text>
                            <Text style={s.body}>
                              Add a debt or change the filter to find your
                              existing requests.
                            </Text>
                          </View>
                        )}
                      <ContextAction
                        title="All requests"
                        onPress={() => showRequests()}
                      />
                    </>
                  )}
                </>
              )
            ) : tab === "vaults" ? (
              <AccountVaults
                key={owner}
                token={token}
                contactDirectoryStatus={contactDirectoryStatus}
                ownerId={owner}
                mainCurrency={valuation.currency}
                people={savedPeople}
                onPersonCreated={recordCreatedPerson}
                onMemberPageActive={setVaultMemberPageActive}
                rootRevision={vaultRootRevision}
                createRevision={vaultCreateRevision}
                onLedgerChanged={() => void loadVaultBalances()}
                onNavigate={() =>
                  listRef.current?.scrollTo({ y: 0, animated: false })
                }
              />
            ) : (
              <>
                <Text style={s.title}>Settings</Text>
                <AppearanceSettings />
                <CurrencySettings
                  settings={accountCurrency.settings}
                  save={accountCurrency.save}
                  unavailable={accountCurrency.unavailable}
                  onRetry={() => void accountCurrency.reload()}
                />
                <Disclosure
                  title={DEMO ? "Local demo" : "Account mode"}
                  summary={
                    DEMO
                      ? "Demo identities"
                      : me?.email || "Connecting your account…"
                  }
                >
                  <Text style={s.body}>
                    {DEMO
                      ? "Demo records may disappear when the local API restarts."
                      : "Shared requests are stored with your account. Device-only records stay on this device."}
                  </Text>
                </Disclosure>
                {DEMO && (
                  <View style={s.card}>
                    <Text style={s.label}>LOCAL DEMO · VIEW AS</Text>
                    {(["lender", "borrower"] as const).map((p) => (
                      <Pressable
                        key={p}
                        accessibilityRole="button"
                        accessibilityState={{ selected: persona === p }}
                        onPress={() => setPersona(p)}
                        style={[s.button, s.secondary]}
                      >
                        <Text style={s.cardTitle}>
                          {p === "lender" ? "Alex · lender" : "John · borrower"}
                          {persona === p ? " ✓" : ""}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                )}
                {(onExit || (!DEMO && signOut)) && (
                  <View style={ui.list}>
                    {onExit && (
                      <NavigationRow title="Mode selection" onPress={onExit} />
                    )}
                    {!DEMO && signOut && (
                      <>
                        {onExit && <View style={ui.line} />}
                        <NavigationRow
                          title="Sign out"
                          onPress={() => void signOut()}
                        />
                      </>
                    )}
                  </View>
                )}
              </>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </MobileShell>
      <PersonEditor
        key={owner}
        visible={personEditor}
        people={savedPeople}
        onUseSavedPerson={useSavedPerson}
        contactDirectoryStatus={contactDirectoryStatus}
        onClose={() => setPersonEditor(false)}
        onSave={addSavedPerson}
        busy={peopleCreating}
        error={peopleError}
      />
      <Modal
        visible={creating}
        animationType="slide"
        onRequestClose={() => setCreating(false)}
      >
        <SafeAreaView style={s.safe}>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === "ios" ? "padding" : "height"}
          >
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={s.page}
            >
              <View style={s.rowBetween}>
                <Text style={[s.sectionTitle, { flex: 1 }]}>
                  Add a shared debt
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                  onPress={() => setCreating(false)}
                  style={s.close}
                >
                  <Ionicons name="close" size={24} color={colors.ink} />
                </Pressable>
              </View>
              <Text style={s.body}>
                The borrower must confirm before this debt counts toward
                balances.
              </Text>
              <Text style={s.label}>Borrower email</Text>
              <TextInput
                placeholderTextColor={colors.placeholder}
                selectionColor={colors.selection}
                keyboardAppearance={scheme}
                accessibilityLabel="Borrower email"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                maxLength={254}
                placeholder="friend@example.com"
                style={s.input}
              />
              <CurrencyField
                label="Debt currency"
                value={draftCurrency}
                onChange={setDraftCurrency}
                disabled={busy}
              />
              <Text style={s.label}>Amount · {draftCurrency}</Text>
              <TextInput
                placeholderTextColor={colors.placeholder}
                selectionColor={colors.selection}
                keyboardAppearance={scheme}
                accessibilityLabel={`Amount in ${draftCurrency}`}
                value={amount}
                onChangeText={setAmount}
                keyboardType="decimal-pad"
                placeholder="0"
                style={s.input}
              />
              <Text style={s.label}>Description</Text>
              <TextInput
                placeholderTextColor={colors.placeholder}
                selectionColor={colors.selection}
                keyboardAppearance={scheme}
                accessibilityLabel="Description"
                value={note}
                onChangeText={setNote}
                maxLength={500}
                placeholder="Dinner, a trip, a little help…"
                style={s.input}
              />
              <Text style={s.small}>
                No email or push notification is sent in this pilot.
              </Text>
              {!!error && (
                <Text accessibilityRole="alert" style={s.error}>
                  {error}
                </Text>
              )}
              {button("Send for confirmation", () => void create())}
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </>
  );
}
function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.paper },
    page: {
      width: "100%",
      maxWidth: 760,
      alignSelf: "center",
      padding: 20,
      paddingBottom: 32,
      gap: 16,
    },
    title: {
      fontSize: 29,
      lineHeight: 35,
      fontWeight: "600",
      letterSpacing: -1,
      color: colors.ink,
    },
    sectionTitle: { fontSize: 20, fontWeight: "600", color: colors.ink },
    cardTitle: { fontSize: 15, fontWeight: "600", color: colors.ink },
    body: { fontSize: 15, lineHeight: 22, color: colors.muted },
    small: { fontSize: 12, lineHeight: 18, color: colors.muted },
    label: { fontSize: 13, fontWeight: "600", color: colors.ink },
    card: {
      padding: 17,
      borderRadius: 17,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.line,
      gap: 12,
    },
    rowBetween: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      gap: 10,
    },
    balanceCard: {
      backgroundColor: colors.balance,
      padding: 16,
      borderRadius: 16,
      gap: 7,
    },
    balanceAmount: { fontSize: 32, fontWeight: "600", color: colors.onBalance },
    balanceValue: { fontSize: 23, fontWeight: "600", color: colors.onBalance },
    balanceSmall: {
      fontSize: 12,
      lineHeight: 18,
      color: colors.onBalanceMuted,
    },
    divider: {
      height: 1,
      backgroundColor: colors.balanceLine,
      marginVertical: 6,
    },
    button: {
      minHeight: 46,
      padding: 13,
      borderRadius: 12,
      backgroundColor: colors.action,
      alignItems: "center",
      justifyContent: "center",
    },
    buttonText: { fontSize: 14, fontWeight: "600", color: colors.onAction },
    secondary: { backgroundColor: colors.pale },
    disabled: { opacity: 0.5 },
    filters: { gap: 8 },
    filter: {
      minHeight: 44,
      paddingHorizontal: 15,
      justifyContent: "center",
      borderRadius: 22,
      backgroundColor: colors.pale,
    },
    activeFilter: { backgroundColor: colors.action },
    input: {
      minHeight: 51,
      borderWidth: 1,
      borderColor: colors.inputBorder,
      borderRadius: 11,
      backgroundColor: colors.surface,
      padding: 15,
      color: colors.ink,
      fontSize: 16,
    },
    close: {
      minHeight: 44,
      minWidth: 44,
      alignItems: "center",
      justifyContent: "center",
    },
    error: {
      backgroundColor: colors.errorSurface,
      color: colors.errorText,
      fontSize: 14,
      lineHeight: 21,
      padding: 14,
      borderRadius: 10,
    },
  });
}

const sByScheme = {
  light: createStyles(palettes.light),
  dark: createStyles(palettes.dark),
};
