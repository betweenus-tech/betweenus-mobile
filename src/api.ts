import type { Currency } from "./currency/model";
export { amountToMinor, money } from "./currency/model";
export type DebtStatus = "pending" | "accepted" | "disputed";
export type Debt = {
  id: string;
  lenderId: string;
  borrowerId: string | null;
  lenderEmail: string;
  borrowerEmail: string;
  amountMinor: number;
  currency: Currency;
  description: string;
  status: DebtStatus;
  createdAt: string;
  history: Array<{
    id?: string;
    action?: string;
    type?: string;
    reason?: string;
    createdAt: string;
    actorEmail?: string;
  }>;
};
export type Balance = {
  currency: Currency;
  receivableMinor: number;
  payableMinor: number;
  netMinor: number;
};
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? "").replace(
  /\/$/,
  "",
);
export function validApiUrl(value: string) {
  try {
    const url = new URL(value);
    return (
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      (url.protocol === "https:" ||
        (url.protocol === "http:" &&
          ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)))
    );
  } catch {
    return false;
  }
}
export const apiConfigured = validApiUrl(API_URL);
export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
  }
}
export async function request<T>(
  path: string,
  token: string,
  body?: unknown,
  method = body === undefined ? "GET" : "POST",
): Promise<T> {
  if (!apiConfigured || !token)
    throw new Error("A configured API and sign-in are required.");
  const response = await fetch(`${API_URL}/v1${path}`, {
    method,
    cache: "no-store",
    headers: {
      // Native fetch may ignore Request.cache. Require fresh responses there too.
      "Cache-Control": "no-cache, no-store",
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new ApiRequestError(
      typeof result.error === "string"
        ? result.error
        : result.message ||
            result.error?.message ||
            `Request failed (${response.status})`,
      response.status,
      typeof result.error?.code === "string" ? result.error.code : undefined,
    );
  return result as T;
}
