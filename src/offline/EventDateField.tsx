import React, { useEffect, useRef } from "react";
import {
  Keyboard,
  Platform,
  Pressable,
  Text,
  View,
  type ViewProps,
} from "react-native";
import { requireNativeView, requireOptionalNativeModule } from "expo";
import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { Ionicons } from "@expo/vector-icons";
import {
  EventDateFieldProps,
  pickerDate,
  selectedCalendarDate,
} from "./eventDate";
import { ExpoGoCalendar } from "./ExpoGoCalendar";
import { useUi } from "./ui";

type CalendarFieldProps = ViewProps & {
  day: string;
  fieldLabel: string;
  accent: string;
  dark: boolean;
  disabled: boolean;
  onDaySelected: (event: { nativeEvent: { day: string } }) => void;
};

const NativeCalendarField =
  Platform.OS === "ios" && requireOptionalNativeModule("BetweenUsCalendar")
    ? requireNativeView<CalendarFieldProps>("BetweenUsCalendar")
    : null;

export default function EventDateField({
  label = "Event date",
  value,
  onChange,
  onEditingChange,
  disabled = false,
}: EventDateFieldProps) {
  const { scheme, c, s } = useUi();
  const androidOpen = useRef(false);
  useEffect(
    () => () => {
      if (androidOpen.current) {
        DateTimePickerAndroid.dismiss("date");
        onEditingChange?.(false);
      }
    },
    [onEditingChange],
  );

  function select(date: Date) {
    const selected = selectedCalendarDate(date);
    if (selected) onChange(selected);
  }

  if (Platform.OS === "ios") {
    return (
      <View style={[s.rowBetween, { flexWrap: "wrap", gap: 8 }]}>
        <Text style={s.label}>{label}</Text>
        {NativeCalendarField ? (
          <NativeCalendarField
            day={value}
            fieldLabel={label}
            accent={c.accent}
            dark={scheme === "dark"}
            disabled={disabled}
            onDaySelected={(event) => onChange(event.nativeEvent.day)}
            style={{ flexGrow: 1, minWidth: 120, minHeight: 48 }}
          />
        ) : (
          <ExpoGoCalendar
            label={label}
            value={value}
            onChange={onChange}
            disabled={disabled}
          />
        )}
      </View>
    );
  }

  function finish() {
    androidOpen.current = false;
    onEditingChange?.(false);
  }

  function show() {
    Keyboard.dismiss();
    androidOpen.current = true;
    onEditingChange?.(true);
    DateTimePickerAndroid.open({
      value: pickerDate(value),
      mode: "date",
      onValueChange: (_event, date) => {
        select(date);
        finish();
      },
      onDismiss: finish,
    });
  }

  return (
    <View style={{ gap: 8 }}>
      <Text style={s.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityValue={{ text: value }}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={show}
        style={({ pressed }) => [
          s.input,
          s.rowBetween,
          pressed && { backgroundColor: c.pale },
          disabled && { opacity: 0.55 },
        ]}
      >
        <Text
          style={{ fontSize: s.input.fontSize, color: c.ink, flexShrink: 1 }}
        >
          {value}
        </Text>
        <Ionicons name="calendar-outline" size={21} color={c.accent} />
      </Pressable>
    </View>
  );
}
