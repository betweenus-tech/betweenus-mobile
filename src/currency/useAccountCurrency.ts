import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { request } from "../api";
import {
  defaultSettings,
  validateSettings,
  type CurrencySettings,
} from "./model";

export function useAccountCurrency(owner: string, token: string) {
  const fallback = useMemo(defaultSettings, []);
  const [state, setState] = useState<{
    owner: string;
    settings: CurrencySettings;
    available: boolean;
    message: string;
  } | null>(null);
  const sequence = useRef(0);
  const writing = useRef<{ owner: string; token: string } | null>(null);
  const identity = useRef({ owner, token });
  identity.current = { owner, token };

  const load = useCallback(async () => {
    if (writing.current?.owner === owner && writing.current.token === token)
      return;
    const operation = ++sequence.current;
    const current = () =>
      operation === sequence.current &&
      identity.current.owner === owner &&
      identity.current.token === token;

    setState((previous) =>
      previous?.owner === owner
        ? {
            ...previous,
            available: false,
            message: "Loading currency settings…",
          }
        : null,
    );
    try {
      const settings = validateSettings(
        await request<CurrencySettings>("/currency-settings", token),
      );
      if (!current()) return;
      setState({ owner, settings, available: true, message: "" });
    } catch {
      if (current())
        setState({
          owner,
          settings: fallback,
          available: false,
          message:
            "Account currency settings unavailable. Showing USD until you reconnect and reload.",
        });
    }
  }, [owner, token, fallback]);

  useEffect(() => {
    if (owner && token) void load();
    return () => {
      sequence.current++;
    };
  }, [load, owner, token]);

  async function save(settings: CurrencySettings) {
    if (
      state?.owner !== owner ||
      !state.available ||
      (writing.current?.owner === owner && writing.current.token === token)
    )
      throw new Error("Reload account currency settings before saving.");
    const write = { owner, token };
    writing.current = write;
    const operation = ++sequence.current;
    try {
      const saved = validateSettings(
        await request<CurrencySettings>(
          "/currency-settings",
          token,
          settings,
          "PUT",
        ),
      );
      if (
        identity.current.owner !== owner ||
        identity.current.token !== token ||
        sequence.current !== operation
      )
        throw new Error(
          "The active account changed. Reopen currency settings.",
        );
      setState({ owner, settings: saved, available: true, message: "" });
    } finally {
      if (writing.current === write) writing.current = null;
    }
  }

  return {
    settings: state?.owner === owner ? state.settings : fallback,
    unavailable:
      state?.owner === owner ? state.message : "Loading currency settings…",
    save,
    reload: load,
  };
}
