import type { AppColorScheme } from "./preference";

// Shared swatches for both themes. Keep docs/brand/foundations.md in sync.
const swatch = {
  white: "#ffffff",
  fog: "#f2f3f5",
  silver: "#bac2bf",
  steel: "#77827e",
  slate: "#515b5a",
  charcoal: "#202323",
  night: "#090b0b",
  sage: "#d8eae3",
  deepSage: "#33473f",
  green: "#174e3d",
  mint: "#91dfbf",
  rust: "#974522",
  peach: "#ffbb97",
  burgundy: "#88283b",
  blush: "#ffd6db",
};

function theme(scheme: AppColorScheme) {
  const dark = scheme === "dark";
  const surface = dark ? swatch.charcoal : swatch.white;
  const muted = dark ? swatch.silver : swatch.slate;
  const subtle = dark ? swatch.deepSage : swatch.sage;
  const action = dark ? swatch.mint : swatch.green;

  return {
    paper: dark ? swatch.night : swatch.fog,
    surface,
    nav: surface,
    ink: dark ? swatch.white : swatch.charcoal,
    muted,
    placeholder: muted,
    selection: subtle,
    accent: action,
    action,
    onAction: surface,
    pale: subtle,
    selected: subtle,
    line: subtle,
    inputBorder: swatch.steel,
    highlight: subtle,
    balance: swatch.green,
    payable: dark ? swatch.peach : swatch.rust,
    onBalanceReceivable: swatch.mint,
    onBalancePayable: swatch.peach,
    onBalance: swatch.white,
    onBalanceMuted: swatch.sage,
    balanceLine: swatch.steel,
    errorSurface: dark ? swatch.burgundy : swatch.blush,
    errorText: dark ? swatch.blush : swatch.burgundy,
    switchTrack: swatch.steel,
    switchThumb: surface,
  };
}

export type ThemeColors = ReturnType<typeof theme>;
export const palettes: Record<AppColorScheme, ThemeColors> = {
  light: theme("light"),
  dark: theme("dark"),
};
