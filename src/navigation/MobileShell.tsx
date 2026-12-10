import { palettes, type ThemeColors } from "../appearance/colors";
import { useAppearance } from "../appearance/AppearanceProvider";
import React from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import BrandMark from "../BrandMark";
export type Tab = "home" | "people" | "vaults" | "settings";
const tabs: Array<{
  key: Tab;
  label: string;
  icon: React.ComponentProps<typeof Ionicons>["name"];
  selected: React.ComponentProps<typeof Ionicons>["name"];
}> = [
  { key: "home", label: "Home", icon: "home-outline", selected: "home" },
  {
    key: "people",
    label: "People",
    icon: "people-outline",
    selected: "people",
  },
  {
    key: "vaults",
    label: "Vaults",
    icon: "albums-outline",
    selected: "albums",
  },
  {
    key: "settings",
    label: "Settings",
    icon: "settings-outline",
    selected: "settings",
  },
];
export default function MobileShell({
  tab,
  onTabChange,
  mode,
  tabsDisabled = false,
  children,
}: {
  tab: Tab;
  onTabChange: (tab: Tab) => void;
  mode: string;
  tabsDisabled?: boolean;
  children: React.ReactNode;
}) {
  const { scheme, colors } = useAppearance();
  const styles = stylesByScheme[scheme];
  return (
    <SafeAreaView edges={["top", "left", "right"]} style={styles.safe}>
      <View style={styles.header}>
        <View style={styles.brand}>
          <BrandMark size={27} />
          <Text style={styles.brandText}>BetweenUs</Text>
        </View>
        <Text style={styles.mode}>{mode}</Text>
      </View>
      <View style={styles.content}>{children}</View>
      <SafeAreaView
        edges={{ bottom: Platform.OS === "ios" ? "maximum" : "additive" }}
        style={styles.nav}
        accessibilityRole="tablist"
      >
        {tabs.map((item) => (
          <Pressable
            key={item.key}
            accessibilityRole="tab"
            accessibilityLabel={item.label}
            accessibilityState={{
              selected: tab === item.key,
              disabled: tabsDisabled,
            }}
            disabled={tabsDisabled}
            aria-selected={tab === item.key}
            onPress={() => onTabChange(item.key)}
            style={[styles.tab, tabsDisabled && { opacity: 0.5 }]}
          >
            <View style={[styles.icon, tab === item.key && styles.selected]}>
              <Ionicons
                name={tab === item.key ? item.selected : item.icon}
                size={21}
                color={tab === item.key ? colors.accent : colors.muted}
              />
            </View>
            <Text
              style={[
                styles.label,
                tab === item.key && { color: colors.accent, fontWeight: "700" },
              ]}
            >
              {item.label}
            </Text>
          </Pressable>
        ))}
      </SafeAreaView>
    </SafeAreaView>
  );
}
function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.paper },
    header: {
      width: "100%",
      maxWidth: 760,
      alignSelf: "center",
      paddingHorizontal: 20,
      paddingVertical: 8,
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      gap: 10,
    },
    brand: { flexDirection: "row", alignItems: "center", gap: 9 },
    brandText: {
      fontSize: 19,
      fontWeight: "700",
      letterSpacing: -0.8,
      color: colors.ink,
    },
    mode: {
      fontSize: 10,
      fontWeight: "700",
      letterSpacing: 0.6,
      color: colors.muted,
      flexShrink: 1,
      textAlign: "right",
    },
    content: { flex: 1 },
    nav: {
      width: "100%",
      maxWidth: 760,
      alignSelf: "center",
      flexDirection: "row",
      backgroundColor: colors.nav,
      borderTopColor: colors.line,
      borderTopWidth: 1,
      paddingTop: 6,
      paddingBottom: 4,
    },
    tab: {
      flex: 1,
      minHeight: Platform.OS === "ios" ? 48 : 58,
      alignItems: "center",
      justifyContent: "center",
      gap: 3,
    },
    icon: {
      width: 48,
      height: 28,
      borderRadius: 15,
      alignItems: "center",
      justifyContent: "center",
    },
    selected: { backgroundColor: colors.selected },
    label: { fontSize: 11, color: colors.muted },
  });
}

const stylesByScheme = {
  light: createStyles(palettes.light),
  dark: createStyles(palettes.dark),
};
