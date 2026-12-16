export const appearancePreferences = ["system", "light", "dark"] as const;
export type AppearancePreference = (typeof appearancePreferences)[number];
export type AppColorScheme = Exclude<AppearancePreference, "system">;

export function resolveAppearance(
  preference: AppearancePreference,
  system: AppColorScheme | null | undefined,
): AppColorScheme {
  return preference === "system" ? (system ?? "light") : preference;
}
