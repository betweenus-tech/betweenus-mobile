import React from "react";
import { Text, View } from "react-native";
import { useUi } from "../offline/ui";
import {
  balanceText,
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

const directions = [
  { field: "receivableMinor", title: "Owed to you", id: "receivable" },
  { field: "payableMinor", title: "You owe", id: "payable" },
] as const;

export function BalanceColumns({
  totals,
  ready,
  testIDPrefix,
}: {
  totals: Totals;
  ready: boolean;
  testIDPrefix?: string;
}) {
  const { s, c } = useUi();
  return (
    <View style={[s.row, { alignItems: "flex-start" }]}>
      {directions.map(({ field, title, id }) => {
        const incoming = field === "receivableMinor";
        const amount = balanceText(
          title,
          ready && !totals.unknown[field] ? totals[field] : null,
          totals.currency,
        );
        const color = incoming ? c.onBalanceReceivable : c.onBalancePayable;
        return (
          <View key={field} style={{ gap: 3, flexGrow: 1, maxWidth: "100%" }}>
            <Text aria-hidden style={s.balanceSmall}>
              {title}
            </Text>
            <Text
              accessibilityLabel={amount.label}
              testID={testIDPrefix && `${testIDPrefix}-${id}`}
              style={[
                s.balanceValue,
                ready &&
                  !totals.unknown[field] &&
                  totals[field] > 0n && { color },
              ]}
            >
              {amount.value}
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
  testIDPrefix,
}: {
  balance: Omit<BalanceRow, "currency"> & { unknown?: Totals["unknown"] };
  currency: Currency;
  testIDPrefix?: string;
}) {
  const { s, c } = useUi();
  return (
    <>
      {directions.map(({ field, title, id }) => {
        const incoming = field === "receivableMinor";
        const minor = balance.unknown?.[field] ? null : balance[field];
        const amount = balanceText(title, minor, currency);
        const color = !minor ? c.ink : incoming ? c.accent : c.payable;
        return (
          <Text
            key={field}
            accessibilityLabel={amount.label}
            testID={testIDPrefix && `${testIDPrefix}-${id}`}
            style={[s.label, { color, flexShrink: 1 }]}
          >
            {title} · {amount.value}
          </Text>
        );
      })}
    </>
  );
}

export function BalanceTotals({
  totals,
  testIDPrefix,
}: {
  totals: Totals;
  testIDPrefix?: string;
}) {
  const { s } = useUi();
  return (
    <View style={{ gap: 5 }}>
      <BalanceLines
        balance={totals}
        currency={totals.currency}
        testIDPrefix={testIDPrefix}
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
