import React, { useMemo } from "react";
import { Text, View } from "react-native";
import { LEGACY_CURRENCY, money } from "../currency/model";
import { alphabetical } from "../people/order";
import type { SavedPerson } from "../people/model";
import {
  expensePayer,
  sharedExpenseBalances,
  type Person,
  type Vault,
} from "./model";
import { Button, NavigationRow, useUi } from "./ui";

export default function SharedExpenseDetails({
  vault,
  people,
  busy,
  onAdd,
  onSelect,
}: {
  vault: Vault;
  people: SavedPerson[];
  busy: boolean;
  onAdd: () => void;
  onSelect: (id: string) => void;
}) {
  const { c, s } = useUi();
  const currency = vault.currency ?? LEGACY_CURRENCY;
  const { events } = vault;
  const balances = useMemo(() => sharedExpenseBalances(events), [events]);
  const costs = useMemo(
    () => [...events].reverse().sort((a, b) => b.date.localeCompare(a.date)),
    [events],
  );
  const names = useMemo(() => {
    const directory = new Map(people.map((person) => [person.id, person]));
    const labels = new Map<string, string>();
    const sameNames = new Map<string, string[]>();
    for (const expense of events) {
      for (const person of expense.participants) {
        if (person.isSelf || labels.has(person.id)) continue;
        const name = directory.get(person.id)?.name ?? person.name;
        labels.set(person.id, name);
        const key = name.trim().toLocaleLowerCase();
        const ids = sameNames.get(key) ?? [];
        ids.push(person.id);
        sameNames.set(key, ids);
      }
    }
    for (const [name, ids] of sameNames) {
      if (ids.length === 1 && name !== "you") continue;
      ids.forEach((id, index) => {
        const person = directory.get(id);
        const detail = person?.email || person?.phone || `person ${index + 1}`;
        labels.set(id, `${labels.get(id)} (${detail})`);
      });
    }
    return labels;
  }, [events, people]);
  const label = (person: Person) =>
    person.isSelf ? "You" : (names.get(person.id) ?? person.name);
  return (
    <>
      <View style={s.balanceCard}>
        <Text style={[s.tag, { color: c.onBalanceMuted }]}>WHO OWES WHOM</Text>
        {balances.length ? (
          alphabetical(
            balances,
            (row) => label(row.debtor) + "\n" + label(row.creditor),
          ).map(({ debtor, creditor, amountMinor }) => (
            <Text
              key={JSON.stringify([
                debtor.isSelf ? null : debtor.id,
                creditor.isSelf ? null : creditor.id,
              ])}
              style={[
                s.cardTitle,
                {
                  color: creditor.isSelf
                    ? c.onBalanceReceivable
                    : debtor.isSelf
                      ? c.onBalancePayable
                      : c.onBalance,
                },
              ]}
            >
              {`${label(debtor)} ${debtor.isSelf ? "owe" : "owes"} ${creditor.isSelf ? "you" : label(creditor)} `}
              {money(amountMinor, currency).replace(" ", "\u00a0")}
            </Text>
          ))
        ) : (
          <Text style={[s.cardTitle, { color: c.onBalance }]}>
            {events.length ? "No net balance" : "No balance yet"}
          </Text>
        )}
      </View>
      {!vault.archived && !vault.ended && (
        <Button large title="Add expense" disabled={busy} onPress={onAdd} />
      )}
      <Text accessibilityRole="header" style={s.section}>
        Costs · {costs.length}
      </Text>
      {costs.length ? (
        <View style={s.list}>
          {costs.map((expense, index) => {
            const payer = expensePayer(expense);
            return (
              <React.Fragment key={expense.id}>
                {index > 0 && <View style={s.line} />}
                <NavigationRow
                  icon="receipt-outline"
                  title={expense.title}
                  subtitle={`${expense.date} · Paid by ${payer.isSelf ? "you" : label(payer)}`}
                  trailing={money(expense.totalMinor, currency)}
                  onPress={() => onSelect(expense.id)}
                />
              </React.Fragment>
            );
          })}
        </View>
      ) : (
        <Text style={s.body}>No costs recorded yet.</Text>
      )}
    </>
  );
}
