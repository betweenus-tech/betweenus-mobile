# OAuth consent on the web

[Mobile guide](README.md) · [API and token contract](https://github.com/betweenus-tech/betweenus-api/blob/main/docs/mcp.md) · [Draft permission](chat-expenses.md#draft-permission)

## Current flow

1. A registered client requests authorization through Supabase. The consent site belongs to BetweenUs. The return callback belongs to the client. The MCP resource belongs to the API. These three destinations serve different purposes.
2. The [Expo web route](../app/oauth/consent.tsx) accepts a single `authorization_id` of 8–256 letters, digits, underscores or hyphens. It rejects an embedded frame, native context or malformed ID. A valid-looking ID still needs server validation.
3. [AuthGate](../src/AuthGate.tsx) restores an account or verifies an email code. The page asks Supabase for that authorization. An ordinary request goes through [expectedAuthorization](../src/oauth.ts), which checks the ID, signed-in subject, configured client and exact redirect URI. The request must include `email` and may additionally include `openid`.
4. The user sees the requesting app, signed-in email and access to account ID, email and balance totals by currency. They can allow, deny or switch accounts. Allow and deny ask Supabase for the redirect. A prior grant can return a redirect immediately. The page checks HTTPS, credentials, fragment and registered origin plus path before navigating with the returned query intact.
5. The connector handles the OAuth response. The mobile session stays in the first-party client. The existing `get_balances` tool reads grouped totals. No expense details or writes are part of this grant.

**Limit today.** The build supports one public ID and callback. The immediate redirect path only receives a destination. Simply allowing any known callback in a two-provider build would lose the association between request and provider.

## Provider validation

**Planned under [#108](https://github.com/betweenus-tech/betweenus-mobile/issues/108).** Support ChatGPT alone, Claude alone or both. Preserve the existing single-client setup. Reconcile the public registration format with [API #33](https://github.com/betweenus-tech/betweenus-api/issues/33) and [owner registration #45](https://github.com/betweenus-tech/betweenus-api/issues/45) before choosing additional build inputs.

1. **AC1 — Validate the pair.** In synthetic tests, give provider A and B distinct IDs and callbacks. Accept A with A and B with B. Reject missing, duplicate, ambiguous or swapped pairs, an unknown client, an unrelated authorization ID, the wrong subject and incompatible scopes. Never accept a callback supplied by a query parameter.
2. **AC2 — Validate every exit.** Test allow, deny and repeat visits. Preserve returned OAuth query parameters such as state and the applicable success or error response. Reject an unexpected host, port or path, non-HTTPS URL, embedded credentials or fragment. When an immediate redirect cannot be tied to a trusted registration, show a safe error and stop.
3. **AC3 — Make the choice explicit.** Display the matched provider, account and read-only disclosure. An account change must invalidate the previous decision context. Check expired requests, delayed responses, switching users, duplicate taps and restart from the originating client. The app must never choose Allow for the user.

Extend [auth tests](../test/auth.test.ts) and the [browser checks](../scripts/auth-smoke.cjs) with synthetic providers. Run [verification](../README.md#verification) including type checking and web export. Do not use a real inbox or live account for automated checks.

## Hosting package

**Planned under [#109](https://github.com/betweenus-tech/betweenus-mobile/issues/109).** These are requirements for a portable hosting artifact and its tests. The current [export script](../scripts/export.cjs) produces static web assets. It does not configure a hosting service.

| Public build input today | Purpose |
| --- | --- |
| `EXPO_PUBLIC_API_URL` | API origin used for account requests. Use approved HTTPS for hosted builds. |
| `EXPO_PUBLIC_SUPABASE_URL` | Public HTTPS URL of the same project used by the API |
| `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Project publishable key |
| `EXPO_PUBLIC_MCP_CLIENT_ID` | Public ID for the existing single registration |
| `EXPO_PUBLIC_MCP_REDIRECT_URI` | Exact registered HTTPS callback without query or fragment |

The export embeds public configuration. Never supply a client secret, private key, SMTP credential, database URL or service-role credential. Provider callbacks and hosting origins must come from the reviewed registration and release plan.

1. **AC1 — Serve the route.** From a clean checkout with synthetic public inputs, run `npm ci` and `npm run export`. Serve `dist` at the origin root. Internally map `/oauth/consent` to `/oauth/consent.html` while retaining the browser URL and query. Test a direct visit and hard reload with `/oauth/consent?authorization_id=fixture_123`. Mock authorization details and email code verification. Confirm the consent page loads with its scripts, fonts and images. Missing, malformed and expired requests must recover safely without a client redirect.
2. **AC2 — Protect responses.** Require `Content-Security-Policy: frame-ancestors 'none'`, `Referrer-Policy: no-referrer` and `Cache-Control: no-store` on sensitive responses. Check the actual served page and error paths. Check browser requests, generated artifacts, analytics, host access logs, proxy and CDN settings for request values. Suppress or redact sensitive queries at collection. Document any operator control needed before launch.
3. **AC3 — Prove repeatability.** Test the production export behind the intended routing rules at phone width. Confirm the headers with a direct GET, successful asset requests, sign-in return and safe failure. Keep the independent `npm run export:pages` path working with [its base URL](../app.config.js). Test each export separately because both write to `dist`. Preserve native sign-in. Record build inputs by name, hosting rules, test results and a previous known-good release for rollback.

### What the current tests prove

The [mock export](../scripts/export-auth-test.cjs) writes `dist-auth`. Follow the [local browser setup](../CONTRIBUTING.md#verification). The current browser test intercepts the consent path and supplies the HTML itself. It tests consent interactions, including allow and deny, but cannot establish host routing or response headers. For #109, exercise the actual server without that interception. Keep auth and API calls mocked.

For a local routing fixture with its origin in `CONSENT_ORIGIN`, inspect the first response without following redirects. Use a synthetic ID only. A successful status alone could still be the wrong HTML page.

```sh
curl --silent --show-error --dump-header - --output /dev/null \
  "${CONSENT_ORIGIN:?Set the local test origin}/oauth/consent?authorization_id=fixture_123"
```

## Owner release

**Manual, pending [#112](https://github.com/betweenus-tech/betweenus-mobile/issues/112).** Start only with separate authorization after #108, #109 and [API #45](https://github.com/betweenus-tech/betweenus-api/issues/45). This release targets the consent website. Keep the existing Cloud Run API in place.

1. **AC1 — Prepare.** Confirm control of the HTTPS origin, reviewed revision, cost and free-tier limits, correct public registrations, previous hosting revision and prior Supabase settings. Check the hosting provider’s routing, logging and rollback controls. Keep the prior artifact available.
2. **AC2 — Verify before switching.** Deploy the reviewed artifact to the approved host. Repeat the routing and header checks above and the relevant [preflight from API #36](https://github.com/betweenus-tech/betweenus-api/issues/36). On a real phone, test direct entry, hard refresh, assets, keyboard and safe invalid-request handling. Check log redaction with a synthetic marker. Never place live request URLs in reports.
3. **AC3 — Connect.** Verify the Supabase Site URL and set the authorization path to `/oauth/consent` so the combined URL resolves to the approved site. Check the effect of any site URL change on existing sign-in flows. Follow [Supabase’s authorization path guide](https://supabase.com/docs/guides/auth/oauth-server/getting-started). Verify normal mobile email sign-in with an authorized test account. Hand off the public consent URL without its query, release revision, device and sanitized results to [API #46](https://github.com/betweenus-tech/betweenus-api/issues/46).

**If a check fails**, pause activation, restore any changed site and authorization path settings and redeploy the previous known-good artifact. Recheck direct entry, invalid requests and ordinary sign-in. For a first deployment with no working predecessor, leave the new integration inactive. Coordinate token-hook or API changes separately with the API owner.
