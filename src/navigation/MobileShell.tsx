import { palettes, type ThemeColors } from "../appearance/colors";
import { useAppearance } from "../appearance/AppearanceProvider";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  I18nManager,
  type GestureResponderEvent,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { PageViewport, useTabBarState } from "./PageStack";
import GlassBackdrop from "../appearance/GlassBackdrop";
export type Tab = "home" | "people" | "vaults" | "settings";
export type FloatingAddAction = {
  label: string;
  onPress: () => void;
  disabled: boolean;
};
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
    label: "Spaces",
    icon: "layers-outline",
    selected: "layers",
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
  addAction,
  children,
}: {
  tab: Tab;
  onTabChange: (tab: Tab) => void;
  tabsDisabled?: boolean;
  addAction?: FloatingAddAction;
  children: React.ReactNode;
}) {
  const { scheme, colors } = useAppearance();
  const styles = stylesByScheme[scheme];

  const { saving, editing, reduceMotion } = useTabBarState();
  const [rootVisit, setRootVisit] = useState(0);
  const disabled = tabsDisabled || saving;

  const [dockWidth, setDockWidth] = useState(0);
  const slotWidth = Math.max(0, dockWidth - 8) / tabs.length;
  const selectedIndex = tabs.findIndex((item) => item.key === tab);
  const dock = useRef<React.ComponentRef<typeof View>>(null);
  const bounds = useRef({ x: 0, y: 0, width: 0, height: 0 });
  const touchStartX = useRef(0);
  const dragging = useRef(false);
  const [pressedIndex, setPressedIndex] = useState<number | null>(null);
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);
  const previewIndex = disabled ? null : (pressedIndex ?? focusedIndex);
  const targetIndex = previewIndex ?? selectedIndex;
  const previewing = previewIndex !== null;
  const [lift] = useState(() => new Animated.Value(0));
  const [leading] = useState(() => new Animated.Value(selectedIndex));
  const [trailing] = useState(() => new Animated.Value(selectedIndex));
  const indicatorTransform = useMemo(() => {
    // The leading edge responds first. As the trailing edge catches up, the pill
    // returns to its resting width, including when a tap interrupts the motion.
    const center = Animated.multiply(Animated.add(leading, trailing), 0.5);
    const scaleX = Animated.subtract(leading, trailing).interpolate({
      inputRange: [-1, 0, 1],
      outputRange: [1.36, 1, 1.36],
      extrapolate: "clamp",
    });
    return [
      {
        translateX: Animated.multiply(
          center,
          slotWidth * (I18nManager.isRTL ? -1 : 1),
        ),
      },
      {
        scaleX: Animated.multiply(
          scaleX,
          lift.interpolate({
            inputRange: [0, 1],
            outputRange: [1, 1.06],
          }),
        ),
      },
      {
        scaleY: lift.interpolate({
          inputRange: [0, 1],
          outputRange: [1, 1.12],
        }),
      },
    ];
  }, [leading, trailing, lift, slotWidth]);

  useEffect(() => {
    if (reduceMotion) {
      leading.setValue(targetIndex);
      trailing.setValue(targetIndex);
      return;
    }
    const travel = {
      toValue: targetIndex,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
      isInteraction: false,
    };
    const animation = Animated.parallel([
      Animated.timing(leading, { ...travel, duration: 145 }),
      Animated.timing(trailing, { ...travel, duration: 205 }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [targetIndex, reduceMotion, leading, trailing]);

  useEffect(() => {
    if (reduceMotion) {
      lift.setValue(0);
      return;
    }
    const animation = Animated.timing(lift, {
      toValue: previewing ? 1 : 0,
      duration: 100,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
      isInteraction: false,
    });
    animation.start();
    return () => animation.stop();
  }, [previewing, reduceMotion, lift]);

  function tabAtTouch(event: GestureResponderEvent) {
    const x = event.nativeEvent.pageX - bounds.current.x - 4;
    const index = Math.max(
      0,
      Math.min(tabs.length - 1, Math.floor(x / slotWidth)),
    );
    return I18nManager.isRTL ? tabs.length - 1 - index : index;
  }

  function selectTab(next: Tab) {
    setPressedIndex(null);
    setFocusedIndex(null);
    Keyboard.dismiss();
    if (next === tab && editing) setRootVisit((visit) => visit + 1);
    onTabChange(next);
  }

  return (
    <PageViewport
      slideRoot={tab === "home"}
      tabs={
        <SafeAreaView
          edges={{ bottom: Platform.OS === "ios" ? "maximum" : "additive" }}
          style={styles.nav}
          accessibilityRole="tablist"
        >
          <View
            style={styles.dock}
            ref={dock}
            onLayout={(event) => setDockWidth(event.nativeEvent.layout.width)}
            onTouchStart={(event) => {
              dragging.current = false;
              touchStartX.current = event.nativeEvent.pageX;
              dock.current?.measureInWindow((x, y, width, height) => {
                bounds.current = { x, y, width, height };
              });
            }}
            onTouchMove={(event) => {
              if (disabled || !slotWidth) return;
              if (Math.abs(event.nativeEvent.pageX - touchStartX.current) > 8)
                dragging.current = true;
              if (dragging.current) setPressedIndex(tabAtTouch(event));
            }}
            onTouchEnd={(event) => {
              setPressedIndex(null);
              if (!dragging.current) return;
              const { x, y, width, height } = bounds.current;
              const { pageX, pageY } = event.nativeEvent;
              if (
                !disabled &&
                pageY >= y &&
                pageY <= y + height &&
                pageX >= x &&
                pageX <= x + width
              ) {
                selectTab(tabs[tabAtTouch(event)].key);
              }
            }}
            onTouchCancel={() => {
              dragging.current = false;
              setPressedIndex(null);
            }}
          >
            <GlassBackdrop radius={32} />
            {slotWidth > 0 && (
              <Animated.View
                testID="tab-selection"
                accessible={false}
                pointerEvents="none"
                style={[
                  styles.indicator,
                  {
                    width: slotWidth,
                    transform: indicatorTransform,
                  },
                ]}
              >
                <GlassBackdrop radius={28} tint={colors.selected} />
              </Animated.View>
            )}
            {tabs.map((item, index) => (
              <Pressable
                key={item.key}
                accessibilityRole="tab"
                accessibilityLabel={item.label}
                accessibilityState={{
                  selected: tab === item.key,
                  disabled,
                }}
                disabled={disabled}
                aria-selected={tab === item.key}
                onPressIn={() => setPressedIndex(index)}
                onPressOut={() => setPressedIndex(null)}
                onFocus={() => setFocusedIndex(index)}
                onBlur={() => setFocusedIndex(null)}
                onPress={(event) => {
                  if (!dragging.current || event.nativeEvent.pageX == null)
                    selectTab(item.key);
                  dragging.current = false;
                }}
                style={[styles.tab, disabled && { opacity: 0.5 }]}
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
            {slotWidth > 0 && previewing && !reduceMotion && (
              <Animated.View
                testID="tab-glass-lens"
                accessible={false}
                pointerEvents="none"
                style={[
                  styles.indicator,
                  { width: slotWidth, transform: indicatorTransform },
                ]}
              >
                <GlassBackdrop radius={28} lens />
              </Animated.View>
            )}
          </View>
        </SafeAreaView>
      }
    >
      <SafeAreaView edges={["top", "left", "right"]} style={styles.safe}>
        <View key={rootVisit} style={styles.content}>
          {children}
          {addAction && (
            <View pointerEvents="box-none" style={styles.actionRow}>
              <Pressable
                accessibilityLabel={addAction.label}
                accessibilityRole="button"
                disabled={addAction.disabled}
                accessibilityState={{ disabled: addAction.disabled }}
                onPress={addAction.onPress}
                style={({ pressed }) => [
                  styles.addButton,
                  { opacity: addAction.disabled ? 0.5 : pressed ? 0.8 : 1 },
                ]}
              >
                <Ionicons
                  name="add"
                  size={34}
                  color={colors.onAction}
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
    addButton: {
      width: 60,
      height: 60,
      borderRadius: 30,
      backgroundColor: colors.action,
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
    indicator: {
      position: "absolute",
      start: 4,
      top: 4,
      bottom: 4,
      borderRadius: 28,
    },
    label: { fontSize: 11, color: colors.muted },
  });
}

const stylesByScheme = {
  light: createStyles(palettes.light),
  dark: createStyles(palettes.dark),
};
