# Mobile ledger redesign

> Historical research. The two-mode flow predates account-only sign-in. Use the [current mobile guide](README.md) and [brandbook](brand/README.md) for new work.

[Issue #37](https://github.com/betweenus-tech/betweenus-mobile/issues/37) · Source baseline `28cb751`

## Evidence

The BetweenUs findings come from reading the source and existing smoke-test inventory. The audit covers both mode branches and the shared appearance tokens. Comparative findings come from the vendors’ public documentation. Tap estimates are design walkthroughs. Device appearance, comfort, and assistive technology behavior require runtime verification.

- Splitwise documents lending between friends alongside group expenses, with a separate action for recording repayment. BetweenUs can give both people and vaults stable destinations and label repayment as a record. [Splitwise getting started](https://kb.splitwise.com/getting-started/how-do-i-use-splitwise), [Splitwise product site](https://secure.splitwise.com/)
- Tricount explains expenses and transfers as different entries within a shared record. Within a BetweenUs vault, the saved event list and its participant balances can stay together, with repayment entry contextual to the amount due. Tricount’s offline sync is its own capability. BetweenUs device-only records stay on the device. [Tricount features](https://www.tricount.com/features), [Tricount transaction types](https://www.tricount.com/features/track-transactions), [Tricount offline tracking](https://tricount.com/expense-tracker-features/offline-expense-tracking)
- Settle Up organizes its product around group expenses and synchronized group records. Its currency tips explain the relationship between an original amount and a group-currency amount. This supports giving BetweenUs vault currency a visible value and labeling estimates wherever they appear. [Settle Up](https://settleup.io/), [Settle Up tips](https://settleup.io/tips)
- Apple recommends stable, labeled tab destinations, a short onboarding flow, and one sheet at a time. Android documents bottom navigation for compact layouts and recommends at least 48 dp touch targets. Use equally clear names in both modes, a single active editor, and target at least 48 logical units even where the visible control is compact. Check iOS Dynamic Type and Android TalkBack as part of validation. [Apple tab bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars), [Apple onboarding](https://developer.apple.com/design/human-interface-guidelines/onboarding), [Apple sheets](https://developer.apple.com/design/human-interface-guidelines/sheets), [Apple accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility), [Android layouts and navigation](https://developer.android.com/design/ui/mobile/guides/layout-and-content/layout-and-nav-patterns), [Android accessibility](https://developer.android.com/guide/topics/ui/accessibility/apps)

## Source audit

| Page | Device-only and account behavior | Design implication |
| --- | --- | --- |
| Mode choice and sign-in | The landing screen has two explanatory cards and persists the explicit selection. Account code loads after selection and runs a separate email and session flow. | Give each mode a concise label and a short data-location explanation. Keep connection requirements near account entry. Preserve session, email return, mode recovery, and sign-out behavior. |
| Home | Device-only Home shows amount owed and amount due, two creation buttons, recent records, and active vaults. Account Home lists confirmed net and directional amounts, currency breakdowns, private vault balances, and recent requests. | Lead with directional labels and scope. Preserve confirmed versus private totals, source currencies, saved-rate estimates, archived balances, and pending request access. |
| People, person, and debt | Saved people, older name groups, account-linked people and all requests have distinct paths. Details show repayment history or confirmed/pending request state. Account request confirmation and dispute depend on role or status. | Use a single tappable row per entity. Place Add debt beside the relevant person. Keep request decisions near the debt evidence and retain all earlier records and correction history. |
| Vaults and vault detail | Device-only mode uses active/archived lists and vault details. Account mode also has a dedicated vault viewer with member and history actions. Vault-linked debt remains scoped to the relevant event and participant. | Make vault and event rows the open targets. Put event entry at the event section and move member, currency, or archive actions to their own clearly named rows. |
| Event, participants, and payment | Both modes use a Details → People → Split and review wizard. Event detail shows payer, participant shares, recorded payments, and correction history. Different payment permissions and statuses apply. The wizard can present a person editor while the wizard is open. | Preserve review, payer and participant evidence and keep payment entry beside the eligible participant. Present a single active surface when adding a person from the wizard and return to the draft. |
| Settings, appearance, and currency | Both modes expose System, Light, and Dark, default/display currency, saved rates, reference suggestions and mode selection. Account adds sign-out, fetch/retry and demo identity controls where available. The rate editor can open a currency picker. | Use grouped value rows and a separate currency settings flow. Show rate source and effective date, keep recovery actions visible, and preserve unsaved fields when a selector takes over the current surface. |

## Three options

| Page | A. Ledger overview | B. Vault-first | C. Task inbox |
| --- | --- | --- | --- |
| Welcome and sign-in | Two mode rows with concise privacy and connection copy, then email entry if selected. | Same mode entry, with shared expenses as the welcome example. | Same mode entry, with the first relevant task shown after entry. |
| Home | Balance summary and recent records or requests. Keep Add debt direct, with compact vault access. | Active or recently used vaults lead, followed by personal balances and requests. | Order pending requests and unpaid balances by action needed. Open other create paths from a task chooser. |
| People and debts | People rows open person details. Keep debt and request status in scannable rows with the next action visible. | Keep People focused on personal lending. Give group-specific entries a stronger link back to their vault. | People becomes a history and address-book view. Bring currently eligible request actions up to Home. |
| Vaults and events | Vault rows lead to events, memberships, and settings. Event details show participants and payment history. Keep create and record actions local. | Vault landing prioritizes event history and offers a direct way to resume the most recent vault. Members and balances are secondary routes. | Vaults becomes a browsable history. Surface eligible payment tasks on Home, with event detail providing context. |
| Settings | Group appearance, currency and account or device settings. Dedicated editor for rates. | Same groups. Common vault currency actions stay within each vault. | Same groups. Recovery and privacy status stay in Settings, with exceptional failures surfaced near the task. |
| Tradeoff | Keeps existing route ownership and data boundaries. Private and shared scopes need visibly distinct headings. | Frequent group users reach a recent vault faster. Personal lending and requests become less prominent and selecting a recent vault introduces restore-state decisions. | Helps users act on pending account requests quickly. A meaningful queue needs policy for ordering, duplicates, and offline empty states. |

Astra selected **A. Ledger overview** in issue #37 on 1 December 2026 (Dubai). It preserves BetweenUs’s two common jobs, recording lending and recording shared expenses, while making entry points smaller and more contextual. [Recorded decision](https://github.com/betweenus-tech/betweenus-mobile/issues/37)

## Selected behavior

- **Welcome and sign-in.** Give device-only and account mode one clearly labeled row each. Keep privacy and connection requirements adjacent to those choices. Use a compact auth header with a clear Back action and retain the existing email/code flow.
- **Home.** Balance and recent activity lead, with compact Add debt and Create vault actions. Account Home clearly distinguishes confirmed shared debt from private vault balances, and exposes pending requests. Original-currency breakdowns can expand inline. Missing-rate warnings stay visible in the summary.
- **People and debts.** The person's name or debt itself heads the view. Show direction, context, status, and original amount in the row, with the estimate when applicable. Add debt uses the current person when available. Keep confirmation, disputes, repayment, and specific correction history explicitly labeled.
- **Vaults and vault.** A vault row opens its workspace. Amounts and saved events lead, with one Add event action. Give members, membership history, currency, and archive state identifiable rows or disclosures. Keep the active/archived path, and let tab re-selection return to its root.
- **Event and payment.** Keep Details, People, and Split and review in one full-height workflow. Show a single primary Next or Save action and provide Back and Cancel. Retain the native date picker, the draft across subordinate screens, and the visible remaining amount during manual allocation. Show remaining participant balances with an explicit Paid action for eligible full-only payments and an amount form where partial payments are allowed. Keep history and undo discoverable.
- **Settings and currency.** Group appearance, default currency and exchange rates, privacy, and account or device actions. Use labeled values and expand the relevant section inline where appropriate. Currency selection can replace the visible editor temporarily, or be inline, with the draft intact. Keep failed saves, rate direction, source, and date visible.

## Navigation cost

Estimates count deliberate activations to reach a form or detail, before typing or submitting. They include a tab selection when starting at Home and the tab is needed.

| Goal from Home | A. Ledger overview | B. Vault-first | C. Task inbox |
| --- | --- | --- | --- |
| Open a new personal debt | 1 via Add debt. | 2 via People, then Add debt. | 2 via the task chooser. |
| Open the event editor in a vault | 2 from a visible vault preview, or 3 via Vaults. | 2 for a recent vault, or 3 via Vaults. | 3 via Vaults, with a task shortcut only when the context is known. |
| Open a recent pending request | 1 when visible. | 1 from the secondary requests section, with more scrolling. | 1 when visible in the queue. |
| Open a specific event payment editor | 3 from a visible vault preview, or 4 via Vaults. | 3 from a recent vault, or 4 via Vaults. | 1 for a visible eligible payment task, or 4 via Vaults. |

Home retains Create vault as a compact secondary action. Vaults is the canonical entry. Nonselected options and estimates are sketches, including any recent-vault behavior or task queue.

## Implementation boundaries and checks

- Keep Home, People, Vaults and Settings labeled in both modes. Pressing a content row should have one clear outcome. Back or close returns to the originating list or draft. Use status text alongside color, announce save failures, and retain explicit labels for actions with money or history implications.
- Retain financial behavior and original currency amounts. Check estimates with unavailable rates, partial repayment, overpayment validation, self-share exclusion, split rounding, recorded payment corrections and archive visibility. Keep pending or disputed account requests out of confirmed balances.
- Preserve device-only storage and account/session separation. Verify mode choice, offline launch, account email return and failure branches, sign-out, and view-only demo identity where applicable. Keep account private vault records distinct from device-only data and shared confirmed requests.
- Check empty, loading, failed/retry, busy, and populated states in both appearances. Run the targeted flow smokes and a narrow-phone web walkthrough. On iOS and Android, verify safe areas, keyboard access, back behavior, VoiceOver/TalkBack focus, text scaling, and contrast for normal, selected and disabled states. Browser evidence covers the web export.
