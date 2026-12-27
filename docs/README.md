# BetweenUs mobile documentation

For local setup, start with [Run the account app](../README.md#run-the-account-app). For the full ChatGPT and Claude rollout sequence, see the [API documentation](https://github.com/betweenus-tech/betweenus-api/blob/main/docs/README.md). With both repositories checked out, the companion file is `../betweenus-api/docs/README.md` from the mobile repository root.

This guide describes mobile revision `e45ef27` and the open work on 27 December 2026. It records what the code supports. Only deployment evidence can establish what is live. The linked GitHub issues remain the source of truth for scope, dependencies and completion.

## What works today

- **Sign in** with an email code or restore a session. The [entry point](../app/index.tsx) mounts the account view by identity. [AuthGate](../src/AuthGate.tsx) handles first-party sign-in, refresh and local sign-out. The app has no offline mode. The `src/offline` directory contains code reused by the signed-in ledger.
- **Record personal and group costs** in the private ledger. Home, People, Spaces and Settings use [LedgerHome](../src/offline/LedgerHome.tsx). A Shared Expenses space can hold multiple costs with different payers. Adding a person here grants them no access. [Shared requests](../src/SharedHome.tsx) opens a separate view of requests, invitations and shared records. Keep these balance categories separate.
- **Save through the API.** The [ledger client](../src/ledger-api.ts) loads a version 5 snapshot and revision via `GET /v1/ledger`. It sends one command with that revision via `POST /v1/ledger/commands` and validates the returned snapshot and incremented revision. [Currency settings and appearance](../src/account-settings.ts) use GET and PUT at `/v1/currency-settings` and `/v1/preferences`. See [storage and recovery](../README.md#data-and-upgrades) for stale writes and old device data.
- **Authorize balance reads** in a browser. The [web consent route](../app/oauth/consent.tsx) supports a single configured registration. Authorizing a connector, signing into BetweenUs and approving an expense are distinct actions. Two-provider support, draft permissions and phone review are planned.

## Open work

Each row links to a specification and its verification guide. Rows with API dependencies refer to the [companion issue tracker](https://github.com/betweenus-tech/betweenus-api/issues). Owner operations require separate authorization.

| Mobile issue | Guide | Direct dependencies or owner decision |
| --- | --- | --- |
| [#98](https://github.com/betweenus-tech/betweenus-mobile/issues/98) | [Delete an account](account-privacy.md#account-deletion) | Owner decides shared history, obligations, retention and timing before destructive work. Coordinate with API. |
| [#99](https://github.com/betweenus-tech/betweenus-mobile/issues/99) | [Publish the privacy link in the app](account-privacy.md#privacy-link) | Owner confirms public policy URL and disclosures. Align with #98. |
| [#108](https://github.com/betweenus-tech/betweenus-mobile/issues/108) | [Bind requests to providers](oauth-consent.md#provider-validation) | No prerequisites |
| [#109](https://github.com/betweenus-tech/betweenus-mobile/issues/109) | [Package and test the consent site](oauth-consent.md#hosting-package) | No prerequisites |
| [#110](https://github.com/betweenus-tech/betweenus-mobile/issues/110) | [Get permission to propose expenses](chat-expenses.md#draft-permission) | Mobile #108 and API [#41](https://github.com/betweenus-tech/betweenus-api/issues/41) |
| [#111](https://github.com/betweenus-tech/betweenus-mobile/issues/111) | [Review a proposal on a phone](chat-expenses.md#phone-review) | Mobile #109 and API [#43](https://github.com/betweenus-tech/betweenus-api/issues/43), [#44](https://github.com/betweenus-tech/betweenus-api/issues/44) |
| [#112](https://github.com/betweenus-tech/betweenus-mobile/issues/112) | [Release the consent site](oauth-consent.md#owner-release) | Owner only, after mobile #108, #109 and API [#45](https://github.com/betweenus-tech/betweenus-api/issues/45) |

## Working agreements

- Follow the [brandbook](brand/README.md), [navigation patterns](../.agents/skills/mobile-navigation/SKILL.md) and [accessibility checklist](brand/README.md#ui-review-checklist). The navigation guide’s references to a mode chooser and separate offline navigation predate account-only sign-in. Scope navigation to the signed-in identity. Keep the presenting screen mounted for Back within a flow. Treat an incoming HTTPS request as a fresh entry that must authenticate independently.
- Run the [relevant checks](../README.md#verification) with synthetic data. Record each acceptance criterion, revision, platform and viewport, expected and actual result, and remaining gaps. Distinguish browser evidence, simulator checks and physical phones. Keep secrets, real records, authorization IDs and full redirect URLs out of reports.
- Follow [contribution and review](../CONTRIBUTING.md) and the [publishing bridge](session-publishing.md). Update the affected guide with the implementation, including any new configuration, tests and recovery steps. Refresh this map when dependencies change. Preserve [dated handoffs](SESSION_HANDOFF.md) and [early UX research](mobile-ux-research.md) as historical context.
