import { StyleSheet, Text, View } from "react-native";
import { useUi } from "../offline/ui";

export function WizardProgress({
  steps,
  currentIndex,
  context,
}: {
  steps: readonly string[];
  currentIndex: number;
  context?: string;
}) {
  const { c, s } = useUi();
  const position = currentIndex + 1;
  return (
    <View style={styles.header}>
      {context && <Text style={s.body}>{context}</Text>}
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Progress"
        aria-valuemin={0}
        aria-valuemax={steps.length}
        aria-valuenow={position}
        aria-valuetext={`Step ${position} of ${steps.length}`}
        style={styles.track}
      >
        {steps.map((step, index) => (
          <View
            key={step}
            style={[
              styles.segment,
              { backgroundColor: index <= currentIndex ? c.accent : c.line },
            ]}
          />
        ))}
      </View>
      <Text accessibilityRole="header" style={s.section}>
        {steps[currentIndex]}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: 8 },
  track: { flexDirection: "row", gap: 6 },
  segment: { flex: 1, height: 4, borderRadius: 2 },
});
