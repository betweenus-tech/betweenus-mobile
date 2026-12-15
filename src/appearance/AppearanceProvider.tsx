import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  AccessibilityInfo,
  Appearance,
  Platform,
  useColorScheme,
} from "react-native";
import { request } from "../api";
import { palettes, type ThemeColors } from "./colors";
import {
  appearancePreferences,
  resolveAppearance,
  type AppColorScheme,
  type AppearancePreference,
} from "./preference";

interface AppearanceState {
  scheme: AppColorScheme;
  reduceTransparency: boolean;
  colors: ThemeColors;
  preference: AppearancePreference;
  busy: boolean;
  error: string;
  bindAccount: (token: () => string) => () => void;
  changePreference: (next: AppearancePreference) => Promise<void>;
}

const AppearanceContext = createContext<AppearanceState | null>(null);

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [reduceTransparency, setReduceTransparency] = useState(true);
  const systemScheme = useColorScheme();
  const [mounted, setMounted] = useState(false);
  const [preference, setPreference] = useState<AppearancePreference>("system");
  const [restoring, setRestoring] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const writing = useRef(false);
  // Use the same first render on web and in the static export.
  const scheme = resolveAppearance(
    preference,
    Platform.OS === "web" && !mounted ? null : systemScheme,
  );
  const colors = palettes[scheme];

  const account = useRef<(() => string) | null>(null);
  useEffect(() => setMounted(true), []);
  const bindAccount = useCallback((getToken: () => string) => {
    account.current = getToken;
    setRestoring(true);
    setError("");
    void request<{ appearance: AppearancePreference }>(
      "/preferences",
      getToken(),
    )
      .then(({ appearance }) => {
        if (!appearancePreferences.includes(appearance)) throw new Error();
        if (account.current === getToken) setPreference(appearance);
      })
      .catch(() => {
        if (account.current === getToken)
          setError("Could not load appearance. Using system colors.");
      })
      .finally(() => {
        if (account.current === getToken) setRestoring(false);
      });
    return () => {
      account.current = null;
      writing.current = false;
      setPreference("system");
      setSaving(false);
      setError("");
    };
  }, []);

  useEffect(() => {
    if (Platform.OS !== "web") {
      Appearance.setColorScheme(preference === "system" ? "auto" : preference);
    }
  }, [preference]);

  useEffect(() => {
    if (Platform.OS === "web" && mounted) {
      const style = document.documentElement.style;
      style.colorScheme = scheme;
      style.backgroundColor = colors.paper;
    }
  }, [colors.paper, mounted, scheme]);

  useEffect(() => {
    if (Platform.OS !== "ios") return;
    let useInitialValue = true;
    const subscription = AccessibilityInfo.addEventListener(
      "reduceTransparencyChanged",
      (value) => {
        useInitialValue = false;
        setReduceTransparency(value);
      },
    );
    void AccessibilityInfo.isReduceTransparencyEnabled()
      .then((value) => {
        if (useInitialValue) setReduceTransparency(value);
      })
      .catch(() => {});
    return () => {
      useInitialValue = false;
      subscription.remove();
    };
  }, []);

  async function changePreference(next: AppearancePreference) {
    const owner = account.current;
    if (
      !owner ||
      restoring ||
      writing.current ||
      (next === preference && !error)
    )
      return;
    writing.current = true;
    setSaving(true);
    setError("");
    try {
      const { appearance } = await request<{
        appearance: AppearancePreference;
      }>("/preferences", owner(), { appearance: next }, "PUT");
      if (appearance !== next) throw new Error();
      if (account.current === owner) setPreference(appearance);
    } catch {
      if (account.current === owner)
        setError("Appearance could not be saved. Try selecting it again.");
    } finally {
      if (account.current === owner) {
        writing.current = false;
        setSaving(false);
      }
    }
  }

  return (
    <AppearanceContext.Provider
      value={{
        scheme,
        colors,
        reduceTransparency,
        preference,
        busy: restoring || saving,
        error,
        bindAccount,
        changePreference,
      }}
    >
      {children}
    </AppearanceContext.Provider>
  );
}

export function useAppearance() {
  const appearance = useContext(AppearanceContext);
  if (!appearance) throw new Error("AppearanceProvider is required.");
  return appearance;
}
