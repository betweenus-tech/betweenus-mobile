# Account deletion and privacy

[Mobile guide](README.md) · [Account deletion #98](https://github.com/betweenus-tech/betweenus-mobile/issues/98) · [Privacy link #99](https://github.com/betweenus-tech/betweenus-mobile/issues/99)

**Current state.** [Email sign-in](../src/auth-flow.ts) allows a new account. Both account views render [General settings](../src/settings/GeneralSettings.tsx) with a storage explanation and a separate sign-out action. Sign-out ends the local session. The current app lacks an account-deletion flow and a public policy link. Removing a person or archived space acts on ledger records only.

Apple describes in-app initiation of account deletion for apps offering account creation and a privacy link in both the app and store metadata. Check the current guidance before submission. [Account deletion guidance](https://developer.apple.com/support/offering-account-deletion-in-your-app/) · [App Review Guidelines 5.1.1](https://developer.apple.com/app-store/review/guidelines/#data-collection-and-storage)

## Data inventory for the policy owner

Use this checklist to prepare the policy and the deletion contract. Confirm the services, processing purposes and retention periods for the actual release. This document is internal guidance, not public policy text.

| Data | Current path | Check before release |
| --- | --- | --- |
| Email, user ID, sign-in and grants | [AuthGate](../src/AuthGate.tsx) uses Supabase Auth and email delivery. [Consent](oauth-consent.md) can expose account ID, email and grouped balances to a connected client. | Confirm the email provider and its logs, session invalidation across devices, granted clients, revocation, token expiry and previously shared data. |
| Session on the device | [Session adapter](../src/session-storage.ts) stores chunks in native SecureStore. [Web auth](../src/auth.ts) uses same-origin localStorage. The app keeps active records and editing drafts in memory. | Verify cleanup on sign-out and deletion, local failure handling and protection against a late response restoring another account’s view. Do not claim the device stores nothing. |
| People and selected contacts | [Phone picker](../src/people/phoneContacts.ts) reads the selected contact. [Person fields](../src/people/model.ts) include name, source and optional email and phone. The app does not upload the address book, photo or device contact ID. | Test denial, cancellation and manual entry. Include saved contact details and historical name snapshots in the deletion review. |
| Owner ledger | The API stores people, spaces, memberships, debts, dates, notes, events, shares, payment and correction history in [relational tables](https://github.com/betweenus-tech/betweenus-api/blob/main/migrations/007_relational_ledgers.sql). | Inventory owner rows, archived records and references. Confirm how rates, main currency and [appearance](../src/account-settings.ts) are removed. |
| Shared records | [Shared requests](../src/SharedHome.tsx) includes records involving counterparties. A person may also appear in another owner’s private bookkeeping. | Decide what happens to pending requests, invitations, open and settled debts, shared spaces, names, email references and the other party’s history. Preserve each account’s access boundaries. |
| Historical device data | Old device-only ledgers remain isolated. There is no automatic import or sync. | Explain the limit of server deletion. Do not read, merge or wipe retired local records in this flow. |
| Infrastructure and future features | The API, database, backups, web host, email delivery and service logs can have different operators and retention rules. [Chat proposals](chat-expenses.md) are planned. | Confirm the actual processors, access controls, retention, exceptions and deletion procedures. Revisit disclosures before enabling draft access. |

## Account deletion

**Planned under #98.** Before implementing destructive operations, the owner must record the approved treatment of each shared record category, unresolved obligations, retention reasons and duration, deletion timing and completion notice in the issue. Agree on identity verification, retry and completion semantics with the API team. There is no agreed endpoint here.

1. **AC1 — Entry and cancellation.** Make account deletion discoverable in signed-in Settings. Identify the active account and explain what is removed, what remains visible to others and when the operation finishes. Offer explicit confirmation and cancellation. Cancel or Back before confirmation must send no deletion request and leave the account usable.
2. **AC2 — Server authority.** Use a verified first-party owner session. Reject anonymous, delegated and cross-account requests. Coordinate identity, sessions, grants, private data, preferences and approved shared-record handling on the server. A retry after a timeout or partial failure must recover the same operation safely. Distinguish an accepted request from completion. Never report success solely because device credentials disappeared.
3. **AC3 — Evidence.** Use disposable owners A and B with private records, a shared debt, an invitation and separate sessions. Capture the expected post-deletion state from the approved decision before running the test. Verify the scenarios below against both owners and the policy under #99.

| Scenario | Expected observation |
| --- | --- |
| Cancel, expired session, wrong owner or MCP credential | No destructive action. A can recover or sign in again. B remains unaffected. |
| Duplicate tap, partial service failure or response lost after processing | No repeated destructive side effect. Show only verified progress and recover the authoritative result safely. |
| Completion | A loses account access according to the agreed session and grant rules. Clear its session and in-memory data. Verify the approved retention outcome, B’s unrelated records and access, and isolation of old device data. |
| Local cleanup fails or an old response arrives | Do not restore deleted data or show it after a different login. Report cleanup failure separately from server completion. |

Use disposable fixtures in an isolated environment. Automated development must never delete a live account.

## Privacy link

**Planned under #99.** The owner supplies an approved public HTTPS URL and disclosures. The live page and App Store Connect metadata remain unverified.

1. **AC1 — Access.** Expose a clearly labeled, accessible link from email sign-in before authentication and from **Settings → General → Storage & privacy** in both account views. Keep navigation recoverable after a failed open or return. Never pass account details, codes or tokens to the policy site.
2. **AC2 — Content.** Check the inventory above against the release. Review collection, purposes, service providers, consent and withdrawal, retention and deletion instructions. Align wording with #98. Describe only the delegated access actually available in that release.
3. **AC3 — Verification.** With fixtures, test logged-out and signed-in entry, keyboard and screen-reader access, light and dark themes, offline failure, retry and return. For the authorized release handoff, open the public URL in a clean browser without a session and compare it with the URL in App Store Connect. Record the URL, page revision, app build, disclosure review and any remaining mismatch. Publishing or submitting the app is a separate owner action.
