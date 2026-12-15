import React from "react";
import { Text, View } from "react-native";
import { useUi } from "../offline/ui";
import {
  money,
  type Currency,
  type BalanceRow,
  type createValuation,
} from "./model";

type Valuation = ReturnType<typeof createValuation>;
type Totals = ReturnType<Valuation["balances"]>;

export function AmountEstimate({
  minor,
  currency,
  valuation,
}: {
  minor: number;
  currency: Currency;
  valuation: Valuation;
}) {
  const { s } = useUi();
  if (currency === valuation.currency) return null;
  const converted = valuation.amount(minor, currency);
  return (
    <Text style={s.small}>
      {converted === null
        ? `Rate needed for ${currency} → ${valuation.currency}`
        : `≈ ${money(converted, valuation.currency)}`}
    </Text>
  );
}

export function totalAmount(totals: Totals, field: keyof Totals["unknown"]) {
  return totals.unknown[field] ? "—" : money(totals[field], totals.currency);
}

export function BalanceColumns({
  totals,
  ready,
  accessibilityPrefix,
}: {
  totals: Totals;
  ready: boolean;
  accessibilityPrefix?: string;
}) {
  const { s, c } = useUi();
  return (
    <View style={[s.row, { alignItems: "flex-start" }]}>
      {(["receivableMinor", "payableMinor"] as const).map((field) => {
        const incoming = field === "receivableMinor";
        const color = incoming ? c.onBalanceReceivable : c.onBalancePayable;
        return (
          <View key={field} style={{ gap: 3, flexGrow: 1, maxWidth: "100%" }}>
            <Text style={s.balanceSmall}>
              {incoming ? "Owed to you" : "You owe"}
            </Text>
            <Text
              accessibilityLabel={
                accessibilityPrefix &&
                accessibilityPrefix + (incoming ? " receivable" : " payable")
              }
              style={[
                s.balanceValue,
                ready &&
                  !totals.unknown[field] &&
                  totals[field] > 0n && { color },
              ]}
            >
              {ready ? totalAmount(totals, field) : "—"}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

export function BalanceLines({
  balance,
  currency,
  accessibilityPrefix,
}: {
  balance: Omit<BalanceRow, "currency"> & { unknown?: Totals["unknown"] };
  currency: Currency;
  accessibilityPrefix?: string;
}) {
  const { s, c } = useUi();
  return (
    <>
      {(["receivableMinor", "payableMinor"] as const).map((field) => {
        const incoming = field === "receivableMinor";
        const amount = balance[field];
        const unknown = balance.unknown?.[field];
        const color =
          unknown || !amount ? c.ink : incoming ? c.accent : c.payable;
        return (
          <Text
            key={field}
            accessibilityLabel={
              accessibilityPrefix &&
              accessibilityPrefix + (incoming ? " receivable" : " payable")
            }
            style={[s.label, { color, flexShrink: 1 }]}
          >
            {incoming ? "Owed to you" : "You owe"} ·{" "}
            {unknown ? "—" : money(amount, currency)}
          </Text>
        );
      })}
    </>
  );
}

export function BalanceTotals({
  totals,
  accessibilityPrefix,
}: {
  totals: Totals;
  accessibilityPrefix?: string;
}) {
  const { s } = useUi();
  return (
    <View style={{ gap: 5 }}>
      <BalanceLines
        balance={totals}
        currency={totals.currency}
        accessibilityPrefix={accessibilityPrefix}
      />
      {!!totals.missingCurrencies.length && (
        <Text style={s.small} accessibilityRole="status">
          {incompleteLabel(totals.missingCurrencies)}
        </Text>
      )}
    </View>
  );
}

export function incompleteLabel(currencies: Currency[]) {
  return `Incomplete total · Rate needed for ${currencies.join(", ")}`;
}
