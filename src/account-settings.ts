import { request } from "./api";
import {
  appearancePreferences,
  type AppearancePreference,
} from "./appearance/preference";
import { validateSettings, type CurrencySettings } from "./currency/model";

export async function accountAppearance(
  token: string,
  next?: AppearancePreference,
) {
  const { appearance } = await request<{ appearance: AppearancePreference }>(
    "/preferences",
    token,
    next === undefined ? undefined : { appearance: next },
    next === undefined ? "GET" : "PUT",
  );
  if (
    !appearancePreferences.includes(appearance) ||
    (next !== undefined && appearance !== next)
  )
    throw new Error("Invalid account appearance.");
  return appearance;
}

export async function accountCurrency(token: string, next?: CurrencySettings) {
  return validateSettings(
    await request<CurrencySettings>(
      "/currency-settings",
      token,
      next,
      next === undefined ? "GET" : "PUT",
    ),
  );
}
