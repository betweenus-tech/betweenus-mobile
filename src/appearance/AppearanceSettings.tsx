import { Text, View } from "react-native";
import { Choice, Disclosure, useUi } from "../offline/ui";
import { useAppearance } from "./AppearanceProvider";
import { appearancePreferences } from "./preference";

const labels = { system: "System", light: "Light", dark: "Dark" };

export default function AppearanceSettings() {
  const { s } = useUi();
  const { scheme, preference, busy, error, changePreference } = useAppearance();
  return (
    <View style={{ gap: 6 }}>
      <Disclosure
        title="Appearance"
        summary={
          preference === "system"
            ? `System · ${labels[scheme]}`
            : labels[preference]
        }
      >
        <View style={s.row} role="group" accessibilityLabel="Appearance">
          {appearancePreferences.map((option) => (
            <Choice
              key={option}
              title={labels[option]}
              active={preference === option}
              disabled={busy}
              onPress={() => void changePreference(option)}
            />
          ))}
        </View>
        <Text style={s.small}>System follows your device appearance.</Text>
      </Disclosure>
      {!!error && (
        <Text style={s.error} accessibilityRole="alert">
          {error}
        </Text>
      )}
    </View>
  );
}
