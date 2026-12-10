import { CurrencyField } from "../currency/CurrencySettings";
import { LEGACY_CURRENCY, money, type Currency } from "../currency/model";
import React, { useEffect, useRef, useState } from "react";
import { BackHandler, Text, View } from "react-native";
import AccountEvents from "../events/AccountEvents";
import { request, type Balance } from "../api";
import {
  Button,
  Choice,
  ContextAction,
  DetailPage,
  Disclosure,
  Field,
  NavigationRow,
  Sheet,
  useUi,
} from "../offline/ui";
import PersonEditor, {
  type ContactDirectoryStatus,
} from "../people/PersonEditor";
import {
  personRequest,
  validateSavedPerson,
  type PersonInput,
  type SavedPerson,
} from "../people/model";
import MemberPicker from "./MemberPicker";

type Vault = {
  id: string;
  title: string;
  kind: "temporary" | "permanent";
  currency?: Currency;
  archived: boolean;
  memberIds: string[];
  createdAt: string;
  updatedAt: string;
  eventCount?: number;
  balances?: Balance[];
};
type VaultDetail = {
  vault: Vault;
  members: SavedPerson[];
  history: {
    id: string;
    action:
      | "created"
      | "member_added"
      | "member_removed"
      | "currency_changed"
      | "archived"
      | "reactivated";
    personId: string | null;
    actorId: string;
    createdAt: string;
  }[];
};

