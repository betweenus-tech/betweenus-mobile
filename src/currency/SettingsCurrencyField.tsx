import { StackPage } from "../navigation/StackPage";
import { usePageAppeared } from "../navigation/PageStack";
import GlassBackdrop from "../appearance/GlassBackdrop";
import { Ionicons } from "@expo/vector-icons";
import { type ReactNode, useMemo, useState } from "react";
import {
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { NavigationRow, useUi } from "../offline/ui";
import { currencies, currencyName, type Currency } from "./model";

export function CurrencySheet({
  title,
  closeLabel,
  visible,
  onClose,
  children,
}: {
  title: string;
  closeLabel: string;
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const { c, s } = useUi();
  const { height } = useWindowDimensions();
  function close() {
    Keyboard.dismiss();
    onClose();
  }
  return (
    <Modal
      transparent
      animationType="slide"
      visible={visible}
      onRequestClose={close}
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Pressable
          accessible={false}
          style={StyleSheet.absoluteFill}
          onPress={close}
        />
        <SafeAreaView
          edges={["bottom", "left", "right"]}
          accessibilityViewIsModal
          style={[
            styles.panel,
            { height: Math.max(224, height / 3), backgroundColor: c.surface },
          ]}
        >
          <View style={[s.rowBetween, { paddingHorizontal: 16 }]}>
            <Text accessibilityRole="header" style={[s.cardTitle, { flex: 1 }]}>
              {title}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={closeLabel}
              onPress={close}
              style={styles.close}
            >
              <GlassBackdrop radius={22} />
              <Ionicons name="close" color={c.ink} size={22} />
            </Pressable>
          </View>
          {children}
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function CurrencyList({
  value,
  options,
  onSelect,
}: {
  value: Currency;
  options: readonly Currency[];
  onSelect: (code: Currency) => void;
}) {
  const { c, s, scheme } = useUi();
  const { height } = useWindowDimensions();
  const [query, setQuery] = useState("");
  const search = query.trim().toLowerCase();
  const matches = useMemo(
    () =>
      search
        ? options.filter((code) =>
            `${code} ${currencyName(code)}`.toLowerCase().includes(search),
          )
        : options,
    [options, search],
  );
  const appeared = usePageAppeared();
  const visibleRows = Math.ceil(height / 48);
  return (
    <>
      <View style={[styles.header, { borderBottomColor: c.line }]}>
        <TextInput
          accessibilityLabel="Search currencies"
          placeholder="Search by name or code"
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          placeholderTextColor={c.placeholder}
          keyboardAppearance={scheme}
          style={[s.input, styles.search]}
        />
      </View>
      <FlatList
        data={appeared ? matches : matches.slice(0, visibleRows)}
        initialNumToRender={visibleRows}
        windowSize={3}
        maxToRenderPerBatch={4}
        keyExtractor={(code) => code}
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1 }}
        ListEmptyComponent={
          <Text accessibilityRole="status" style={[s.small, styles.option]}>
            No currencies match your search.
          </Text>
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ checked: item === value }}
            accessibilityLabel={`${item} · ${currencyName(item)}`}
            onPress={() => {
              Keyboard.dismiss();
              onSelect(item);
            }}
            style={({ pressed }) => [
              styles.option,
              s.rowBetween,
              (pressed || item === value) && {
                backgroundColor: c.pale,
              },
            ]}
          >
            <Text style={[s.label, { flex: 1 }]}>
              {item} · {currencyName(item)}
            </Text>
            {item === value && (
              <Ionicons
                name="checkmark"
                size={19}
                color={c.accent}
                aria-hidden
              />
            )}
          </Pressable>
        )}
      />
    </>
  );
}

export function CurrencyRow({
  label,
  value,
  onPress,
  disabled,
  compact = false,
}: {
  label: string;
  value: Currency;
  onPress: () => void;
  disabled: boolean;
  compact?: boolean;
}) {
  const { s } = useUi();
  return (
    <View style={[s.list, compact && { flex: 1 }]}>
      <NavigationRow
        icon={compact ? undefined : "cash-outline"}
        title={label}
        subtitle={compact ? value : `${value} · ${currencyName(value)}`}
        accessibilityLabel={`${label}, ${value} ${currencyName(value)}`}
        onPress={onPress}
        disabled={disabled}
      />
    </View>
  );
}

export default function SettingsCurrencyField({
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
  const [open, setOpen] = useState(false);
  return (
    <>
      <CurrencyRow
        label={label}
        value={value}
        disabled={disabled}
        onPress={() => setOpen(true)}
      />
      <StackPage
        title={label}
        visible={open}
        onBack={() => setOpen(false)}
        scrollable={false}
      >
        <CurrencyList
          value={value}
          options={currencies}
          onSelect={(code) => {
            setOpen(false);
            if (!disabled && code !== value) onChange(code);
          }}
        />
      </StackPage>
    </>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.4)",
  },
  panel: {
    width: "100%",
    maxWidth: 600,
    maxHeight: "100%",
    flexShrink: 1,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    overflow: "hidden",
  },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  close: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  search: { minHeight: 44, paddingVertical: 8 },
  option: { minHeight: 48, paddingVertical: 12, paddingHorizontal: 18 },
});
