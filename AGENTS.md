# BetweenUs engineering standards

## Local-first workflow (10 December 2026)

Read the dated [session handoff](docs/SESSION_HANDOFF.md) when starting or resuming work. The owner's local checkout is the default development and verification environment. This section governs the remote publishing procedures below and in the contributor docs.

- Keep GitHub issue/spec intake and numbered acceptance criteria. For each distinct bug, Astra files an issue or links an exact duplicate before delegating investigation. Record the symptoms and expected behavior. If GitHub is unavailable, save a pending issue draft locally and report the missing intake step. The GitHub issue remains canonical. Record material scope changes there before dependent implementation.
- Sol implements and Astra independently reviews. Check the actual checkout, branch, head and dirty files first. Keep one writer per workspace, preserve the owner's changes and private environment, and agree which checkout will run the app. If Sol or an independent reviewer is unavailable, report the missing role and label any author checks as self-checks.
- Use the [review skill](.agents/skills/review-pr/SKILL.md) in local mode. Record the reviewed base and revision or snapshot, acceptance evidence, and remaining gaps. The owner can inspect and test working changes without a PR or remote CI.
- A push, PR, published review, merge, Pages update, deployment or EAS build requires fresh task authorization. The authorized December handoff publication applies only to these documentation changes. Once publication is authorized, apply the existing remote workflow and latest-head review and CI gates to the authorized steps.

## GitHub Apps and the publishing bridge

- At session startup, read the [publishing guide](docs/session-publishing.md) and [session bridge workflow](.github/workflows/session-bridge.yml). Reading them applies to local work too. Dispatch requires task authorization and maintainer access.
- Sol implements and Astra independently reviews in the session. The GitHub Apps `robmkr-agent-worker` (Worker) and `robmkr-agent-reviewer` (Reviewer) publish completed session work. They neither select issues nor execute agents.
- For authorized publication, confirm the current repository, workflow inputs and full head SHA. Dispatch the workflow from the trusted default branch. Use Worker `create-pr` with the pushed issue branch and its exact SHA. Use Reviewer `review` with the actual independent review, current PR head SHA and verdict. Publish `APPROVE` only after the required CI succeeds on that SHA.
- Check the workflow result and the PR or review on GitHub. Verify the posting App, the PR head or reviewed commit, and the review verdict where applicable. If the head changes, verify the new revision and repeat the relevant review and CI gates.
- App private keys stay in GitHub Actions secrets. The local session needs authorized GitHub access to dispatch, with no local PEM or client secret. If access or the bridge is unavailable, report the specific blocker and keep completed work local. Do not bypass a denied dispatch or substitute another account for the bot.

## Ownership and delivery

- Sol implements code and tests. Astra manages scope and independently reviews the final change. Never self-approve; author and reviewer must be distinct agents or people.
- Start from the applicable issue/spec. For authorized publication, use an isolated feature branch/worktree from current `origin/main` and open a PR linking the issue. Do not push implementation directly to `main`.
- One writer per workspace. Parallel work needs explicit, non-overlapping file ownership and separate workspaces; do not switch another worker's branch or commit their unfinished files. Review published work from a clean checkout of the PR's latest head SHA.
- Keep changes focused. Prefer small, clear functions and existing Expo/React Native patterns. Add abstractions only for a demonstrated need. Fix the underlying cause without unrelated cleanup or speculative features.
- Before merge: independent review of the latest SHA, resolved blocking findings, and passing applicable CI on that SHA. New commits invalidate the previous review. These are team gates; do not claim GitHub branch protection enforces them unless verified.

## Bug report to merge

Issue intake applies to local and published work, including distinct bugs discovered during implementation or review. Follow the local review rules above by default. The full seven-step workflow below covers authorized publication:

1. The owner reports the bug to Astra; development/review discoveries are also brought to Astra.
2. Astra immediately opens one issue per distinct bug **before handing off investigation or implementation**. Link an existing exact duplicate instead of opening another. Record observed symptoms, available reproduction steps, expected/actual behavior, platform/context and acceptance criteria. Mark unknown facts as unknown; optional missing details must not delay filing. Astra must not prescribe an unverified root cause or implementation.
3. Astra delegates the issue to Sol in the session. Sol independently investigates the cause and implements the fix in an isolated issue branch/worktree. This is session delegation, not assignment to a presumed Sol GitHub account or an autonomous runner.
4. Sol opens the linked PR through the existing Worker publishing bridge, with evidence against the issue criteria.
5. Astra independently reviews the current PR head, behavior and evidence; Astra does not silently implement fixes while reviewing.
6. Sol resolves review comments and updates the PR. Any newly discovered distinct bug is first filed or linked by Astra as in step 2, then delegated before its investigation/fix; a correction for the already-tracked bug uses that existing issue.
7. Astra re-reviews the latest head, approves and merges only after blocking findings are resolved, applicable CI passes on that head and merge is authorized. New commits require another review; approval of an older head is insufficient.

