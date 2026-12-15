import { request } from "./api";
import { defaultSettings, type Currency } from "./currency/model";
import {
  validateLedger,
  type Ledger,
  type LocalRecord,
  type Vault,
} from "./offline/model";
import type { PersonInput } from "./people/model";
import type { EventSubmission } from "./events/draft";

type Target =
  { recordId: string } | { vaultId: string; eventId: string; personId: string };
export type LedgerCommand =
  | { type: "addPerson"; id: string; details: PersonInput }
  | { type: "editPerson"; id: string; details: Omit<PersonInput, "source"> }
  | { type: "deletePerson" | "deleteSpace"; id: string }
  | {
      type: "addRecord";
      record: Omit<LocalRecord, "payments" | "formerPersonId">;
    }
  | {
      type: "addSpace";
      space: Pick<
        Vault,
        "id" | "kind" | "title" | "currency" | "memberIds" | "weekday"
      >;
    }
  | {
      type: "addEvent";
      id: string;
      event: EventSubmission & { clientRequestId: string };
      percentages?: Record<string, string>;
    }
  | { type: "setCurrency"; id: string; currency: Currency }
  | { type: "setMembers"; id: string; memberIds: string[] }
  | { type: "archive"; id: string; archived: boolean }
  | { type: "pay"; target: Target; amountMinor: number }
  | { type: "undo"; target: Target; paymentId: string };

type Snapshot = { revision: number; ledger: Ledger };
export async function accountLedger(
  token: string,
  write?: { revision: number; command: LedgerCommand },
): Promise<Snapshot> {
  const result = await request<Snapshot>(
    write ? "/ledger/commands" : "/ledger",
    token,
    write,
  );
  if (
    !Number.isSafeInteger(result.revision) ||
    result.revision < 0 ||
    result.ledger?.version !== 5 ||
    (write && result.revision !== write.revision + 1)
  )
    throw new Error("Reload your account records.");
  // Currency settings live at /currency-settings for both account views.
  const ledger = validateLedger({
    ...result.ledger,
    currencySettings: defaultSettings(),
  });
  return { revision: result.revision, ledger };
}
