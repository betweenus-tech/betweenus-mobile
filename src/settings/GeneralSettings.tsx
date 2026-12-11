import type { ReactNode } from "react";
import { Text, View } from "react-native";
import AppearanceSettings from "../appearance/AppearanceSettings";
import { useUi } from "../offline/ui";

export default function GeneralSettings({
  storage,
  account,
  children,
}: {
  storage: string;
  account?: string;
  children: ReactNode;
}) {
  const { s } = useUi();
  return (
    <View style={{ gap: 12 }}>
      <Text accessibilityRole="header" style={s.section}>
        General
      </Text>
      <AppearanceSettings />
      <View style={s.card}>
        <Text accessibilityRole="header" style={s.cardTitle}>
          Storage &amp; privacy
        </Text>
        {!!account && <Text style={s.label}>{account}</Text>}
        <Text style={s.small}>{storage}</Text>
      </View>
      {children}
    </View>
  );
}
