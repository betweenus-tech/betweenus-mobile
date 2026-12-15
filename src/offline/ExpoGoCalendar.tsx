import React, { useState } from "react";
import {
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Ionicons } from "@expo/vector-icons";
import { localCalendarDate, pickerDate } from "./eventDate";
import { useUi } from "./ui";

type Props = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
};

// Expo Go's native date picker sends the same value-change event for month
// wheel adjustments and day taps. Keep the browsed month local to the overlay.
export function ExpoGoCalendar({ label, value, onChange, disabled }: Props) {
  const { scheme, c, s } = useUi();
  const [month, setMonth] = useState<Date | null>(null);
  const [browsing, setBrowsing] = useState(false);
  const committed = pickerDate(value);
  const visible = month ?? committed;
  function inMonth(day: number, offset = 0) {
    const date = new Date(visible);
    date.setDate(1);
    date.setMonth(date.getMonth() + offset, day);
    return date;
  }
  function close() {
    setMonth(null);
    setBrowsing(false);
  }
  const [weekday, monthYear, fullDate] = React.useMemo(
    () => [
      new Intl.DateTimeFormat(undefined, { weekday: "short" }),
      new Intl.DateTimeFormat(undefined, {
        calendar: "gregory",
        month: "long",
        year: "numeric",
      }),
      new Intl.DateTimeFormat(undefined, {
        calendar: "gregory",
        dateStyle: "full",
      }),
    ],
    [],
  );
  const leading = inMonth(1).getDay();
  const count = inMonth(0, 1).getDate();
  function arrow(offset: number) {
    const target = inMonth(1, offset);
    const unavailable = target.getFullYear() < 1 || target.getFullYear() > 9999;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={offset < 0 ? "Previous month" : "Next month"}
        disabled={unavailable}
        style={styles.control}
        onPress={() => setMonth(target)}
      >
        <Ionicons
          name={offset < 0 ? "chevron-back" : "chevron-forward"}
          size={21}
          color={c.accent}
        />
      </Pressable>
    );
  }
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityValue={{ text: fullDate.format(committed) }}
        disabled={disabled}
        style={[
          styles.control,
          { paddingHorizontal: 12, backgroundColor: c.surface },
        ]}
        onPress={() => {
          Keyboard.dismiss();
          setMonth(committed);
        }}
      >
        <Text style={[s.label, { color: c.accent }]}>
          {committed.toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
            year: "numeric",
          })}
        </Text>
      </Pressable>
      {month && (
        <Modal transparent animationType="fade" onRequestClose={close}>
          <View style={styles.overlay}>
            <Pressable
              accessible={false}
              style={StyleSheet.absoluteFill}
              onPress={close}
            />
            <View
              accessibilityViewIsModal
              onAccessibilityEscape={close}
              style={[styles.panel, { backgroundColor: c.surface }]}
            >
              <ScrollView bounces={false} showsVerticalScrollIndicator={false}>
                <View style={s.rowBetween}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Choose month and year"
                    accessibilityValue={{ text: monthYear.format(month) }}
                    accessibilityState={{ expanded: browsing }}
                    style={[
                      styles.control,
                      { flexDirection: "row", gap: 6, flexShrink: 1 },
                    ]}
                    onPress={() => setBrowsing(!browsing)}
                  >
                    <Text style={s.cardTitle}>{monthYear.format(month)}</Text>
                    <Ionicons
                      name={browsing ? "chevron-up" : "chevron-down"}
                      size={16}
                      color={c.accent}
                    />
                  </Pressable>
                  <View style={{ flexDirection: "row" }}>
                    {!browsing && (
                      <>
                        {arrow(-1)}
                        {arrow(1)}
                      </>
                    )}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Close calendar"
                      onPress={close}
                      style={styles.control}
                    >
                      <Ionicons name="close" color={c.ink} size={20} />
                    </Pressable>
                  </View>
                </View>
                {browsing ? (
                  <>
                    <DateTimePicker
                      display="spinner"
                      mode="date"
                      themeVariant={scheme}
                      accessibilityLabel="Browse month and year"
                      value={month}
                      onValueChange={(_event, date) => setMonth(date)}
                    />
                    <Pressable
                      accessibilityRole="button"
                      style={styles.control}
                      onPress={() => setBrowsing(false)}
                    >
                      <Text style={[s.label, { color: c.accent }]}>
                        Choose day
                      </Text>
                    </Pressable>
                  </>
                ) : (
                  <>
                    <View style={styles.week}>
                      {Array.from({ length: 7 }, (_, i) => (
                        <Text key={i} style={[s.small, styles.weekday]}>
                          {weekday.format(inMonth(i + 1 - leading))}
                        </Text>
                      ))}
                    </View>
                    {Array.from(
                      { length: Math.ceil((leading + count) / 7) },
                      (_, row) => (
                        <View key={row} style={styles.week}>
                          {Array.from({ length: 7 }, (_, col) => {
                            const day = row * 7 + col + 1 - leading;
                            if (day < 1 || day > count)
                              return <View key={col} style={styles.cell} />;
                            const date = inMonth(day);
                            const iso = localCalendarDate(date);
                            const selected = iso === value;
                            return (
                              <Pressable
                                key={col}
                                accessibilityRole="button"
                                accessibilityLabel={fullDate.format(date)}
                                accessibilityState={{ selected }}
                                style={[
                                  styles.control,
                                  styles.cell,
                                  selected && { backgroundColor: c.selected },
                                ]}
                                onPress={() => {
                                  onChange(iso);
                                  close();
                                }}
                              >
                                <Text style={s.label}>{day}</Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      ),
                    )}
                  </>
                )}
              </ScrollView>
            </View>
          </View>
        </Modal>
      )}
    </>
  );
}
const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 12,
    backgroundColor: "rgba(0,0,0,0.25)",
  },
  panel: {
    width: "100%",
    maxWidth: 370,
    maxHeight: "90%",
    padding: 12,
    borderRadius: 20,
  },
  control: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
    minWidth: 44,
    borderRadius: 12,
  },
  week: { flexDirection: "row" },
  cell: { flex: 1, minWidth: 0 },
  weekday: { flex: 1, textAlign: "center", paddingVertical: 8 },
});
