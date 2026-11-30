import React from "react";
import { Text, View } from "react-native";
import type { Ledger, LocalRecord, Vault } from "./model";
import { recordBalanceRows, vaultBalanceRows } from "./model";
import type { createValuation } from "../currency/model";
import { incompleteLabel, totalAmount } from "../currency/Amounts";
import { ContextAction, useUi } from "./ui";
export default function OfflineOverview({
  ledger,
  valuation,
  ready,
  busy,
  onAddDebt,
  onCreateVault,
  onPeople,
  onVaults,
  recordRow,
  vaultRow,
}: {
  ledger: Ledger;
  valuation: ReturnType<typeof createValuation>;
  ready: boolean;
  busy: boolean;
  onAddDebt: () => void;
  onCreateVault: () => void;
  onPeople: () => void;
  onVaults: () => void;
  recordRow: (r: LocalRecord) => React.ReactNode;
  vaultRow: (v: Vault) => React.ReactNode;
}) {
  const { c, s } = useUi();
  const balance = valuation.balances([
    ...recordBalanceRows(ledger.records),
    ...vaultBalanceRows(ledger.vaults),
  ]);
  return (
    <>
      <Text accessibilityRole="header" style={s.title}>
        Home
      </Text>
      <View
        style={[
          s.card,
          {
            backgroundColor: c.balance,
            borderColor: c.balance,
            padding: 16,
            gap: 10,
          },
        ]}
      >
        <Text style={[s.tag, { color: c.onBalanceMuted }]}>
          REMAINING ON YOUR RECORDS
        </Text>
        <View style={[s.row, { alignItems: "flex-start" }]}>
          <View style={{ gap: 3, flexGrow: 1 }}>
            <Text style={{ color: c.onBalanceMuted, fontSize: 12 }}>
              Owed to you
            </Text>
            <Text
              accessibilityLabel="Offline receivable"
              style={{ fontSize: 24, fontWeight: "600", color: c.onBalance }}
            >
              {ready ? totalAmount(balance, "receivableMinor") : "—"}
            </Text>
          </View>
          <View style={{ gap: 3, flexGrow: 1 }}>
            <Text style={{ color: c.onBalanceMuted, fontSize: 12 }}>
              You owe
            </Text>
            <Text
              style={{ fontSize: 24, fontWeight: "600", color: c.onBalance }}
            >
              {ready ? totalAmount(balance, "payableMinor") : "—"}
            </Text>
          </View>
        </View>
        <Text style={{ fontSize: 11, lineHeight: 17, color: c.onBalanceMuted }}>
          {ready && balance.missingCurrencies.length > 0
            ? incompleteLabel(balance.missingCurrencies)
            : "Estimated using saved rates · Includes archived vaults"}
        </Text>
      </View>
      <View style={s.rowBetween}>
        <Text accessibilityRole="header" style={[s.section, { flexShrink: 1 }]}>
          Recent records
        </Text>
        <ContextAction
          title="+ Add debt"
          disabled={!ready || busy}
          onPress={onAddDebt}
        />
      </View>
      {ledger.records.length > 0 ? (
        <View style={s.list}>
          {ledger.records.slice(0, 3).map((record, index) => (
            <React.Fragment key={record.id}>
              {index > 0 && <View style={s.line} />}
              {recordRow(record)}
            </React.Fragment>
          ))}
        </View>
      ) : (
        <Text style={s.body}>
          No personal records yet. Add money you lent or borrowed.
        </Text>
      )}
      <ContextAction
        title="All people"
        icon="arrow-forward"
        onPress={onPeople}
      />
      <View style={s.rowBetween}>
        <Text accessibilityRole="header" style={[s.section, { flexShrink: 1 }]}>
          Your vaults
        </Text>
        <ContextAction
          title="Create vault"
          icon="add"
          disabled={!ready || busy}
          onPress={onCreateVault}
        />
      </View>
      {ledger.vaults.some((vault) => !vault.archived) && (
        <View style={s.list}>
          {ledger.vaults
            .filter((vault) => !vault.archived)
            .slice(0, 2)
            .map((vault, index) => (
              <React.Fragment key={vault.id}>
                {index > 0 && <View style={s.line} />}
                {vaultRow(vault)}
              </React.Fragment>
            ))}
        </View>
      )}
      <ContextAction
        title="View all vaults"
        icon="arrow-forward"
        onPress={onVaults}
      />
      {!ledger.vaults.some((v) => !v.archived) && (
        <Text style={s.body}>No active vaults yet.</Text>
      )}
    </>
  );
}
