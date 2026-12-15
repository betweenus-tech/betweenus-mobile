import { controlRadius } from "./shape";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import GlassBackdrop from "./GlassBackdrop";
import { useUi } from "../offline/ui";
import { useAppearance } from "./AppearanceProvider";
import { appearancePreferences } from "./preference";

const options = {
  system: { label: "System", icon: "phone-portrait-outline" },
  light: { label: "Light", icon: "sunny-outline" },
  dark: { label: "Dark", icon: "moon-outline" },
} as const;

export default function AppearanceSettings() {
  const { c, s } = useUi();
  const { preference, busy, error, changePreference } = useAppearance();
  return (
    <View style={s.card}>
      <View style={styles.row}>
        <Text style={[s.cardTitle, styles.heading]} accessibilityRole="header">
          Appearance
        </Text>
        <View
          style={styles.options}
          role="group"
          accessibilityLabel="Appearance"
        >
          <GlassBackdrop radius={controlRadius} />
          {appearancePreferences.map((option) => {
            const { label, icon } = options[option];
            const selected = preference === option;
            const color = selected ? c.onAction : c.ink;
            return (
              <Pressable
                key={option}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityHint={
                  option === "system"
                    ? "Follows your device appearance"
                    : undefined
                }
                accessibilityState={{ selected, disabled: busy }}
                aria-pressed={selected}
                disabled={busy}
                onPress={() => void changePreference(option)}
                style={({ pressed }) => [
                  styles.option,
                  {
                    backgroundColor: selected
                      ? c.action
                      : pressed
                        ? c.pale
                        : "transparent",
                  },
                  busy && styles.busy,
                ]}
              >
                <Ionicons
                  name={icon}
                  size={21}
                  color={color}
                  allowFontScaling={false}
                  aria-hidden
                />
              </Pressable>
            );
          })}
        </View>
      </View>
      {!!error && (
        <Text style={s.error} accessibilityRole="alert">
          {error}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  heading: { maxWidth: "100%" },
  options: { flexDirection: "row", padding: 3, borderRadius: controlRadius },
  option: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: controlRadius,
  },
  busy: { opacity: 0.55 },
});