## Specification before dependent implementation

- Read the current issue specification and inspect the relevant existing code, tests and contracts before planning a change. Repository/source evidence constrains interpretation of the issue; call out conflicts rather than silently changing the requested outcome.
- Keep the issue proportionate: problem, desired behavior/examples, scope and exclusions, numbered criteria (AC1, AC2, …), relevant constraints/contracts/data impact, verification and unresolved decisions. A simple fix needs only concise applicable details, not a full design document or every template section.
- Clarify material ambiguity before implementation that depends on it, especially money, navigation/state, identity, offline/network and saved-data behavior. Record non-blocking assumptions and continue independent work. Separate blocking decisions from optional preferences.
- Record material changes to scope, behavior or acceptance criteria in the canonical issue before implementing them. Keep useful rationale there; do not let a chat plan or PR silently replace the agreed specification.
- Map implementation and focused verification to the issue criteria in the local handoff or authorized PR. Astra reviews those criteria, evidence and remaining limitations against the revision under review; a passing test suite alone does not establish the requested behavior.

## Mobile product quality

- Before changing user-facing UI or copy, read the [BetweenUs brandbook](docs/brand/README.md) and the relevant chapters. Reuse named theme colors, shared controls and Liquid Glass behavior. Keep the original interlocking links. Update the guide alongside intentional design changes and apply the [UI review checklist](docs/brand/README.md#ui-review-checklist) during implementation and review.

- Design for iOS and Android first. Respect safe areas, keyboard avoidance, small screens, scrolling and Android back behavior. Primary sections use labelled bottom tabs. For drill-down details, create/edit forms and full-page selectors, use the shared `StackPage` and keep the presenting screen mounted. Back must restore its scroll position, selections, expanded sections and drafts. Read the [mobile navigation skill](.agents/skills/mobile-navigation/SKILL.md) when adding or changing navigation.
- Keep tab selection animation in `MobileShell`. The glass indicator stretches toward the selected tab and settles around it. With Reduce Motion enabled, place it directly on the selected tab.
- Use the shared `WizardProgress` component on every multi-step form. Show one segment per step and the current step name. Expose the numeric step count to screen readers.
- Make controls accessible: useful labels and roles, visible focus, readable contrast, adequate touch targets, and clear loading, empty, validation and recovery states. Check screen-reader and text-size behavior when changing the relevant UI.
- Keep domain rules outside rendering. Use integer currency minor units, validate input at boundaries, preserve deterministic split remainders, and exclude the payer's own share from receivables. Prevent overpayment and retain correction history.
- Account-only from issue #100. Start with verified email OTP or restore a session. Use authenticated API commands for personal records and keep OAuth delegation separate from mobile sessions. Never upload or mix device-only records without an explicit user-authorized flow. Do not add pretend payment, notification or subscription success states.

## Data, dependencies and security

- Treat saved records as user data. Preserve schema/version compatibility or provide a tested, non-destructive migration. Never replace unreadable data silently. Publish changes only after durable writes succeed; test failure/retry and stale-request/account-switch paths when affected.
- Keep retired device records isolated from all accounts. Use the established SecureStore session adapter on native and document browser storage limits. Never commit `.env`, service-role keys, database credentials, tokens or private user records.
- Match native dependencies to the installed Expo SDK; check compatibility for dependency/native configuration changes. Explain upgrade and migration effects. Do not change dependencies merely to complete a documentation task.
- Use HTTPS for hosted APIs. UI checks do not replace API authorization. Real email, external writes, EAS builds and releases need authorization in the task; mocked tests must not contact production services.

## Evidence and handoff

- Run focused tests for the changed behavior, including meaningful failure cases. Do not add tests that merely repeat implementation details. CI currently runs `npm test`, `npm run typecheck`, `npm run export` and secret-free publishing bridge tests; see [CONTRIBUTING.md](CONTRIBUTING.md) for setup and scoped smoke checks.
- Report commands, results and material gaps accurately. A web export or browser smoke is not native-device evidence. For mobile UI changes, record viewport and platform tested, and flag real-device verification still needed.
- Use [.agents/skills/review-pr/SKILL.md](.agents/skills/review-pr/SKILL.md) for independent review. Read it explicitly if skill auto-discovery is unavailable. PRs should explain behavior, why it changes, validation, and data/platform risks.
- Unattended issue dispatch and automatic agent execution/review are not configured. The [manual publishing bridge](docs/session-publishing.md) can publish already-completed session work through App identities; it does not run agents or establish independent review. CI runs checks, not agent dispatch. Merges, deployments and EAS builds remain separate authorized manual steps.
