import { controlRadius } from "../appearance/shape";
import { Ionicons } from "@expo/vector-icons";
import GlassBackdrop from "../appearance/GlassBackdrop";
import { palettes, type ThemeColors } from "../appearance/colors";
import { useAppearance } from "../appearance/AppearanceProvider";
import React, { useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  useWindowDimensions,
  View,
} from "react-native";

export function countLabel(
  count: number,
  singular: string,
  plural = singular + "s",
) {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function Button({
  title,
  accessibilityLabel,
  onPress,
  secondary = false,
  destructive = false,
  large = false,
  disabled = false,
}: {
  title: string;
  accessibilityLabel?: string;
  onPress: () => void;
  secondary?: boolean;
  destructive?: boolean;
  large?: boolean;
  disabled?: boolean;
}) {
  const { c, s } = useUi();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        pressed && s.pressed,
        large && { minHeight: 56, justifyContent: "center" },
        disabled && { opacity: 0.5 },
      ]}
    >
      <GlassBackdrop
        radius={controlRadius}
        disabled={disabled}
        tint={destructive ? c.errorSurface : secondary ? undefined : c.action}
      />
      <Text
        style={[
          s.buttonText,
          large && { fontSize: 18 },
          secondary && { color: c.accent },
          destructive && { color: c.errorText },
        ]}
      >
        {title}
      </Text>
    </Pressable>
  );
}
type IconName = keyof typeof Ionicons.glyphMap;

export function PageButton({
  label,
  close = false,
  disabled = false,
  onPress,
}: {
  label: string;
  close?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { c, s } = useUi();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.backButton,
        pressed && s.pressed,
        disabled && { opacity: 0.5 },
      ]}
    >
      <GlassBackdrop radius={22} disabled={disabled} />
      <Ionicons
        aria-hidden
        name={close ? "close" : "chevron-back"}
        size={24}
        color={c.ink}
        allowFontScaling={false}
      />
    </Pressable>
  );
}

export function RowIcon({ name }: { name: IconName }) {
  const { c } = useUi();
  return (
    <View
      aria-hidden
      style={{
        width: 34,
        height: 34,
        borderRadius: 11,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: c.selected,
      }}
    >
      <Ionicons aria-hidden name={name} size={20} color={c.accent} />
    </View>
  );
}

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
        pressed && s.pressed,
        disabled && { opacity: 0.5 },
      ]}
    >
      <GlassBackdrop
        radius={controlRadius}
        disabled={disabled}
        tint={danger ? c.errorSurface : undefined}
      />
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
  const { width, fontScale } = useWindowDimensions();
  const compact = width / fontScale < 360;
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
      {icon && !compact && <RowIcon name={icon} />}
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          {icon && compact && (
            <Ionicons aria-hidden name={icon} size={16} color={c.accent} />
          )}
          <Text numberOfLines={2} style={[s.cardTitle, { flexShrink: 1 }]}>
            {title}
          </Text>
        </View>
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
  icon,
  title,
  summary,
  children,
  defaultExpanded = false,
}: {
  title: string;
  icon?: IconName;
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
        {icon && <RowIcon name={icon} />}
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
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.placeholder}
        selectionColor={c.selection}
        keyboardAppearance={scheme}
        {...props}
        onFocus={(event) => {
          setFocused(true);
          props.onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          props.onBlur?.(event);
        }}
        style={[
          s.input,
          props.multiline && { minHeight: 108, textAlignVertical: "top" },
          props.style,
          focused && { borderColor: c.accent },
          props.editable === false && { opacity: 0.55 },
        ]}
      />
    </View>
  );
}
export function Choice({
  icon,
  title,
  active,
  disabled = false,
  onPress,
}: {
  title: string;
  active: boolean;
  icon?: IconName;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { c, s } = useUi();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active, disabled }}
      aria-pressed={active}
      accessibilityLabel={title}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.choice,
        pressed && s.pressed,
        disabled && { opacity: 0.55 },
      ]}
    >
      <GlassBackdrop
        radius={controlRadius}
        disabled={disabled}
        tint={active ? c.action : undefined}
      />
      <Ionicons
        aria-hidden
        name={icon ?? (active ? "checkmark-circle" : "ellipse-outline")}
        size={18}
        color={active ? c.onAction : c.accent}
      />
      <Text
        style={[
          s.buttonText,
          { flexShrink: 1, color: active ? c.onAction : c.accent },
        ]}
      >
        {title}
      </Text>
    </Pressable>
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
    formHeader: {
      width: "100%",
      maxWidth: 650,
      alignSelf: "center",
      paddingHorizontal: 24,
      paddingTop: 12,
    },
    formTitle: { flex: 1 },
    backButton: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: "center",
      justifyContent: "center",
    },
    listPageBody: {
      flex: 1,
      width: "100%",
      maxWidth: 650,
      alignSelf: "center",
      paddingTop: 12,
    },
    formBody: {
      width: "100%",
      maxWidth: 650,
      alignSelf: "center",
      padding: 24,
      paddingTop: 12,
      paddingBottom: 60,
      gap: 18,
    },
    formFooter: {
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
    body: { fontSize: 15, lineHeight: 22, color: c.muted },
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
      borderRadius: controlRadius,
      padding: 15,
      fontSize: 16,
      color: c.ink,
      minHeight: 52,
    },
    button: {
      maxWidth: "100%",
      minHeight: 48,
      justifyContent: "center",
      padding: 16,
      borderRadius: controlRadius,
      alignItems: "center",
    },
    buttonText: {
      textAlign: "center",
      color: c.onAction,
      fontSize: 14,
      fontWeight: "600",
    },
    pressed: { transform: [{ scale: 0.98 }] },
    choice: {
      maxWidth: "100%",
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      borderRadius: controlRadius,
      justifyContent: "center",
      paddingVertical: 12,
      paddingHorizontal: 15,
      minHeight: 44,
    },
    contextAction: {
      maxWidth: "100%",
      alignSelf: "flex-start",
      minHeight: 48,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: controlRadius,
    },
    list: {
      borderWidth: 1,
      borderColor: c.line,
      borderRadius: controlRadius,
      backgroundColor: c.surface,
      overflow: "hidden",
    },
    navigationRow: {
      minHeight: 48,
      flexDirection: "row",
      alignItems: "center",
      columnGap: 10,
      paddingHorizontal: 16,
      paddingVertical: 13,
    },
    disclosureBody: {
      borderTopWidth: 1,
      borderTopColor: c.line,
      padding: 13,
      gap: 9,
    },
    card: {
      padding: 16,
      borderRadius: 24,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.line,
      gap: 9,
    },
    balanceCard: {
      backgroundColor: c.balance,
      padding: 16,
      borderRadius: 24,
      gap: 10,
    },
    balanceValue: { fontSize: 24, fontWeight: "600", color: c.onBalance },
    balanceSmall: { fontSize: 12, lineHeight: 18, color: c.onBalanceMuted },
    cardTitle: { fontSize: 17, fontWeight: "600", color: c.ink },
    line: {
      height: StyleSheet.hairlineWidth,
      marginHorizontal: 16,
      backgroundColor: c.line,
    },
    amount: {
      fontSize: 33,
      fontWeight: "600",
      letterSpacing: -0.7,
      color: c.ink,
    },
    error: {
      backgroundColor: c.errorSurface,
      padding: 15,
      borderRadius: controlRadius,
      fontSize: 15,
      color: c.errorText,
      lineHeight: 22,
    },
    tag: { fontSize: 10, fontWeight: "700", letterSpacing: 1, color: c.accent },
    empty: { alignItems: "center", padding: 22, gap: 12 },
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
