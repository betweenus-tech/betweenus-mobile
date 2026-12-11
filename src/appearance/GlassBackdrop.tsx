import { requireOptionalNativeModule } from "expo";
import {
  GlassView,
  isGlassEffectAPIAvailable,
  isLiquidGlassAvailable,
} from "expo-glass-effect";
import { Platform, StyleSheet, View } from "react-native";
import { useAppearance } from "./AppearanceProvider";

const nativeGlass =
  Platform.OS === "ios" &&
  !!requireOptionalNativeModule("ExpoGlassEffect") &&
  isGlassEffectAPIAvailable() &&
  isLiquidGlassAvailable();

export default function GlassBackdrop({
  radius,
  tint,
  disabled = false,
}: {
  radius: number;
  tint?: string;
  disabled?: boolean;
}) {
  const { colors, scheme, reduceTransparency } = useAppearance();
  const shape = [StyleSheet.absoluteFill, { borderRadius: radius }];
  if (nativeGlass && !reduceTransparency && !disabled)
    return (
      <GlassView
        pointerEvents="none"
        accessible={false}
        colorScheme={scheme}
        tintColor={tint}
        glassEffectStyle="regular"
        style={shape}
      />
    );
  return (
    <View
      pointerEvents="none"
      accessible={false}
      style={[
        shape,
        {
          backgroundColor: tint ?? colors.nav,
          borderWidth: 1,
          borderColor: tint ?? colors.line,
        },
      ]}
    />
  );
}
