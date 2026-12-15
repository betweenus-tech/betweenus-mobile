import React from "react";
import { Text, View } from "react-native";
import { validDate } from "./model";
import type { EventDateFieldProps } from "./eventDate";
import { useUi } from "./ui";
/** Browser date input is separate so native bundles never import DOM controls. */
export default function EventDateField({
  label = "Event date",
  value,
  onChange,
  disabled = false,
}: EventDateFieldProps) {
  const { scheme, c, s } = useUi();
  return (
    <View style={{ gap: 8 }}>
      <Text style={s.label}>{label}</Text>
      <input
        type="date"
        aria-label={label}
        value={value}
        disabled={disabled}
        onKeyUp={(event) => {
          if (event.key === "Escape") event.stopPropagation();
        }}
        onChange={(event) => {
          const next = event.target.value;
          if (next) {
            try {
              onChange(validDate(next));
            } catch {
              /* Keep the committed value until a complete valid date is chosen. */
            }
          }
        }}
        style={{
          boxSizing: "border-box",
          minWidth: 0,
          width: "100%",
          minHeight: s.input.minHeight,
          padding: s.input.padding,
          border: `1px solid ${c.inputBorder}`,
          borderRadius: s.input.borderRadius,
          background: c.surface,
          outlineColor: c.accent,
          opacity: disabled ? 0.55 : 1,
          colorScheme: scheme,
          color: c.ink,
          font: "inherit",
          fontSize: s.input.fontSize,
        }}
      />
    </View>
  );
}
