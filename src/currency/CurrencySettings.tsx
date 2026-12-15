import { StackPage } from "../navigation/StackPage";
import React, { useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { Keyboard, Pressable, Text, View } from "react-native";
import SettingsCurrencyField, {
  CurrencyList,
  CurrencySheet,
  CurrencyRow,
} from "./SettingsCurrencyField";
import {
  Button,
  ContextAction,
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

function referenceFor(base: Currency, quote: Currency) {
  return suggestions.find(
    ({ quote: hint }) =>
      hint.baseCurrency === base && hint.quoteCurrency === quote,
  );
}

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
  const [editor, setEditor] = useState(false);
  const [picker, setPicker] = useState<
    "Base currency" | "Quote currency" | null
  >(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [oldPair, setOldPair] = useState<string | null>(null);
  const [base, setBase] = useState<Currency>("USD");
  const [quoteCurrency, setQuoteCurrency] = useState<Currency>("AED");
  const [rate, setRate] = useState("");
  const reference = referenceFor(base, quoteCurrency);
  const savedPairs = new Set(
    settings.rates.map((quote) =>
      pairKey(quote.baseCurrency, quote.quoteCurrency),
    ),
  );
  if (editor && oldPair) savedPairs.delete(oldPair);
  function available(from: Currency, to: Currency) {
    return from !== to && !savedPairs.has(pairKey(from, to));
  }
  const baseOptions = currencies.filter((from) =>
    currencies.some((to) => available(from, to)),
  );
  const quoteOptions = currencies.filter((to) => available(base, to));
  function selectQuote(from: Currency, preferred: Currency) {
    if (available(from, preferred)) return preferred;
    return currencies.find((to) => available(from, to));
  }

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
  function edit(saved?: Quote) {
    const initialBase =
      saved?.baseCurrency ??
      (baseOptions.includes("USD") ? "USD" : baseOptions[0]);
    if (!initialBase) return;
    const initialQuote =
      saved?.quoteCurrency ??
      selectQuote(
        initialBase,
        settings.mainCurrency === "USD" ? "AED" : settings.mainCurrency,
      );
    if (!initialQuote) return;
    setError("");
    setOldPair(saved ? pairKey(initialBase, initialQuote) : null);
    setBase(initialBase);
    setQuoteCurrency(initialQuote);
    setRate(
      saved?.rate ?? referenceFor(initialBase, initialQuote)?.quote.rate ?? "",
    );
    setPicker(null);
    setEditor(true);
  }
  function changePair(nextBase: Currency, nextQuote: Currency) {
    setBase(nextBase);
    setQuoteCurrency(nextQuote);
    setRate(referenceFor(nextBase, nextQuote)?.quote.rate ?? "");
    setError("");
  }
  const disabled = working || !!unavailable;
  const saveRate = () => {
    const value = rate.trim();
    const original = settings.rates.find(
      (saved) => oldPair === pairKey(saved.baseCurrency, saved.quoteCurrency),
    );
    const next: Quote =
      original &&
      original.baseCurrency === base &&
      original.quoteCurrency === quoteCurrency &&
      original.rate === value
        ? original
        : reference?.quote.rate === value
          ? reference.quote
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
      () => setEditor(false),
    );
  };
  const rateEditor = (
    <StackPage
      title={oldPair ? "Edit exchange rate" : "Add exchange rate"}
      visible={editor}
      busy={working}
      onBack={() => {
        setEditor(false);
        setError("");
      }}
    >
      {!oldPair && (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <CurrencyRow
            compact
            label="Base currency"
            value={base}
            disabled={disabled}
            onPress={() => {
              Keyboard.dismiss();
              setPicker("Base currency");
            }}
          />
          <CurrencyRow
            compact
            label="Quote currency"
            value={quoteCurrency}
            disabled={disabled}
            onPress={() => {
              Keyboard.dismiss();
              setPicker("Quote currency");
            }}
          />
        </View>
      )}
      <Field
        label={`1 ${base} = how many ${quoteCurrency}?`}
        value={rate}
        onChangeText={setRate}
        keyboardType="decimal-pad"
        editable={!disabled}
      />
      {reference && (
        <Text style={s.small}>
          Suggestion: 1 {base} = {reference.quote.rate} {quoteCurrency}
        </Text>
      )}
      {!!error && (
        <Text style={s.error} accessibilityRole="alert">
          {error}
        </Text>
      )}
      <Button
        title="Save rate"
        disabled={disabled || !available(base, quoteCurrency)}
        onPress={saveRate}
      />
      {oldPair && (
        <Button
          destructive
          title="Delete rate"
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
              () => setEditor(false),
            );
          }}
        />
      )}
      {picker && (
        <CurrencySheet
          visible
          title={picker}
          closeLabel="Close currency list"
          onClose={() => setPicker(null)}
        >
          <CurrencyList
            value={picker === "Base currency" ? base : quoteCurrency}
            options={picker === "Base currency" ? baseOptions : quoteOptions}
            onSelect={(code) => {
              if (picker === "Base currency" && code !== base) {
                const quote = selectQuote(code, quoteCurrency);
                if (quote) changePair(code, quote);
              } else if (
                picker === "Quote currency" &&
                code !== quoteCurrency
              ) {
                changePair(base, code);
              }
              setPicker(null);
            }}
          />
        </CurrencySheet>
      )}
    </StackPage>
  );
  return (
    <View style={{ gap: 12 }}>
      <Text accessibilityRole="header" style={s.section}>
        Money
      </Text>
      {!!unavailable && (
        <>
          <Text style={s.body} accessibilityRole="alert">
            {unavailable}
          </Text>
          {!!onRetry && (
            <ContextAction title="Reload currency settings" onPress={onRetry} />
          )}
        </>
      )}
      <SettingsCurrencyField
        label="Main currency"
        value={settings.mainCurrency}
        onChange={(mainCurrency) => void persist({ ...settings, mainCurrency })}
        disabled={disabled}
      />
      <Text style={s.small}>
        Your saved rates convert balances to your main currency.
      </Text>
      {!!error && !editor && (
        <Text style={s.error} accessibilityRole="alert">
          {error}
        </Text>
      )}
      <Text accessibilityRole="header" style={s.cardTitle}>
        Exchange rates
      </Text>
      {settings.rates.length ? (
        <View style={s.list}>
          {settings.rates.map((quote, index) => {
            const key = pairKey(quote.baseCurrency, quote.quoteCurrency);
            return (
              <React.Fragment key={key}>
                {index > 0 && <View style={s.line} />}
                <NavigationRow
                  icon="swap-horizontal-outline"
                  title={rateLabel(quote)}
                  subtitle={`${quote.source === "manual" ? "Manual" : "Suggestion"} · As of ${quote.asOf.slice(0, 10)}`}
                  accessibilityLabel={`Edit ${quote.baseCurrency}/${quote.quoteCurrency} rate`}
                  disabled={disabled || editor}
                  onPress={() => edit(quote)}
                />
              </React.Fragment>
            );
          })}
        </View>
      ) : (
        <Text style={s.small}>No exchange rates saved.</Text>
      )}
      <ContextAction
        title="Add exchange rate"
        icon="add"
        disabled={disabled || editor || !baseOptions.length}
        onPress={() => edit()}
      />
      {rateEditor}
    </View>
  );
}

function rateLabel(quote: Quote) {
  return `1 ${quote.baseCurrency} = ${quote.rate} ${quote.quoteCurrency}`;
}