export default function AccountVaults({
  token,
  ownerId,
  mainCurrency,
  people,
  onPersonCreated,
  contactDirectoryStatus,
  rootRevision = 0,
  createRevision = 0,
  onLedgerChanged,
  onMemberPageActive,
  onNavigate,
}: {
  token: string;
  ownerId: string;
  mainCurrency: Currency;
  people: SavedPerson[];
  contactDirectoryStatus?: ContactDirectoryStatus;
  onPersonCreated: (person: SavedPerson) => void;
  rootRevision?: number;
  createRevision?: number;
  onLedgerChanged?: () => void;
  onMemberPageActive: (active: boolean) => void;
  onNavigate?: () => void;
}) {
  const { s } = useUi();
  const [vaults, setVaults] = useState<Vault[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [detail, setDetail] = useState<VaultDetail | null>(null);
  const selectedVaultId = useRef<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [currency, setCurrency] = useState<Currency>(mainCurrency);
  const [editingCurrency, setEditingCurrency] = useState(false);
  const [creating, setCreating] = useState(false);
  const [managing, setManaging] = useState(false);
  const [personEditor, setPersonEditor] = useState(false);
  const [personError, setPersonError] = useState("");
  const [draftError, setDraftError] = useState("");
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<"temporary" | "permanent">("permanent");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [addedPeople, setAddedPeople] = useState<SavedPerson[]>([]);
  const latest = useRef({ token, ownerId, onPersonCreated });
  latest.current = { token, ownerId, onPersonCreated };
  const active = useRef(false);
  const epoch = useRef(0);
  const listRequest = useRef(0);
  const detailRequest = useRef(0);
  const saving = useRef(false);
  const allPeople = [
    ...people,
    ...[...addedPeople, ...(detail?.members ?? [])].filter(
      (p, index, items) =>
        !people.some((item) => item.id === p.id) &&
        items.findIndex((item) => item.id === p.id) === index,
    ),
  ];

  function showDetail(value: VaultDetail | null) {
    selectedVaultId.current = value?.vault.id ?? null;
    setDetail(value);
  }

  function current(generation: number, owner: string) {
    return (
      active.current &&
      epoch.current === generation &&
      latest.current.ownerId === owner
    );
  }
  async function loadList() {
    const generation = epoch.current,
      owner = latest.current.ownerId;
    const sequence = ++listRequest.current;
    setLoading(true);
    setError("");
    try {
      const result = await request<{ vaults: Vault[] }>(
        "/vaults",
        latest.current.token,
      );
      if (current(generation, owner) && sequence === listRequest.current)
        setVaults(result.vaults);
    } catch (e) {
      if (current(generation, owner) && sequence === listRequest.current)
        setError((e as Error).message);
    } finally {
      if (current(generation, owner) && sequence === listRequest.current)
        setLoading(false);
    }
  }
  useEffect(() => {
    active.current = true;
    epoch.current++;
    saving.current = false;
    setBusy(false);
    setVaults([]);
    showDetail(null);
    setSelectedEventId(null);
    setCreating(false);
    setManaging(false);
    setEditingCurrency(false);
    setPersonEditor(false);
    setAddedPeople([]);
    setSelectedIds([]);
    setTitle("");
    setDraftError("");
    setPersonError("");
    void loadList();
    return () => {
      active.current = false;
      epoch.current++;
    };
  }, [ownerId]);
  useEffect(() => {
    onMemberPageActive(managing);
    return () => onMemberPageActive(false);
  }, [managing, onMemberPageActive]);

  const addingMember = managing && personEditor;
  useEffect(() => {
    onNavigate?.();
  }, [selectedEventId, managing, addingMember]);
  const previousRoot = useRef(rootRevision);
  useEffect(() => {
    if (previousRoot.current === rootRevision) return;
    previousRoot.current = rootRevision;
    epoch.current++;
    detailRequest.current++;
    saving.current = false;
    setBusy(false);
    showDetail(null);
    setSelectedEventId(null);
    setCreating(false);
    setManaging(false);
    setEditingCurrency(false);
    setPersonEditor(false);
    void loadList();
  }, [rootRevision]);

  function backToList() {
    detailRequest.current++;
    setSelectedEventId(null);
    showDetail(null);
    void loadList();
  }

  function backFromManageMembers() {
    if (busy) return;
    if (personEditor) {
      setPersonError("");
      setPersonEditor(false);
    } else {
      setDraftError("");
      setManaging(false);
    }
  }

  useEffect(() => {
    if (!detail || creating || editingCurrency || (personEditor && !managing))
      return;
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        if (!busy) {
          if (managing) backFromManageMembers();
          else if (selectedEventId) setSelectedEventId(null);
          else backToList();
        }
        return true;
      },
    );
    return () => subscription.remove();
  }, [
    detail,
    selectedEventId,
    creating,
    managing,
    editingCurrency,
    personEditor,
    busy,
  ]);

  const previousCreate = useRef(0);
  useEffect(() => {
    if (!createRevision || previousCreate.current === createRevision) return;
    previousCreate.current = createRevision;
    beginCreate();
  }, [createRevision]);

  async function openDetail(id: string) {
    const generation = epoch.current,
      owner = latest.current.ownerId;
    const sequence = ++detailRequest.current;
    setLoading(true);
    setError("");
    try {
      const result = await request<VaultDetail>(
        `/vaults/${encodeURIComponent(id)}`,
        latest.current.token,
      );
      if (current(generation, owner) && sequence === detailRequest.current) {
        if (detail?.vault.id !== id) onNavigate?.();
        showDetail(result);
        setVaults((previous) =>
          previous.map((item) =>
            item.id === result.vault.id ? result.vault : item,
          ),
        );
      }
    } catch (e) {
      if (current(generation, owner) && sequence === detailRequest.current)
        setError((e as Error).message);
    } finally {
      if (current(generation, owner) && sequence === detailRequest.current)
        setLoading(false);
    }
  }
  function beginCreate() {
    setTitle("");
    setKind("permanent");
    setCurrency(mainCurrency);
    setSelectedIds([]);
    setDraftError("");
    setCreating(true);
  }
  function validateMembers() {
    if (
      selectedIds.length > 100 ||
      new Set(selectedIds).size !== selectedIds.length ||
      selectedIds.some((id) => !allPeople.some((p) => p.id === id))
    ) {
      throw new Error("Choose up to 100 different saved people.");
    }
  }
  function invalidateReads() {
    // Earlier GETs may describe the state before this confirmed write.
    listRequest.current++;
    detailRequest.current++;
    setLoading(false);
    setError("");
  }
  async function saveVault() {
    if (saving.current) return;
    try {
      if (!title.trim() || title.trim().length > 100 || title.includes("\0"))
        throw new Error("Enter a vault title up to 100 characters.");
      validateMembers();
    } catch (e) {
      setDraftError((e as Error).message);
      return;
    }
    saving.current = true;
    setBusy(true);
    setDraftError("");
    const generation = epoch.current,
      owner = latest.current.ownerId;
    try {
      const result = await request<VaultDetail>(
        "/vaults",
        latest.current.token,
        { title: title.trim(), kind, memberIds: selectedIds, currency },
      );
      if (!current(generation, owner)) return;
      invalidateReads();
      setVaults((items) => [
        result.vault,
        ...items.filter((v) => v.id !== result.vault.id),
      ]);
      showDetail(result);
      setCreating(false);
    } catch (e) {
      if (current(generation, owner))
        setDraftError(
          `${(e as Error).message} The vault may have been saved. Close this draft and refresh the vault list before retrying to avoid duplicates.`,
        );
    } finally {
      if (current(generation, owner)) {
        saving.current = false;
        setBusy(false);
      }
    }
  }
  async function saveCurrency() {
    if (!detail || saving.current) return;
    const vaultId = detail.vault.id;
    const generation = epoch.current;
    const owner = latest.current.ownerId;
    saving.current = true;
    setBusy(true);
    setDraftError("");
    try {
      const result = await request<VaultDetail>(
        `/vaults/${vaultId}/currency`,
        latest.current.token,
        { currency },
        "PATCH",
      );
      if (!current(generation, owner) || selectedVaultId.current !== vaultId)
        return;
      invalidateReads();
      showDetail(result);
      setVaults((items) =>
        items.map((item) => (item.id === vaultId ? result.vault : item)),
      );
      setEditingCurrency(false);
      onLedgerChanged?.();
    } catch (e) {
      if (current(generation, owner)) setDraftError((e as Error).message);
    } finally {
      if (current(generation, owner)) {
        saving.current = false;
        setBusy(false);
      }
    }
  }
  async function saveRoster() {
    if (!detail || saving.current) return;
    try {
      validateMembers();
    } catch (e) {
      setDraftError((e as Error).message);
      return;
    }
    saving.current = true;
    setBusy(true);
    setDraftError("");
    const generation = epoch.current,
      owner = latest.current.ownerId;
    const initial = detail;
    try {
      // Each route is idempotent; preserve the desired draft if a later change fails.
      const removed = initial.vault.memberIds.filter(
        (id) => !selectedIds.includes(id),
      );
      const added = selectedIds.filter(
        (id) => !initial.vault.memberIds.includes(id),
      );
      for (const [ids, suffix] of [
        [removed, "/remove"],
        [added, ""],
      ] as const) {
        for (const personId of ids) {
          const result = await request<VaultDetail>(
            `/vaults/${encodeURIComponent(initial.vault.id)}/members${suffix}`,
            latest.current.token,
            { personId },
          );
          if (!current(generation, owner)) return;
          invalidateReads();
          showDetail(result);
          setVaults((items) =>
            items.map((v) => (v.id === result.vault.id ? result.vault : v)),
          );
        }
      }
      setManaging(false);
    } catch (e) {
      if (current(generation, owner))
        setDraftError(
          `${(e as Error).message} Some changes may already be saved. Your selection is kept; retry safely to finish, or go back and reload the vault.`,
        );
    } finally {
      if (current(generation, owner)) {
        saving.current = false;
        setBusy(false);
      }
    }
  }
  function useSavedPerson(personId: string) {
    setSelectedIds((ids) =>
      ids.length < 100 && !ids.includes(personId) ? [...ids, personId] : ids,
    );
    setPersonEditor(false);
  }
  async function savePerson(input: PersonInput) {
    if (saving.current) return false;
    let body: ReturnType<typeof personRequest>;
    try {
      body = personRequest(input);
    } catch (e) {
      setPersonError((e as Error).message);
      return false;
    }
    saving.current = true;
    setBusy(true);
    setPersonError("");
    const generation = epoch.current,
      owner = latest.current.ownerId;
    try {
      const { person } = await request<{ person: SavedPerson }>(
        "/people",
        latest.current.token,
        body,
      );
      if (!current(generation, owner)) return false;
      validateSavedPerson(person);
      setAddedPeople((items) => [
        ...items.filter((p) => p.id !== person.id),
        person,
      ]);
      latest.current.onPersonCreated(person);
      useSavedPerson(person.id);
      return true;
    } catch (e) {
      if (current(generation, owner))
        setPersonError(
          `${(e as Error).message} If the response was interrupted, check People before saving again to avoid duplicates.`,
        );
      return false;
    } finally {
      if (current(generation, owner)) {
        saving.current = false;
        setBusy(false);
      }
    }
  }
  function vaultRow(vault: Vault, index: number) {
    return (
      <React.Fragment key={vault.id}>
        {index > 0 && <View style={s.line} />}
        <NavigationRow
          title={vault.title}
          subtitle={`${vault.kind === "permanent" ? "Permanent" : "Temporary"} · ${vault.currency ?? LEGACY_CURRENCY} · ${vault.memberIds.length} members`}
          accessibilityLabel={`Open ${vault.title}`}
          disabled={loading}
          onPress={() => void openDetail(vault.id)}
        />
      </React.Fragment>
    );
  }

  const picker = (
    <MemberPicker
      people={allPeople}
      selectedIds={selectedIds}
      onChange={setSelectedIds}
      disabled={busy}
      onAddPerson={() => {
        setPersonError("");
        setPersonEditor(true);
      }}
    />
  );
  const vaultContent = (
    <View style={{ gap: 18, display: managing ? "none" : "flex" }}>
      {detail ? (
        <>
          {!selectedEventId && (
            <>
              <ContextAction
                title="Back to vaults"
                icon="chevron-back"
                disabled={busy}
                onPress={backToList}
              />
              <View style={{ gap: 4 }}>
                <Text accessibilityRole="header" style={s.title}>
                  {detail.vault.title}
                </Text>
                <Text style={s.small}>
                  {detail.vault.kind === "permanent"
                    ? "Permanent"
                    : "Temporary"}{" "}
                  vault · {detail.vault.currency ?? LEGACY_CURRENCY}
                  {detail.vault.archived ? " · Archived" : ""}
                </Text>
              </View>
              {!!detail.vault.balances?.length && (
                <View style={s.card}>
                  <Text accessibilityRole="header" style={s.cardTitle}>
                    Outstanding balances
                  </Text>
                  {detail.vault.balances.map((balance) => (
                    <View key={balance.currency} style={s.row}>
                      <Text style={s.label}>
                        Owed to you ·{" "}
                        {money(balance.receivableMinor, balance.currency)}
                      </Text>
                      <Text style={s.label}>
                        You owe ·{" "}
                        {money(balance.payableMinor, balance.currency)}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </>
          )}
          <AccountEvents
            token={token}
            ownerId={ownerId}
            vault={detail.vault}
            people={allPeople}
            contactDirectoryStatus={contactDirectoryStatus}
            onPersonCreated={onPersonCreated}
            selectedEventId={selectedEventId}
            onSelectEvent={(id) => {
              if (selectedVaultId.current === detail.vault.id)
                setSelectedEventId(id);
            }}
            vaultCurrencyActions={
              <>
                <Text style={s.small}>
                  Vault currency · {detail.vault.currency ?? LEGACY_CURRENCY}
                </Text>
                {detail.vault.eventCount === 0 && !detail.vault.archived && (
                  <ContextAction
                    title="Change vault currency"
                    disabled={busy}
                    onPress={() => {
                      setCurrency(detail.vault.currency ?? LEGACY_CURRENCY);
                      setDraftError("");
                      setEditingCurrency(true);
                    }}
                  />
                )}
              </>
            }
            onChanged={() => {
              if (selectedVaultId.current !== detail.vault.id) return;
              invalidateReads();
              void openDetail(detail.vault.id);
              onLedgerChanged?.();
            }}
          />
          {!selectedEventId && (
            <>
              <Disclosure
                key={`${detail.vault.id}-members`}
                title="Vault members"
                summary={`${detail.members.length} saved`}
              >
                <Text style={s.small}>
                  Members are suggested for future expenses. Adding someone does
                  not grant access or send an invitation.
                </Text>
                {!detail.members.length && (
                  <Text style={s.small}>No saved members yet.</Text>
                )}
                {detail.members.map((person, index) => (
                  <View key={person.id} style={s.history}>
                    <Text style={s.label}>{person.name}</Text>
                    <Text style={s.small}>
                      {person.email ||
                        person.phone ||
                        `Saved person ${index + 1}`}
                    </Text>
                  </View>
                ))}
                {!detail.vault.archived && (
                  <ContextAction
                    title="Manage members"
                    disabled={busy}
                    onPress={() => {
                      setSelectedIds([...detail.vault.memberIds]);
                      setDraftError("");
                      setManaging(true);
                    }}
                  />
                )}
              </Disclosure>
              <Disclosure
                key={`${detail.vault.id}-history`}
                title="Membership history"
                summary={`${detail.history.length} entries`}
              >
                {detail.history.map((entry) => (
                  <View key={entry.id} style={s.history}>
                    <Text style={s.label}>
                      {entry.action === "created"
                        ? "Vault created"
                        : entry.action === "member_added"
                          ? "Member added"
                          : entry.action === "member_removed"
                            ? "Member removed"
                            : entry.action === "currency_changed"
                              ? "Vault currency changed"
                              : entry.action === "archived"
                                ? "Vault archived"
                                : "Vault reactivated"}
                    </Text>
                    <Text style={s.small}>
                      {new Date(entry.createdAt).toLocaleString()}
                    </Text>
                  </View>
                ))}
              </Disclosure>
            </>
          )}
        </>
      ) : (
        <>
          <View style={s.rowBetween}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text accessibilityRole="header" style={s.title}>
                Your vaults
              </Text>
              <Text style={s.small}>Private to this account</Text>
            </View>
            <ContextAction
              title="Create vault"
              icon="add"
              disabled={loading}
              onPress={beginCreate}
            />
          </View>
          {!loading && !vaults.some((vault) => !vault.archived) && !error && (
            <Text style={s.body}>
              No active vaults. Create one and choose members now or later.
            </Text>
          )}
          {!!vaults.some((vault) => !vault.archived) && (
            <View style={s.list}>
              {vaults.filter((vault) => !vault.archived).map(vaultRow)}
            </View>
          )}
          {!!vaults.some((vault) => vault.archived) && (
            <Disclosure
              title="Archived vaults"
              summary={`${vaults.filter((vault) => vault.archived).length} saved`}
            >
              <View style={s.list}>
                {vaults.filter((vault) => vault.archived).map(vaultRow)}
              </View>
            </Disclosure>
          )}
        </>
      )}
      {loading && (
        <Text accessibilityRole="status" style={s.body}>
          Loading vaults…
        </Text>
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      )}
      {!selectedEventId && (
        <ContextAction
          title={detail ? "Reload vault" : "Refresh vaults"}
          icon="refresh"
          disabled={loading || busy}
          onPress={() =>
            void (detail ? openDetail(detail.vault.id) : loadList())
          }
        />
      )}
      <Sheet
        visible={creating && !personEditor}
        title="Create vault"
        onClose={() => {
          if (!busy) setCreating(false);
        }}
      >
        <Field
          label="Vault title"
          value={title}
          onChangeText={setTitle}
          maxLength={100}
          editable={!busy}
        />
        <CurrencyField
          label="Vault currency"
          value={currency}
          onChange={setCurrency}
          disabled={busy}
        />
        <Text style={s.label}>Vault kind</Text>
        <View style={s.row}>
          <Choice
            title="Permanent"
            active={kind === "permanent"}
            onPress={() => {
              if (!busy) setKind("permanent");
            }}
          />
          <Choice
            title="Temporary"
            active={kind === "temporary"}
            onPress={() => {
              if (!busy) setKind("temporary");
            }}
          />
        </View>
        <Disclosure
          title="Choose vault members"
          summary={`${selectedIds.length} selected · optional`}
        >
          {picker}
        </Disclosure>
        {!!draftError && (
          <Text accessibilityRole="alert" style={s.error}>
            {draftError}
          </Text>
        )}
        <Button
          title={busy ? "Saving vault…" : "Save vault"}
          disabled={busy}
          onPress={() => void saveVault()}
        />
      </Sheet>
      <Sheet
        visible={editingCurrency}
        title="Change vault currency"
        onClose={() => {
          if (!busy) setEditingCurrency(false);
        }}
      >
        <CurrencyField
          label="Vault currency"
          value={currency}
          onChange={setCurrency}
          disabled={busy}
        />
        {!!draftError && (
          <Text style={s.error} accessibilityRole="alert">
            {draftError}
          </Text>
        )}
        <Button
          title={busy ? "Saving currency…" : "Save currency"}
          disabled={busy}
          onPress={() => void saveCurrency()}
        />
      </Sheet>
    </View>
  );
  return (
    <>
      {vaultContent}
      <PersonEditor
        visible={personEditor}
        backLabel={managing ? "Back to manage members" : undefined}
        note="Saving this person keeps them in People even if you cancel this vault form."
        onClose={backFromManageMembers}
        people={allPeople}
        onUseSavedPerson={useSavedPerson}
        contactDirectoryStatus={contactDirectoryStatus}
        onSave={savePerson}
        busy={busy}
        error={personError}
      />
      {managing && !personEditor && (
        <DetailPage
          title="Manage members"
          backLabel="Back to vault"
          onBack={backFromManageMembers}
          busy={busy}
        >
          {picker}
          <Text style={s.small}>
            Removing a member keeps their saved Person and all earlier event
            history.
          </Text>
          {!!draftError && (
            <Text accessibilityRole="alert" style={s.error}>
              {draftError}
            </Text>
          )}
          <Button
            title={busy ? "Saving members…" : "Save members"}
            disabled={busy}
            onPress={() => void saveRoster()}
          />
        </DetailPage>
      )}
    </>
  );
}
