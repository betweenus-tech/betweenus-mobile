import { Ionicons } from "@expo/vector-icons";
import { palettes, type ThemeColors } from "../appearance/colors";
import { useAppearance } from "../appearance/AppearanceProvider";
import React, { useEffect, useRef, useState } from "react";
import {
  Modal,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
export function Button({
  title,
  accessibilityLabel,
  onPress,
  secondary = false,
  disabled = false,
}: {
  title: string;
  accessibilityLabel?: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
}) {
  const { c, s } = useUi();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPress={onPress}
      style={[s.button, secondary && s.secondary, disabled && { opacity: 0.5 }]}
    >
      <Text style={[s.buttonText, secondary && { color: c.accent }]}>
        {title}
      </Text>
    </Pressable>
  );
}
type IconName = keyof typeof Ionicons.glyphMap;

export function ContextAction({
  title,
  accessibilityLabel,
  onPress,
  icon,
  disabled = false,
  danger = false,
}: {
  title: string;
  accessibilityLabel?: string;
  onPress: () => void;
  icon?: IconName;
  disabled?: boolean;
  danger?: boolean;
}) {
  const { c, s } = useUi();
  const color = danger ? c.errorText : c.accent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        s.contextAction,
        pressed && { backgroundColor: c.pale },
        disabled && { opacity: 0.5 },
      ]}
    >
      {icon && <Ionicons aria-hidden name={icon} size={18} color={color} />}
      <Text style={[s.label, { color, flexShrink: 1 }]}>{title}</Text>
    </Pressable>
  );
}

export function NavigationRow({
  title,
  subtitle,
  trailing,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  disabled = false,
  icon,
}: {
  title: string;
  subtitle?: React.ReactNode;
  trailing?: React.ReactNode;
  onPress: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  disabled?: boolean;
  icon?: IconName;
}) {
  const { c, s } = useUi();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.navigationRow,
        pressed && { backgroundColor: c.pale },
        disabled && { opacity: 0.5 },
      ]}
    >
      {icon && <Ionicons aria-hidden name={icon} color={c.accent} size={20} />}
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Text numberOfLines={2} style={s.cardTitle}>
          {title}
        </Text>
        {typeof subtitle === "string" ? (
          <Text style={s.small}>{subtitle}</Text>
        ) : (
          subtitle
        )}
      </View>
      {trailing != null && (
        <View style={{ maxWidth: "47%", alignItems: "flex-end" }}>
          {typeof trailing === "string" ? (
            <Text style={[s.label, { textAlign: "right" }]}>{trailing}</Text>
          ) : (
            trailing
          )}
        </View>
      )}
      <Ionicons aria-hidden name="chevron-forward" color={c.muted} size={16} />
    </Pressable>
  );
}

export function Disclosure({
  title,
  summary,
  children,
  defaultExpanded = false,
}: {
  title: string;
  summary?: string;
  children: React.ReactNode;
  defaultExpanded?: boolean;
}) {
  const { c, s } = useUi();
  const [expanded, setExpanded] = useState(defaultExpanded);
  return (
    <View style={s.list}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityHint={summary}
        accessibilityState={{ expanded }}
        onPress={() => setExpanded(!expanded)}
        style={({ pressed }) => [
          s.navigationRow,
          pressed && { backgroundColor: c.pale },
        ]}
      >
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={s.cardTitle}>{title}</Text>
          {summary && <Text style={s.small}>{summary}</Text>}
        </View>
        <Ionicons
          aria-hidden
          name={expanded ? "chevron-up" : "chevron-down"}
          color={c.muted}
          size={16}
        />
      </Pressable>
      {expanded && <View style={s.disclosureBody}>{children}</View>}
    </View>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const { scheme, c, s } = useUi();
  return (
    <View style={{ gap: 8 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.placeholder}
        selectionColor={c.selection}
        keyboardAppearance={scheme}
        {...props}
        style={[
          s.input,
          props.multiline && { minHeight: 108, textAlignVertical: "top" },
          props.style,
        ]}
      />
    </View>
  );
}
export function Choice({
  title,
  active,
  disabled = false,
  onPress,
}: {
  title: string;
  active: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { c, s } = useUi();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active, disabled }}
      aria-pressed={active}
      disabled={disabled}
      onPress={onPress}
      style={[
        s.choice,
        active && s.choiceActive,
        disabled && { opacity: 0.55 },
      ]}
    >
      <Text
        style={{ fontWeight: "600", color: active ? c.onAction : c.accent }}
      >
        {title}
      </Text>
    </Pressable>
  );
}
export function DetailPage({
  title,
  backLabel,
  onBack,
  busy,
  children,
}: {
  title: string;
  backLabel: string;
  onBack: () => void;
  busy: boolean;
  children: React.ReactNode;
}) {
  const { s } = useUi();
  return (
    <View style={{ gap: 18 }}>
      <ContextAction
        title={backLabel}
        icon="chevron-back"
        disabled={busy}
        onPress={onBack}
      />
      <Text accessibilityRole="header" style={s.title}>
        {title}
      </Text>
      {children}
    </View>
  );
}

