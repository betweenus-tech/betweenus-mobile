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
  lens = false,
}: {
  radius: number;
  tint?: string;
  disabled?: boolean;
  lens?: boolean;
}) {
  const { colors, scheme, reduceTransparency } = useAppearance();
  const shape = [StyleSheet.absoluteFill, { borderRadius: radius }];
  if (nativeGlass && !reduceTransparency && !disabled)
    return (
      <GlassView
        pointerEvents="none"
        accessible={false}
        colorScheme={scheme}
        // A neutral base keeps untinted controls legible as UIKit switches
        // appearance over a dimmed presenter. Leave the moving lens clear.
        tintColor={tint ?? (lens ? undefined : `${colors.nav}B3`)}
        glassEffectStyle={lens ? "clear" : "regular"}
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
          backgroundColor: lens ? "transparent" : (tint ?? colors.nav),
          borderWidth: 1,
          borderColor: lens ? colors.accent : (tint ?? colors.line),
        },
      ]}
    />
  );
}
