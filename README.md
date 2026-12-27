# BetweenUs mobile

Expo Router + React Native + TypeScript app for iOS, Android and a web preview. A restrained shared-debt record for friends and family. Pairs with the independent `betweenus-api` repository.

Start with the [mobile documentation and issue map](docs/README.md). See [account deletion and privacy](docs/account-privacy.md), [OAuth consent and HTTPS hosting](docs/oauth-consent.md) and [reviewing expenses from chat](docs/chat-expenses.md) for current behavior, planned changes and acceptance checks.

Start a new local Codex session with the [session handoff](docs/SESSION_HANDOFF.md) and the [local-first instructions](AGENTS.md#local-first-workflow-10-december-2026).

## Spec-driven development

**The development issue is the canonical implementation specification.** For authorized publication, work moves from issue/spec → isolated issue branch/worktree → independent latest-head review → passing applicable CI → authorized merge. State the problem, desired behavior and useful examples, scope, numbered acceptance criteria (AC1, AC2, …), relevant constraints/contracts, verification and unresolved decisions before dependent implementation. Scale detail to risk: a small fix can be a few lines with one criterion and a check; unused sections can be omitted or marked not applicable.

Sol inspects the existing repository and resolves material ambiguity before the work that depends on it. Repository/source evidence constrains interpretation. Record non-blocking assumptions and continue independent work; do not silently invent product or data behavior. If scope or acceptance criteria materially change, update the issue before implementing the change. The local handoff or authorized PR maps each criterion to the change and actual verification evidence; Astra independently reviews the latest SHA against that issue and the applicable verification.

Astra files or reuses one GitHub issue per distinct bug in both workflows. When GitHub publication is authorized, the full lifecycle is report to Astra → Astra immediately files one issue per distinct bug (or links an exact duplicate) → delegates Sol to independently investigate/fix → Sol opens the linked PR → Astra reviews → Sol resolves comments → Astra re-reviews the latest head, approves and merges after passing CI and authorization. Filing records symptoms and expected behavior, not an unverified prescribed cause; optional missing details do not delay it. See the [seven-step bug lifecycle](AGENTS.md#bug-report-to-merge).

See [CONTRIBUTING.md](CONTRIBUTING.md) for the practical workflow, the [issue template](.github/ISSUE_TEMPLATE/change.md), [PR template](.github/pull_request_template.md), [AGENTS.md](AGENTS.md) and the [review playbook](.agents/skills/review-pr/SKILL.md). The [manual App publishing bridge](docs/session-publishing.md) posts completed session work without AI API execution or billing. Unattended dispatch/agent review is not configured; deployments remain manual.

## Run the account app

Use Node 24 LTS and run `npm ci`. Configure the public values in [.env.example](.env.example) in your own local environment, then restart Expo with `npm run web`, `npm run ios` or `npm run android`. The companion API must run with real Supabase authentication and migrations through 007. Use HTTPS except for local loopback development. Keep database credentials, service role keys, client secrets and SMTP settings off the device.

New and returning users enter an email, tap **Send code**, enter the numeric code and tap **Approve**. A saved session restores directly. Without API and authentication configuration the build shows an unavailable message. There is no demo, mode choice or offline fallback.

Native sessions persist through Expo SecureStore in Unicode-safe chunks of at most 1,800 UTF-8 bytes. A manifest commits only after every chunk is stored; old chunks are removed on replacement and sign-out. Sessions over the bounded storage capacity are rejected. Native refresh pauses in the background and resumes while active. Web sessions use browser localStorage (accessible to scripts on the same origin); use HTTPS and keep hosted dependencies and script injection tightly controlled. Sign-out is local to this device, immediately clears account views, and blocks stale refresh callbacks until a new explicit sign-in succeeds. In-flight debt responses cannot populate another account's screen.

### Supabase email setup

In Supabase Authentication, enable Email and allow new users. Edit the **Magic Link** email template to include the numeric `{{ .Token }}` variable, for example `Your BetweenUs sign-in code is {{ .Token }}`. Do not use only `{{ .ConfirmationURL }}`: this client expects a code, not a link. New-account confirmation emails should also include `{{ .Token }}`; keep the project's OTP length within the supported 6–10 numeric digits. Configure expiry and rate limits in Supabase. The UI shows wrong/expired code and rate-limit errors and supports resend or changing email.

Supabase's default mail service is restricted (often only authorized organization/team recipients and low rate limits). Configure a verified custom SMTP provider and sender for a real pilot, and check deliverability before inviting users. No test here sends real email. Public project URL and publishable key belong in Expo environment variables; the provider's SMTP credentials stay in Supabase.

## Design

Start with the [BetweenUs brandbook](docs/brand/README.md) for the logo, voice, theme colors, typography, controls, Liquid Glass and UI review checklist.

## Mobile navigation

- Home shows your ledger. The plus button creates a Personal debt. People, Spaces and Settings are account-specific. Settings holds currency, appearance and sign-out.
- Debt spaces track lending and borrowing. Recurring events can suggest a weekly date. Shared Expenses can contain several costs with different payers and splits. Payments retain correction history. Currency amounts are stored in integer minor units. The payer’s own share is excluded from receivables.
- **Shared requests** on Home opens the existing account requests, directory and shared space records. These balances remain separate from private bookkeeping. Use **Back to my ledger** to return. Saving someone in your private ledger never invites or grants that person access.
- Details and forms use the shared page stack. Going back restores the opening page. Choosing another tab discards the open form. The tab bar hides while typing.

## Data and upgrades

The API is the only durable store for account data. Migration 007 moves private people, spaces, memberships, events, splits, debts, payment history and exchange rates into relational PostgreSQL tables. The API still returns a version 5 ledger through `GET /v1/ledger`. A save sends one command and the last server revision to `POST /v1/ledger/commands`. Both account views use `/v1/currency-settings` for rates and main currency and `/v1/preferences` for appearance.

The app keeps drafts and loaded records in memory for the current account. Authenticated API requests bypass HTTP caching. The app applies a change after receiving a valid server response. There is no offline write queue. If a response is lost or another device edited the ledger, close the form, select **Reload records** on Home and check the saved records before retrying. Web writes require a secure origin or localhost for UUIDs.

Existing device-only ledgers and old appearance and mode preferences are ignored and untouched. **There is no import yet.** Keep the old app data and backups until you have verified an explicit migration. Uninstalling or clearing site storage can lose those old records. The old ledger storage adapter now lives only in test fixtures. The next native build removes the unused AsyncStorage dependency.

### People and contacts

Save a custom name with optional email and phone or choose a phone contact. A saved person includes the name, entry source (custom or contact) and any email and phone you save. Device contact IDs, photos and the address book are excluded. Changing someone’s name never rewrites historical split snapshots.

### Expense and event date pickers

The iOS development build uses the local `BetweenUsCalendar` module. Tapping the date opens a UIKit calendar over the form. Tapping any day, including the highlighted day, updates the draft and closes the calendar. Browsing months keeps it open. Tapping outside dismisses it. Dates are saved as local calendar strings (`YYYY-MM-DD`).

After adding or changing Swift code in `modules/betweenus-calendar`, rebuild locally with `npx expo run:ios`. Later JavaScript changes use Fast Refresh. In Expo Go, the calendar keeps month and year browsing separate from day selection. Tapping a day closes it, including the currently selected day. Android uses the system date dialog, and web uses the browser date input. The shared picker dependency is the Expo SDK 58 version of `@react-native-community/datetimepicker` (9.2.1).

Compatibility checks: `npx expo install --check @react-native-community/datetimepicker` passes. The full dependency check still reports the pre-existing React/React DOM19.3.1 versus Expo-expected19.3.0 warning; that unrelated baseline is not changed by this feature. Browser tests and native JS bundles are not physical iPhone/Android picker verification.

## Currencies and exchange rates

Choose a main currency and save exchange rates in **Settings**. All catalog currencies and manual pairs are enabled during the pilot. USD is the initial main currency. The original amounts on debts and vault events stay in their saved currency. A vault's events all use its currency, which can be changed before the first event. Repayments use the original currency.

Tap **Main currency** to open the full currency page. Search by name or code, then tap a row to save your choice. When adding an exchange rate, selecting a pair with a published reference fills the rate field. You can edit the value before saving.

Estimates use current saved rates. A direct quote or its reciprocal takes precedence over conversion via USD. Totals sum exact minor-unit conversions before rounding half away from zero. An incomplete total lists the currencies that need rates and displays a dash when none of the outstanding amounts can be converted. Confirmed shared debts and private account vault balances have separate totals.

The catalog uses active monetary entries with numeric minor units from the [SIX ISO 4217 List One](https://www.six-group.com/dam/download/financial-information/data-center/iso-currrency/lists/list-one.xml) published 17 September 2026. The editable peg suggestions were checked 28 November 2026 against the [Central Bank of the UAE](https://centralbank.ae/umbraco/Surface/Exchange/GetExchangeRateAllCurrency), [Qatar Central Bank](https://www.qcb.gov.qa/en/Pages/MonetaryPolicyTools.aspx), [Central Bank of Oman](https://cbo.gov.om/Pages/FixedPeg.aspx) and [Central Bank of Bahrain](https://www.cbb.gov.bh/wp-content/uploads/2025/03/Dec-2024.pdf). They are reference rates. Your bank may quote a different rate.

## MCP consent

Use the same Supabase project for mobile OTP and OAuth. The current web route `/oauth/consent` supports one registered client and its exact HTTPS callback. Approving a code signs you in. A separate consent page identifies the requesting app and asks to share account ID, email and balance totals. The app passes no mobile session to the client. See the [consent and hosting guide](docs/oauth-consent.md) and [API contract](https://github.com/betweenus-tech/betweenus-api/blob/main/docs/mcp.md).

## Verification

Run `npm test`, `npm run typecheck` and `npm run export`. For the mocked browser suite, build the sibling API with `npm run build` in its own checkout, run `npm run export:auth-test` here and serve `dist-auth` on loopback port 8082. Set `CHROMIUM_PATH` if needed. In another terminal run these commands.

```sh
AUTH_TEST_URL=http://127.0.0.1:8082 npm run test:auth-browser
AUTH_TEST_URL=http://127.0.0.1:8082 node scripts/ledger-smoke.cjs
```

The auth test intercepts email, OAuth and API requests. The ledger test connects the web UI to a local Fastify instance with an in-memory store and a fixed test identity. It checks failed writes, retry, reload, People and appearance. For the unavailable configuration check, serve an export built with no credentials on port 8093 and run `AUTH_RETURN_URL=http://127.0.0.1:8082 node scripts/auth-return-smoke.cjs`. Older mode-based browser fixtures are historical and do not target account-only builds.

### Release setup

Review [account deletion and privacy](docs/account-privacy.md) before a store submission. [eas.json](eas.json) contains development, internal preview and production profiles. Confirm the intended owner, project link, signing credentials and authorization before building. For an authorized setup, authenticate the Expo CLI, use `eas init` if the intended project still needs linking and configure the API URL, Supabase URL and Supabase publishable key in each EAS environment. An authorized internal Android preview uses `eas build --profile preview --platform android`. The web consent site also needs its [public registration](docs/oauth-consent.md#hosting-package). Native builds, hosting and store submission are separate owner actions.
