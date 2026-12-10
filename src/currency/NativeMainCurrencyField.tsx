import { Picker } from "@react-native-picker/picker";
import { useEffect, useState } from "react";
import { Keyboard, Platform, Text, View } from "react-native";
import { Button, Field, NavigationRow, Sheet, useUi } from "../offline/ui";
import { currencies, currencyName, type Currency } from "./model";

const catalog = currencies.map((currency) => ({
  currency,
  label: `${currency} · ${currencyName(currency)}`,
}));
const items = catalog.map(({ currency, label }) => (
  <Picker.Item key={currency} label={label} value={currency} />
));

function matchingCurrencies(query: string) {
  const search = query.trim().toLowerCase();
  return catalog.filter(({ label }) => label.toLowerCase().includes(search));
}

export default function NativeMainCurrencyField({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: Currency;
  onChange: (currency: Currency) => void;
  disabled: boolean;
}) {
  const { c, s } = useUi();
  const [draft, setDraft] = useState<Currency | null>(null);
  const [query, setQuery] = useState("");
  const matches = matchingCurrencies(query);
  const selected =
    matches.find(({ currency }) => currency === draft) ?? matches[0];
  useEffect(() => {
    if (disabled) setDraft(null);
  }, [disabled]);

  function close() {
    Keyboard.dismiss();
    setDraft(null);
  }

  function select(next: Currency) {
    if (!disabled && next && next !== value) onChange(next);
  }

  if (Platform.OS === "android") {
    return (
      <View style={s.list}>
        <Text style={[s.label, { paddingHorizontal: 12, paddingTop: 10 }]}>
          {label}
        </Text>
        <Picker<Currency>
          mode="dialog"
          prompt={label}
          accessibilityLabel={`${label}, ${value} ${currencyName(value)}`}
          selectedValue={value}
          enabled={!disabled}
          onValueChange={select}
          dropdownIconColor={c.accent}
          style={{ minHeight: 48, color: c.ink, opacity: disabled ? 0.55 : 1 }}
          numberOfLines={2}
        >
          {items}
        </Picker>
      </View>
    );
  }

  return (
    <>
      <View style={s.list}>
        <NavigationRow
          title={label}
          subtitle={`${value} · ${currencyName(value)}`}
          accessibilityLabel={`${label}, ${value} ${currencyName(value)}`}
          disabled={disabled}
          onPress={() => {
            setQuery("");
            setDraft(value);
          }}
        />
      </View>
      <Sheet
        visible={draft !== null && !disabled}
        title={label}
        onClose={close}
        footer={
          <View style={s.row}>
            <Button title="Cancel" secondary onPress={close} />
            <Button
              title="Use currency"
              disabled={!selected || disabled}
              onPress={() => {
                if (!selected) return;
                close();
                select(selected.currency);
              }}
            />
          </View>
        }
      >
        <Field
          label="Search currencies"
          placeholder="Currency name or code"
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          returnKeyType="search"
        />
        {selected ? (
          <Picker<Currency>
            accessibilityLabel="Currency options"
            selectedValue={selected.currency}
            onValueChange={setDraft}
            itemStyle={{ color: c.ink, fontSize: 16 }}
            numberOfLines={2}
            style={{ height: 216 }}
          >
            {query.trim()
              ? matches.map(({ currency, label }) => (
                  <Picker.Item key={currency} label={label} value={currency} />
                ))
              : items}
          </Picker>
        ) : (
          <Text accessibilityRole="status" style={s.body}>
            No currencies match your search.
          </Text>
        )}
      </Sheet>
    </>
  );
}
