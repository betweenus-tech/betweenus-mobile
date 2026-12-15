import React from "react";
import { Text, View } from "react-native";
import { homeOutstanding, type Ledger } from "./model";
import { money, type createValuation } from "../currency/model";
import {
  AmountEstimate,
  incompleteLabel,
  totalAmount,
} from "../currency/Amounts";
import { alphabetical } from "../people/order";
import { ContextAction, NavigationRow, useUi } from "./ui";
export default function OfflineOverview({
  ledger,
  valuation,
  ready,
  busy,
  onCreateVault,
  onEvent,
  onRecord,
}: {
  ledger: Ledger;
  valuation: ReturnType<typeof createValuation>;
  ready: boolean;
  busy: boolean;
  onCreateVault: () => void;
  onEvent: (vaultId: string, eventId: string) => void;
  onRecord: (recordId: string) => void;
}) {
  const { c, s } = useUi();
  const outstanding = React.useMemo(() => homeOutstanding(ledger), [ledger]);
  const balance = valuation.balances(outstanding);
  const groups = [
    {
      field: "receivableMinor",
      label: "Owed to you",
      accessibilityLabel: "Offline receivable",
      tint: c.onBalanceReceivable,
      ink: c.accent,
    },
    {
      field: "payableMinor",
      label: "You owe",
      accessibilityLabel: "Offline payable",
      tint: c.onBalancePayable,
      ink: c.payable,
    },
  ] as const;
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
        <Text style={[s.tag, { color: c.onBalanceMuted }]}>YOUR BALANCE</Text>
        <View style={[s.row, { alignItems: "flex-start" }]}>
          {groups.map(({ field, label, accessibilityLabel, tint }) => (
            <View key={field} style={{ gap: 3, flexGrow: 1 }}>
              <Text style={{ color: c.onBalanceMuted, fontSize: 12 }}>
                {label}
              </Text>
              <Text
                accessibilityLabel={accessibilityLabel}
                style={{
                  fontSize: 24,
                  fontWeight: "600",
                  color: balance[field] > 0n ? tint : c.onBalance,
                }}
              >
                {ready ? totalAmount(balance, field) : "—"}
              </Text>
            </View>
          ))}
        </View>
        <Text style={{ fontSize: 11, lineHeight: 17, color: c.onBalanceMuted }}>
          {ready && balance.missingCurrencies.length > 0
            ? incompleteLabel(balance.missingCurrencies)
            : "Includes personal expenses and active spaces. Uses your saved exchange rates."}
        </Text>
      </View>
      <View style={s.rowBetween}>
        <Text accessibilityRole="header" style={[s.section, { flexShrink: 1 }]}>
          Outstanding
        </Text>
        <ContextAction
          title="Create space"
          icon="add"
          disabled={!ready || busy}
          onPress={onCreateVault}
        />
      </View>
      {groups.map(({ field, label, tint, ink }) => {
        const rows = outstanding.filter((item) => item[field] > 0);
        if (!rows.length) return null;
        const borrowed = field === "payableMinor";
        return (
          <View key={field} style={{ gap: 8 }}>
            <View style={[s.row, { gap: 8 }]}>
              <View
                aria-hidden
                style={{
                  width: 4,
                  height: 16,
                  borderRadius: 2,
                  backgroundColor: tint,
                }}
              />
              <Text
                accessibilityRole="header"
                style={[s.cardTitle, { color: ink }]}
              >
                {label}
              </Text>
            </View>
            <View style={s.list}>
              {rows.map((item, index) => {
                const amount = item[field];
                const names = alphabetical(item.counterparties, (name) => name);
                const who = borrowed
                  ? `You owe ${names[0]}`
                  : names.length === 1
                    ? `${names[0]} owes you`
                    : names.length === 2
                      ? `${names[0]} and ${names[1]} owe you`
                      : `${names[0]} and ${names.length - 1} others owe you`;
                return (
                  <React.Fragment key={item.id}>
                    {index > 0 && <View style={s.line} />}
                    <NavigationRow
                      icon={
                        item.source === "event"
                          ? "calendar-outline"
                          : "receipt-outline"
                      }
                      title={item.title}
                      subtitle={
                        <>
                          {item.source !== "record" && (
                            <Text style={[s.label, { color: ink }]}>{who}</Text>
                          )}
                          <Text style={s.small}>
                            {item.spaceName} · {item.date}
                          </Text>
                          {item.source === "record" && !!item.note && (
                            <Text numberOfLines={1} style={s.small}>
                              {item.note}
                            </Text>
                          )}
                        </>
                      }
                      trailing={
                        <>
                          {item.source === "record" && (
                            <Text style={[s.small, { color: ink }]}>
                              {borrowed ? "You owe" : "Owes you"}
                            </Text>
                          )}
                          <Text
                            style={[
                              s.label,
                              { color: ink, textAlign: "right" },
                            ]}
                          >
                            {money(amount, item.currency)}
                          </Text>
                          <AmountEstimate
                            minor={amount}
                            currency={item.currency}
                            valuation={valuation}
                          />
                        </>
                      }
                      onPress={() =>
                        item.source === "record"
                          ? onRecord(item.id)
                          : onEvent(item.vaultId, item.id)
                      }
                    />
                  </React.Fragment>
                );
              })}
            </View>
          </View>
        );
      })}
      {ready && outstanding.length === 0 && (
        <Text style={s.body}>Nothing outstanding.</Text>
      )}
    </>
  );
}