export function Sheet({
  visible,
  title,
  onClose,
  children,
  footer,
  scrollKey,
  onRequestClose,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  scrollKey?: string | number;
  onRequestClose?: () => void;
}) {
  const { c, s } = useUi();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    if (scrollKey !== undefined)
      scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [scrollKey]);
  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onRequestClose || onClose}
    >
      <SafeAreaProvider>
        <SafeAreaView style={s.safe}>
          <View style={[s.rowBetween, s.sheetHeader]}>
            <Text accessibilityRole="header" style={[s.section, s.sheetTitle]}>
              {title}
            </Text>
            <Pressable
              accessibilityLabel="Close details"
              accessibilityRole="button"
              onPress={onClose}
              style={({ pressed }) => [
                s.sheetClose,
                pressed && { backgroundColor: c.selection },
              ]}
            >
              <Ionicons
                name="close"
                size={24}
                color={c.ink}
                allowFontScaling={false}
              />
            </Pressable>
          </View>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === "ios" ? "padding" : "height"}
          >
            <ScrollView
              ref={scrollRef}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={s.sheet}
            >
              {children}
            </ScrollView>
            {footer && <View style={s.sheetFooter}>{footer}</View>}
          </KeyboardAvoidingView>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}
function createUiStyles(c: ThemeColors) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: c.paper },
    page: {
      width: "100%",
      maxWidth: 760,
      alignSelf: "center",
      padding: 20,
      paddingBottom: 28,
      gap: 18,
    },
    sheetHeader: {
      width: "100%",
      maxWidth: 650,
      alignSelf: "center",
      paddingHorizontal: 24,
      paddingTop: 12,
    },
    sheetTitle: { flex: 1 },
    sheetClose: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: c.selected,
    },
    sheet: {
      width: "100%",
      maxWidth: 650,
      alignSelf: "center",
      padding: 24,
      paddingTop: 12,
      paddingBottom: 60,
      gap: 18,
    },
    sheetFooter: {
      width: "100%",
      maxWidth: 650,
      alignSelf: "center",
      backgroundColor: c.paper,
      borderTopWidth: 1,
      borderTopColor: c.line,
      paddingHorizontal: 24,
      paddingVertical: 10,
      gap: 8,
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      flexWrap: "wrap",
    },
    rowBetween: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      gap: 12,
    },
    brand: {
      fontSize: 24,
      fontWeight: "700",
      letterSpacing: -0.8,
      color: c.ink,
    },
    eyebrow: {
      fontSize: 10,
      fontWeight: "700",
      letterSpacing: 1.6,
      color: c.accent,
    },
    title: {
      fontSize: 29,
      lineHeight: 35,
      fontWeight: "600",
      letterSpacing: -1.3,
      color: c.ink,
    },
    body: { fontSize: 14, lineHeight: 22, color: c.muted },
    small: { fontSize: 12, lineHeight: 18, color: c.muted },
    section: {
      fontSize: 21,
      fontWeight: "600",
      color: c.ink,
      letterSpacing: -0.5,
    },
    label: { fontSize: 13, fontWeight: "600", color: c.ink },
    input: {
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.inputBorder,
      borderRadius: 12,
      padding: 15,
      fontSize: 16,
      color: c.ink,
      minHeight: 52,
    },
    button: {
      backgroundColor: c.action,
      padding: 16,
      borderRadius: 13,
      alignItems: "center",
    },
    buttonText: { color: c.onAction, fontSize: 14, fontWeight: "600" },
    secondary: { backgroundColor: c.pale },
    choice: {
      borderRadius: 20,
      backgroundColor: c.pale,
      paddingVertical: 12,
      paddingHorizontal: 15,
      minHeight: 44,
    },
    choiceActive: { backgroundColor: c.action },
    contextAction: {
      alignSelf: "flex-start",
      minHeight: 48,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: 8,
      paddingVertical: 8,
      borderRadius: 8,
    },
    list: {
      borderWidth: 1,
      borderColor: c.line,
      borderRadius: 13,
      backgroundColor: c.surface,
      overflow: "hidden",
    },
    navigationRow: {
      minHeight: 48,
      flexDirection: "row",
      alignItems: "center",
      columnGap: 10,
      paddingHorizontal: 13,
      paddingVertical: 11,
    },
    disclosureBody: {
      borderTopWidth: 1,
      borderTopColor: c.line,
      padding: 13,
      gap: 9,
    },
    card: {
      padding: 16,
      borderRadius: 18,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.line,
      gap: 9,
    },
    cardTitle: { fontSize: 16, fontWeight: "600", color: c.ink },
    line: { height: 1, backgroundColor: c.line },
    amount: {
      fontSize: 33,
      fontWeight: "600",
      letterSpacing: -0.7,
      color: c.ink,
    },
    error: {
      backgroundColor: c.errorSurface,
      padding: 15,
      borderRadius: 11,
      color: c.errorText,
      lineHeight: 22,
    },
    tag: { fontSize: 10, fontWeight: "700", letterSpacing: 1, color: c.accent },
    empty: { alignItems: "center", padding: 22, gap: 12 },
    link: {
      fontSize: 13,
      fontWeight: "600",
      color: c.accent,
      paddingVertical: 12,
      minHeight: 44,
    },
    history: {
      paddingVertical: 14,
      borderBottomWidth: 1,
      borderBottomColor: c.line,
      gap: 7,
    },
  });
}

export const uiStyles = {
  light: createUiStyles(palettes.light),
  dark: createUiStyles(palettes.dark),
};

export function useUi() {
  const { scheme, colors } = useAppearance();
  return { scheme, c: colors, s: uiStyles[scheme] };
}
