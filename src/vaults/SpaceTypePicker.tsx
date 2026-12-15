import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";
import { RowIcon, useUi } from "../offline/ui";

export const eventSpaceTypes = [
  {
    value: "temporary",
    label: "One-time",
    icon: "flag-outline",
    description: "A trip, dinner or other occasion.",
  },
  {
    value: "permanent",
    label: "Recurring",
    icon: "repeat-outline",
    description: "A regular activity, like Friday football.",
  },
] as const;

export const offlineSpaceTypes = [
  {
    value: "debt",
    label: "Debts",
    icon: "wallet-outline",
    description: "Track money you lend or borrow.",
  },
  { ...eventSpaceTypes[1], label: "Recurring Events" },
  {
    ...eventSpaceTypes[0],
    label: "Shared Expenses",
    description: "Track shared costs, who paid, and how to split each bill.",
  },
] as const;
type SpaceKind = (typeof offlineSpaceTypes)[number]["value"];

export default function SpaceTypePicker<K extends SpaceKind>({
  types,
  value,
  onChange,
  disabled,
}: {
  types: readonly {
    value: K;
    label: string;
    icon: React.ComponentProps<typeof RowIcon>["name"];
    description: string;
  }[];
  value: K;
  onChange: (next: K) => void;
  disabled: boolean;
}) {
  const { c, s } = useUi();
  return (
    <View style={{ gap: 8 }}>
      <Text style={s.label}>Space type</Text>
      <View
        style={s.list}
        accessibilityRole="radiogroup"
        accessibilityLabel="Space type"
      >
        {types.map((type, index) => (
          <View key={type.value}>
            {index > 0 && <View style={s.line} />}
            <Pressable
              accessibilityRole="radio"
              aria-checked={value === type.value}
              accessibilityLabel={type.label}
              accessibilityHint={type.description}
              accessibilityState={{ checked: value === type.value, disabled }}
              disabled={disabled}
              onPress={() => onChange(type.value)}
              style={({ pressed }) => [
                s.navigationRow,
                (pressed || value === type.value) && {
                  backgroundColor: c.pale,
                },
                disabled && { opacity: 0.55 },
              ]}
            >
              <RowIcon name={type.icon} />
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={s.cardTitle}>{type.label}</Text>
                <Text style={s.small}>{type.description}</Text>
              </View>
              <Ionicons
                aria-hidden
                name={
                  value === type.value ? "checkmark-circle" : "ellipse-outline"
                }
                color={value === type.value ? c.accent : c.muted}
                size={22}
              />
            </Pressable>
          </View>
        ))}
      </View>
    </View>
  );
}
