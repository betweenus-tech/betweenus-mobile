# BetweenUs mobile session handoff

Snapshot from 10 December 2026. Verify the checkout and current issue before picking up work.

## Resume on your Mac

1. Open the existing `betweenus-mobile` checkout in Codex. Run `git status --short --branch` and `git log -1 --oneline` to identify the branch, revision and local changes. In a clean checkout on `main`, use `git pull --ff-only origin main` to get the published handoff. If you have edits or a different branch, preserve them and inspect the incoming changes before integrating. Keep ignored local environment files and never share their contents in a handoff.
2. Read [AGENTS.md](../AGENTS.md), the active GitHub issue and the [contributor guide](../CONTRIBUTING.md). Root `AGENTS.md` is Codex's repository instructions file, analogous to Claude Code's `CLAUDE.md`. Reusable Codex playbooks live at `.agents/skills/<name>/SKILL.md`. Use the [review-pr skill](../.agents/skills/review-pr/SKILL.md) in local mode, or open that file directly when discovery is unavailable.
3. Agree on acceptance criteria and which checkout will run Expo. Sol implements, Astra independently reviews the exact local diff/revision, and the owner verifies the app. Roles must be available in the current session. Report an unavailable Sol or reviewer explicitly. If work is isolated in a worktree, start Expo **from that worktree** to see those changes. Preserve the owner's running checkout and dirty files.
4. Keep development, local verification and review on the Mac by default. The handoff publication was authorized for this task. Future GitHub pushes, PRs, published reviews, merges, Pages updates, deployments and EAS builds each need current authorization.

## Run and verify

Use Node 24 LTS (24.3.0 or later within 24.x). Install Xcode and an iOS Simulator runtime for simulator testing. From the checkout containing the changes:

```sh
npm ci
npx expo start
```

Press **i** in Expo's terminal to open the iOS Simulator. For a physical iPhone, use an Expo Go version compatible with the project's SDK when supported, and open the dev server using the QR code. Start in **Use offline — free** to try the device-only ledger without API or auth configuration. For account mode, use the [README setup](../README.md#authentication-and-release-boundary) and the existing private local settings. On a phone, use a reachable authenticated HTTPS API. Restart Expo after changing its environment. Use the [contributor checks](../CONTRIBUTING.md#verification) for affected behavior and record the platform and limits of each result.

## State at handoff

- Verified mobile `main` baseline `b37a9f98d0df3f3ce654bdbc71980262f2482d78` includes the bottom safe-area fix ([issue 49](https://github.com/betweenus-tech/betweenus-mobile/issues/49), [PR 50](https://github.com/betweenus-tech/betweenus-mobile/pull/50)). Physical iPhone verification remains open. Check that the tab bar reaches below the home indicator and its controls remain tappable. Browser and synthetic safe-area evidence cover the web layout.
- The Expo Router/React Native app has separate device-only and signed-in ledgers. The [ledger UX decision](https://github.com/betweenus-tech/betweenus-mobile/pull/41), [Home, People and debt redesign](https://github.com/betweenus-tech/betweenus-mobile/pull/45) and [Vaults, events and Settings redesign](https://github.com/betweenus-tech/betweenus-mobile/pull/48) are merged. Keep offline/account private-ledger feature parity and preserve separation of their data. Pilot [multi-currency support](https://github.com/betweenus-tech/betweenus-mobile/pull/36) enables all catalog currencies in both modes. Account currency features need the compatible [API update](https://github.com/betweenus-tech/betweenus-api/pull/21) and migration.
- At the snapshot, remote `gh-pages` was `52edc655bc2cb1cf0da3a22e5141cc38bf31d8b7`, a manual Expo web export from mobile `main` at `6e3ea90` before the tab-bar fix. Pushing to `main` does not publish a fresh preview. See [Pages publication](../README.md#phone-preview-on-github-pages).
