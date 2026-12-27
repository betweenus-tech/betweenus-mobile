# Reviewing expenses from ChatGPT and Claude

[Mobile guide](README.md) · [Balance consent today](oauth-consent.md) · [API roadmap](https://github.com/betweenus-tech/betweenus-api/blob/main/docs/README.md)

**Planned experience.** The current consent page covers balance reads. The app has no draft grant or proposal review route yet. The first review surface is a phone-friendly HTTPS page that works without an installed app. The API must define the permission signal, request and response shapes, proposal lifetime and confirmation semantics before mobile depends on them.

## Example journey

1. A person asks the connected host to split dinner in an existing Shared Expenses space. “Sam paid” needs an amount, currency, date and participants. Two matching Sams need clarification. Show only the minimum choices needed. Never create a person or expose a full directory to resolve ambiguity. [API #40](https://github.com/betweenus-tech/betweenus-api/issues/40)
2. The owner specifies “I paid AED 120 for dinner on 20 December 2026 in Weekend. Split equally between me, Sam and Lee.” With the required draft grant, the API previews the expense under existing split rules. It stores an expiring proposal and returns an HTTPS review link carrying only an opaque identifier. The chat must describe it as awaiting approval. [API #39](https://github.com/betweenus-tech/betweenus-api/issues/39) · [API #42](https://github.com/betweenus-tech/betweenus-api/issues/42) · [API #43](https://github.com/betweenus-tech/betweenus-api/issues/43)
3. On the phone, the owner sees three AED 40 shares. Sam and Lee would each owe the owner AED 40. The owner’s own share contributes nothing to receivables. If Sam paid instead, the owner would owe Sam AED 40. Show the server’s actual allocation, including any rounding remainder.
4. Opening or cancelling the proposal leaves balances unchanged. After a confirmed save, the original example adds one cost to Weekend and AED 80 to what the owner is owed, assuming no other changes. No money moves and no participant is contacted. [API #44](https://github.com/betweenus-tech/betweenus-api/issues/44)

## Draft permission

[Mobile #110](https://github.com/betweenus-tech/betweenus-mobile/issues/110) depends on [provider validation #108](oauth-consent.md#provider-validation) and [API #41](https://github.com/betweenus-tech/betweenus-api/issues/41). Keep draft access disabled until the server can verify a separate grant for the correct client, account and resource, including on refresh.

1. **AC1 — Explain access.** Preserve the existing read-only experience for balance requests. For a draft request, identify the provider and account, explain which named people and spaces may be matched, what the server retains temporarily and how the owner reviews it in BetweenUs.
2. **AC2 — Require an explicit choice.** Balance access, a prior grant and email verification confer no draft permission. Test upgrades, denial, a stale grant, refresh, switching users and unsupported permissions for each provider. Any failed check must leave the extra access ungranted.
3. **AC3 — Keep consent separate.** The consent screen authorizes a capability. Only the owner’s separate review can save a specific expense. Check keyboard navigation, screen-reader labels and recovery from invalid, missing and expired requests. Run the [mock browser suite and web export](../README.md#verification) with coverage extended to both clients.

## Phone review

[Mobile #111](https://github.com/betweenus-tech/betweenus-mobile/issues/111) depends on [hosting #109](oauth-consent.md#hosting-package), API [#43](https://github.com/betweenus-tech/betweenus-api/issues/43) and [#44](https://github.com/betweenus-tech/betweenus-api/issues/44).

1. **AC1 — Load the exact proposal.** Restore the first-party owner session or sign in through [AuthGate](../src/AuthGate.tsx), then return to the same proposal. The link alone proves no ownership. Fetch the canonical server snapshot. Show source, expense title, target space, date, payer, total, currency, every share and who would owe whom. Keep names, financial data, tokens and chat text out of URLs, logs and persistent client storage.
2. **AC2 — Review, approve or cancel.** Use the [brandbook](brand/README.md) for accessible, distinct actions. Opening, fetching, previewing or navigating back must never approve a proposal. For a correction, direct the person to request a replacement in chat. A superseded proposal cannot be confirmed. Only report cancellation once the server confirms its outcome.
3. **AC3 — Reconcile the outcome.** Disable repeated submissions while waiting. Confirm only the exact reviewed version using the first-party contract. The server validates ownership and freshness, saves through the existing expense rules and provides a stable receipt. Show success only from a durable result.

| Test on a phone-sized browser in light and dark mode | Expected result |
| --- | --- |
| Sign-in required, interrupted return, different account | Return to the same draft only after successful owner authentication. Hide details on mismatch. |
| Link preview, refresh, Back or cancellation | No ledger mutation. A cancelled proposal stays unavailable for approval. |
| Expired, superseded or changed roster, revision or space status | Prevent approval. Require a fresh review of valid data. |
| Lost response, double tap or two tabs | Recheck the existing proposal. A committed version yields its original receipt. Retry the same confirmation only when safe. |
| Approval and cancellation race | Reflect the server’s single outcome. Never show both success and cancellation. |
| Successful save | Refresh the target space and Home. Confirm one expense and the expected payer and participant balances. |

Use mocked requests and synthetic records during development. Check focus order, large text, keyboard, labels and recovery on a narrow viewport. Record actual browser dimensions and test results. [API #51](https://github.com/betweenus-tech/betweenus-api/issues/51) tracks separate owner-authorized end-to-end checks after both balance pilots. Repeat the example for ChatGPT and Claude, verify the next balance query, and stop the draft rollout on an authorization or accounting failure.
