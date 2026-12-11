import { palettes, type ThemeColors } from "../appearance/colors";
import { useAppearance } from "../appearance/AppearanceProvider";
import React from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { PageViewport } from "./PageStack";
import GlassBackdrop from "../appearance/GlassBackdrop";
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
  tabsDisabled = false,
  onAddDebt,
  addDebtDisabled = false,
  children,
}: {
  tab: Tab;
  onTabChange: (tab: Tab) => void;
  tabsDisabled?: boolean;
  onAddDebt?: () => void;
  addDebtDisabled?: boolean;
  children: React.ReactNode;
}) {
  const { scheme, colors } = useAppearance();
  const styles = stylesByScheme[scheme];

  return (
    <PageViewport
      tabs={
        <SafeAreaView
          edges={{ bottom: Platform.OS === "ios" ? "maximum" : "additive" }}
          style={styles.nav}
          accessibilityRole="tablist"
        >
          <View style={styles.dock}>
            <GlassBackdrop radius={32} />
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
                style={[
                  styles.tab,
                  tab === item.key && styles.selected,
                  tabsDisabled && { opacity: 0.5 },
                ]}
              >
                <View style={styles.icon}>
                  <Ionicons
                    name={tab === item.key ? item.selected : item.icon}
                    size={21}
                    color={tab === item.key ? colors.accent : colors.muted}
                  />
                </View>
                <Text
                  style={[
                    styles.label,
                    tab === item.key && {
                      color: colors.accent,
                      fontWeight: "700",
                    },
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </SafeAreaView>
      }
    >
      <SafeAreaView edges={["top", "left", "right"]} style={styles.safe}>
        <View style={styles.content}>
          {children}
          {onAddDebt && (
            <View pointerEvents="box-none" style={styles.actionRow}>
              <Pressable
                accessibilityLabel="Add debt"
                accessibilityRole="button"
                disabled={addDebtDisabled}
                accessibilityState={{ disabled: addDebtDisabled }}
                onPress={onAddDebt}
                style={({ pressed }) => [
                  styles.addDebt,
                  { opacity: addDebtDisabled ? 0.5 : pressed ? 0.8 : 1 },
                ]}
              >
                <Ionicons
                  name="add"
                  size={34}
                  color="#082a20"
                  allowFontScaling={false}
                />
              </Pressable>
            </View>
          )}
        </View>
      </SafeAreaView>
    </PageViewport>
  );
}
function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.paper },
    content: { flex: 1 },
    actionRow: {
      position: "absolute",
      alignSelf: "center",
      width: "100%",
      maxWidth: 540,
      bottom: 12,
      paddingHorizontal: 16,
      alignItems: "flex-end",
    },
    addDebt: {
      width: 60,
      height: 60,
      borderRadius: 30,
      backgroundColor: "#91dfbf",
      justifyContent: "center",
      alignItems: "center",
      boxShadow: "0 3px 10px rgba(0,0,0,0.20)",
    },
    nav: {
      width: "100%",
      maxWidth: 760,
      alignSelf: "center",
      backgroundColor: colors.paper,
      paddingHorizontal: 12,
      paddingTop: 3,
      paddingBottom: 4,
    },
    dock: {
      flexDirection: "row",
      paddingHorizontal: 4,
      paddingVertical: 4,
      width: "100%",
      maxWidth: 540,
      alignSelf: "center",
    },
    tab: {
      flex: 1,
      minHeight: 48,
      borderRadius: 28,
      alignItems: "center",
      justifyContent: "center",
      gap: 1,
    },
    icon: {
      width: 44,
      height: 24,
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
