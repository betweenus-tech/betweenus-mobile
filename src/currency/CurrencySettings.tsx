import React, { useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { Platform, Pressable, Text, View } from "react-native";
import NativeMainCurrencyField from "./NativeMainCurrencyField";
import {
  Button,
  ContextAction,
  Disclosure,
  Field,
  NavigationRow,
  useUi,
} from "../offline/ui";
import {
  currencies,
  currencyName,
  pairKey,
  suggestions,
  validateSettings,
  type Currency,
  type CurrencySettings as Settings,
  type Quote,
} from "./model";

export function CurrencyField({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: Currency;
  onChange: (currency: Currency) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(12);
  const { c, s } = useUi();
  const search = query.trim().toLowerCase();
  const matches = currencies.filter((currency) =>
    `${currency} ${currencyName(currency)}`.toLowerCase().includes(search),
  );
  return (
    <View style={s.list}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${value} ${currencyName(value)}`}
        accessibilityState={{ expanded: open, disabled }}
        disabled={disabled}
        onPress={() => {
          setQuery("");
          setLimit(12);
          setOpen(!open);
        }}
        style={({ pressed }) => [
          s.rowBetween,
          { padding: 12, minHeight: 48 },
          pressed && { backgroundColor: c.pale },
          disabled && { opacity: 0.55 },
        ]}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.label}>{label}</Text>
          <Text style={s.small}>
            {value} · {currencyName(value)}
          </Text>
        </View>
        <Ionicons
          name={open ? "chevron-up" : "chevron-down"}
          size={18}
          color={c.accent}
          accessible={false}
        />
      </Pressable>
      {open && !disabled && (
        <View
          style={{
            gap: 8,
            padding: 12,
            borderTopWidth: 1,
            borderColor: c.line,
          }}
        >
          <Field
            label="Search currencies"
            placeholder="Currency name or code"
            value={query}
            onChangeText={(text) => {
              setQuery(text);
              setLimit(12);
            }}
            autoCorrect={false}
          />
          {!matches.length && (
            <Text accessibilityRole="status" style={s.body}>
              No currencies match your search.
            </Text>
          )}
          <View style={s.list}>
            {matches.slice(0, limit).map((currency) => (
              <Pressable
                key={currency}
                accessibilityRole="radio"
                accessibilityState={{ checked: currency === value }}
                onPress={() => {
                  setOpen(false);
                  if (currency !== value) onChange(currency);
                }}
                style={({ pressed }) => [
                  s.rowBetween,
                  { minHeight: 48, padding: 10 },
                  (pressed || currency === value) && {
                    backgroundColor: c.pale,
                  },
                ]}
              >
                <Text style={[s.label, { flex: 1 }]}>
                  {currency} · {currencyName(currency)}
                </Text>
                {currency === value && (
                  <Ionicons
                    name="checkmark"
                    size={18}
                    color={c.accent}
                    accessible={false}
                  />
                )}
              </Pressable>
            ))}
          </View>
          {matches.length > limit && (
            <ContextAction
              title="Show more currencies"
              onPress={() => setLimit(limit + 12)}
            />
          )}
        </View>
      )}
    </View>
  );
}

const MainCurrencyField =
  Platform.OS === "ios" || Platform.OS === "android"
    ? NativeMainCurrencyField
    : CurrencyField;

export default function CurrencySettings({
  settings,
  save,
  unavailable,
  onRetry,
}: {
  settings: Settings;
  save: (settings: Settings) => Promise<void>;
  unavailable?: string;
  onRetry?: () => void;
}) {
  const { s } = useUi();
  const [editor, setEditor] = useState<"saved" | "suggestions" | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [oldPair, setOldPair] = useState<string | null>(null);
  const [base, setBase] = useState<Currency>("USD");
  const [quoteCurrency, setQuoteCurrency] = useState<Currency>("AED");
  const [rate, setRate] = useState("");
  const [suggestion, setSuggestion] = useState<Quote | null>(null);

  async function persist(next: Settings, onSaved?: () => void) {
    setError("");
    setWorking(true);
    try {
      await save(validateSettings(next));
      onSaved?.();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setWorking(false);
    }
  }
  function edit(quote?: Quote, suggested = false) {
    setError("");
    setOldPair(
      quote && !suggested
        ? pairKey(quote.baseCurrency, quote.quoteCurrency)
        : null,
    );
    setBase(quote?.baseCurrency ?? "USD");
    setQuoteCurrency(
      quote?.quoteCurrency ??
        (settings.mainCurrency === "USD" ? "AED" : settings.mainCurrency),
    );
    setRate(quote?.rate ?? "");
    setSuggestion(suggested && quote ? quote : null);
    setEditor(suggested ? "suggestions" : "saved");
  }
  const disabled = working || !!unavailable;
  const replacedPair = pairKey(base, quoteCurrency);
  const duplicate = settings.rates.some((saved) => {
    const key = pairKey(saved.baseCurrency, saved.quoteCurrency);
    return key !== oldPair && key === replacedPair;
  });
  const saveRate = () => {
    const value = rate.trim();
    const exactSuggestion =
      suggestion?.baseCurrency === base &&
      suggestion.quoteCurrency === quoteCurrency &&
      suggestion.rate === value;
    const next: Quote = exactSuggestion
      ? suggestion
      : {
          baseCurrency: base,
          quoteCurrency,
          rate: value,
          source: "manual",
          asOf: new Date().toISOString(),
        };
    void persist(
      {
        ...settings,
        rates: [
          ...settings.rates.filter(
            (saved) =>
              pairKey(saved.baseCurrency, saved.quoteCurrency) !== oldPair,
          ),
          next,
        ],
      },
      () => setEditor(null),
    );
  };
  const rateEditor = editor && (
    <View style={s.card}>
      <Text accessibilityRole="header" style={s.cardTitle}>
        {oldPair ? "Edit exchange rate" : "Add exchange rate"}
      </Text>
      <CurrencyField
        label="Base currency"
        value={base}
        onChange={setBase}
        disabled={working}
      />
      <CurrencyField
        label="Quote currency"
        value={quoteCurrency}
        onChange={setQuoteCurrency}
        disabled={working}
      />
      <Field
        label={`1 ${base} = how many ${quoteCurrency}?`}
        value={rate}
        onChangeText={setRate}
        keyboardType="decimal-pad"
        editable={!working}
      />
      <Text style={s.body}>
        {base === "USD" || quoteCurrency === "USD"
          ? "USD reference rate"
          : "Custom pair"}{" "}
        · {base} to {quoteCurrency}
      </Text>
      {!!error && (
        <Text style={s.error} accessibilityRole="alert">
          {error}
        </Text>
      )}
      {duplicate && (
        <Text style={s.error} accessibilityRole="alert">
          This pair already has a saved rate. Edit it to replace the quote.
        </Text>
      )}
      <View style={s.row}>
        <Button
          title="Save rate"
          disabled={disabled || duplicate}
          onPress={saveRate}
        />
        <ContextAction
          title="Cancel rate edit"
          disabled={working}
          onPress={() => {
            setEditor(null);
            setError("");
          }}
        />
      </View>
      {oldPair && (
        <ContextAction
          danger
          title="Remove rate"
          disabled={disabled}
          onPress={() => {
            void persist(
              {
                ...settings,
                rates: settings.rates.filter(
                  (saved) =>
                    pairKey(saved.baseCurrency, saved.quoteCurrency) !==
                    oldPair,
                ),
              },
              () => setEditor(null),
            );
          }}
        />
      )}
    </View>
  );
  return (
    <>
      <View style={{ gap: 8 }}>
        <Text accessibilityRole="header" style={s.section}>
          Currency
        </Text>
        {!!unavailable && (
          <>
            <Text style={s.body} accessibilityRole="alert">
              {unavailable}
            </Text>
            {!!onRetry && (
              <ContextAction
                title="Reload currency settings"
                onPress={onRetry}
              />
            )}
          </>
        )}
        <MainCurrencyField
          label="Main currency"
          value={settings.mainCurrency}
          onChange={(mainCurrency) =>
            void persist({ ...settings, mainCurrency })
          }
          disabled={disabled}
        />
        <Text style={s.small}>
          Totals estimate outstanding balances using your saved rates.
        </Text>
        {!!error && (
          <Text
            style={s.error}
            accessibilityRole={editor ? undefined : "alert"}
          >
            {error}
          </Text>
        )}
        <Disclosure
          title="Exchange rates"
          summary={`${settings.rates.length} saved`}
        >
          {settings.rates.length ? (
            <View style={s.list}>
              {settings.rates.map((quote, index) => {
                const key = pairKey(quote.baseCurrency, quote.quoteCurrency);
                const sourceName =
                  quote.source === "suggested"
                    ? suggestions.find(
                        ({ quote: hint }) =>
                          hint.baseCurrency === quote.baseCurrency &&
                          hint.quoteCurrency === quote.quoteCurrency,
                      )?.sourceName
                    : undefined;
                return (
                  <React.Fragment key={key}>
                    {index > 0 && <View style={s.line} />}
                    <NavigationRow
                      title={rateLabel(quote)}
                      subtitle={`${sourceName ?? (quote.source === "manual" ? "Manual" : "Suggested")} · As of ${quote.asOf.slice(0, 10)}`}
                      accessibilityLabel={`Edit ${quote.baseCurrency}/${quote.quoteCurrency} rate`}
                      disabled={disabled || !!editor}
                      onPress={() => edit(quote)}
                    />
                    {editor === "saved" && oldPair === key && rateEditor}
                  </React.Fragment>
                );
              })}
            </View>
          ) : (
            <Text style={s.small}>No exchange rates saved.</Text>
          )}
          {editor === "saved" && !oldPair ? (
            rateEditor
          ) : (
            <ContextAction
              title="Add exchange rate"
              icon="add"
              disabled={disabled || !!editor}
              onPress={() => edit()}
            />
          )}
        </Disclosure>
        <Disclosure title="Reference rate suggestions" summary="Currency pegs">
          <Text style={s.small}>
            Peg reference rates. Your bank’s rate may differ.
          </Text>
          <View style={s.list}>
            {suggestions.map(({ quote, sourceName }, index) => {
              const key = pairKey(quote.baseCurrency, quote.quoteCurrency);
              const exists = settings.rates.some(
                (saved) =>
                  pairKey(saved.baseCurrency, saved.quoteCurrency) ===
                  pairKey(quote.baseCurrency, quote.quoteCurrency),
              );
              return (
                <React.Fragment key={key}>
                  {index > 0 && <View style={s.line} />}
                  <NavigationRow
                    title={rateLabel(quote)}
                    subtitle={`${sourceName} · Verified ${quote.asOf.slice(0, 10)}${exists ? " · Saved" : ""}`}
                    accessibilityLabel={`${exists ? "Saved" : "Use"} ${quote.baseCurrency}/${quote.quoteCurrency} reference rate`}
                    disabled={disabled || exists || !!editor}
                    onPress={() => edit(quote, true)}
                  />
                  {editor === "suggestions" &&
                    suggestion &&
                    pairKey(
                      suggestion.baseCurrency,
                      suggestion.quoteCurrency,
                    ) === key &&
                    rateEditor}
                </React.Fragment>
              );
            })}
          </View>
        </Disclosure>
      </View>
    </>
  );
}

function rateLabel(quote: Quote) {
  return `1 ${quote.baseCurrency} = ${quote.rate} ${quote.quoteCurrency}`;
}
