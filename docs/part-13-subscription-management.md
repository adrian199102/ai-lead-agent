# Part 13 — Subscription management and monetization

Status: development foundation; Paddle selected by operator on 2026-12-21. No live provider account, API credentials, products, prices, charges, trial grants, production change or customer activation created.

## Proposed launch policy (prices and quotas subject to operator validation)

- Workspace trial: 14 days, no payment method required, initiated on the server after verified owner onboarding; one trial per verified owner identity, not an unlimited trial per newly created workspace. Store UTC start/end; do not refresh after sign-out, retry or workspace recreation. Anti-abuse and invite controls required.
- Proposed 100 AI conversations, with explicit definition of distinct admitted session plus actual model/token spend ceiling; protect all cost-bearing entry points (website chat and direct lead/API extraction) against quota sharing/bypass. Existing ICE per-session limits remain unchanged. Do not grant trial or paid access based on client state.
- Expired trial or exhausted quota: stop billable work; preserve authorized read-only access subject to retention rules. Do not silently charge.
- Paid plans: operator must approve final currency, price, billing period, included workspace/agent limits and usage based on cost. Initial figures are estimates, not live prices. No additional LLM.
- Payment provider: Paddle Billing, hosted checkout, sandbox first. Merchant onboarding and domain verification pending; no card data stored in app. Paddle subscription trialing is distinct from our application-owned no-card trial.

## Implementation stages

| ID | Scope | State |
|---|---|---|
| SUB-001 | Private subscription plan/entitlement persistence, verified owner admission | Design pending SQL |
| SUB-002 | 14-day durable trial and claimant uniqueness | Development migration applied; UI and admission integration pending |
| SUB-003 | Atomic per-workspace usage admission, no duplicate debit, fail closed | Pure decision helper only |
| SUB-004 | Backend Paddle sandbox checkout with server-created transaction and allowed price IDs | Pending |
| SUB-005 | Raw-body signature primitive and unit checks; webhook persistence | Signature primitive implemented; endpoint and persistence pending |
| SUB-006 | Verified completed checkout and subscription linkage | Pending |
| SUB-007 | Renewal period and idempotent event state transitions | Pending |
| SUB-008 | Delinquency, expiry, paused/canceled, retry and recovery | Pure helper only |
| SUB-009 | Billing UI and customer portal, owner-only access | Pending |
| SUB-010 | Revenue reporting, reconciliation, alerting, launch gate | Pending |

## Billing security contract

- App-owned private schema stores plans, entitlements, usage reservations and event ledger, denies anonymous/authenticated writes. Billing management uses verified active session, workspace owner authorization and locked membership; server owns plan mapping. No QA bypass in production. Never grant paid access from client redirects, URL, browser callbacks or client-specified custom_data alone.
- Checkout attempts are server-owned, scoped to a workspace and verified owner. Create transaction on backend using an allowlisted Paddle price and correlation reference; record expected transaction/customer linkage. One active subscription per agreed billing account; provider IDs unique. Treat signed webhook identifiers as provider assertions, not tenant authorization. Reconcile against a server-created checkout or already-bound subscription and verified paid period before granting access. Reject unknown prices, quantity/currency mismatches, duplicate or mismatched bindings.
- Verify exact raw bytes and Paddle-Signature with destination secret before parsing; enforce bounded request size and timestamp tolerance. Store unique event_id and occurred_at; process updates under subscription lock transaction, duplicate no-op, out-of-order events cannot revive stale entitlement. Resolve equal timestamps or uncertain state through authoritative provider API without granting access. Verify successful payment and recurring price; subscription.created alone is not confirmation of payment. Handle active/past_due/paused/canceled and renewal; application trial is separate. On failure deny new billable actions, allow permitted existing read access.
- `src/services/paddleWebhookSignature.js` and `src/services/billingEntitlement.js` are dependency-free pure primitives with Node tests; they are NOT wired into the application, have no live billing effects, and do not replace atomic reservation, webhook deduplication or tenant authorization.
- Existing costly entry points in server.js: website-chat conversation orchestration, /v1/leads/qualify and authorized inbound message route. Enforce atomic quota checks before model work at authoritative database reservation paths, not UI-only middleware. Preserve idempotent replays and existing ICE admission. Keep dev QA unchanged until isolated preview rollout.
- Paddle credentials server-side, environment-scoped separate sandbox/live, no secret in git or NEXT_PUBLIC variables; checkout client token is public only in its intended environment. Signed webhook endpoint disabled until sandbox flow validated. Never copy QA accounts or provider IDs to prod.
- Official references: https://developer.paddle.com/webhooks/about/signature-verification/ ; https://developer.paddle.com/webhooks/subscriptions/subscription-created/ ; https://developer.paddle.com/webhooks/subscriptions/subscription-activated/ ; https://developer.paddle.com/webhooks/subscriptions/subscription-past-due/ .

## Deployment gates

Controlled non-billing pilot safety gates remain from release-gates.md. Before paid/public launch: verify sandbox start/expire trial, quota atomicity, tenant isolation, checkout amount/currency, invalid signatures, replay/out-of-order webhook, payment success/failure, renewal/cancellation, customer portal and refund/chargeback dispositions. Then review and approve hosted migrations; configure live Paddle only with operator approval. No production traffic activated.

## Sandbox setup checkpoint — 2026-12-21

- Operator created sandbox Starter monthly product/price ($29 USD, quantity 1, no Paddle trial); not approved live pricing. Preview Vercel API key (Secret) and frontend client token configured. Three missing non-secret configuration keys created for feature-branch Preview only; verified all five keys present. No values of credentials read or printed.
- `paddleSandboxCatalog.js` implements read-only catalog validation against Paddle Sandbox API, requiring sandbox key, preview on Vercel, verified price/product active, exact base price, monthly interval, no provider trial, quantity 1, no overrides. Tested with mocked responses; actual key/price verification from hosted runtime still pending. No write/payment endpoint exists.
- `supabase/drafts/part13_trial_foundation.sql` is an unapplied candidate: private RLS-denied owner claims and workspace trial periods, confirmed owner/active session only, exactly 336 hours, retry stable, unique owner claim, foreign tenant/revoked session denied. No backfill and no automatic trial start in deployed app. Billing entitlement usage reservation, webhook state, checkout and UI remain pending; one trial per auth user ID does not prevent abuse across newly registered identities. Enforce onboarding and aggregate cost limits before activation.
- Dedicated disposable PostgreSQL 17 CI replays verified production schema then tests candidate trial RPC. Never apply test data or stubs to hosted DB. Explicit approval required before hosted migration.

## Hosted development trial foundation — 2026-12-21

- Operator authorized development-only application by directing continuation after the explicit approval request. Applied pinned candidate from commit `f13743dcb05fbe39d9590b0d1a60a870748d2e24` to development project `rrpglnllrdvculbslxnn` only. Hosted migration version `20261221113826`, name `part13_trial_foundation`. Exact SQL retained at `supabase/migrations/20261221113826_part13_trial_foundation.sql`; historical 40-file production bootstrap manifest remains unchanged. No production migration authorized.
- All three workflows on pinned candidate passed (Node, frontend, disposable trial rehearsal). Hosted verification: two private RLS-enabled tables; no direct grants to anon/authenticated/service_role; RPC executable by authenticated only of these roles; zero claims and entitlements; existing counts unchanged (7 workspaces, 9 memberships, 6 auth users). No existing user trial backfill or test identity creation. Hosted security advisor reported no ERROR; expected private RLS no-policy INFO and authenticated SECURITY DEFINER RPC WARN require review before production. The SQL deliberately checks session, email confirmation, workspace ownership and locked rows before granting a trial.
- Checkout, webhook handling, atomic usage/cost admission, UI and real sandbox API check are not yet integrated. Trial RPC is callable by authenticated owners in development but there is no automatic enrollment or model access change. Production and real payments remain disabled.

## Sandbox checkout and notification inbox candidate — 2026-12-21

- Added owner-authenticated Preview-only read-only catalog route. Checkout route and raw-byte webhook endpoint require explicit independent Preview flags `PADDLE_SANDBOX_CHECKOUT_ENABLED` and `PADDLE_SANDBOX_WEBHOOK_ENABLED`; both default off. Webhook also requires `PADDLE_SANDBOX_WEBHOOK_SECRET`. Do not configure flags until candidate SQL passes rehearsal and is approved for development. No live requests or payment activation in this batch.
- Candidate database creates one durable checkout attempt per workspace; verified owner + active session, private RLS/no direct grants, service-role RPC only. Server validates catalog, creates one automatic sandbox transaction with one allowlisted price and opaque attempt reference, binds provider ID before returning. No customer email or card data sent by backend. Ambiguous POST or bind failure blocks retry until manual reconciliation; no automatic double-creation or overwrite. This deliberately limits sandbox to one checkout per workspace pending cancellation/reconciliation flow.
- Signed webhook inbox records minimal event ID/type/occurred_at/object ID; retries deduplicate, collisions fail closed. No raw customer payload retained; no entitlement activation or event ordering logic yet. Authoritative provider fetch, transaction/customer/subscription linkage, paid period reconciliation and usage enforcement remain mandatory before activation. Vercel raw body transport still needs real sandbox verification.
- Trial limits are not enforced by this change; the proposed 100 conversations plus actual model spend ceiling needs atomic integration with existing reservation functions (including extraction and ICE). Existing QA and production paths unchanged.

## Hosted sandbox checkout and event inbox — 2026-12-21

- Operator directed continuation following explicit development-only migration approval request. Applied exact candidate from `872f680fe7028ad9d9698db1a5df3db66b7f4556` to development project `rrpglnllrdvculbslxnn`. Hosted migration version `20261221114534`, name `part13_sandbox_checkout_events`. All candidate CI workflows passed. Retain exact SQL in migrations; original 40-file production bootstrap manifest unchanged.
- Verified empty new tables (0 attempts, 0 events, 0 trials), 7 existing workspaces, 9 memberships, 6 users unchanged. Both new private tables RLS enabled, no direct grants to anon/authenticated/service_role, three RPCs service-role only. No security advisor ERROR; expected private RLS/no-policy INFO. No production DB change.
- Backend Preview deployment ready. Branch alias `ai-lead-agent-api-git-feature-secure-0dfa22-adriangraven02-9841.vercel.app`. Vercel authentication/password deployment protection enabled; direct provider callback needs a deliberately scoped access method. Do not disable protection or generate/share project-wide bypass without operator approval. Sandbox checkout and webhook flags remain unset; no webhook secret configured. No actual Paddle transaction, checkout, entitlement or webhook delivery tested.

## Dedicated sandbox webhook receiver — 2026-12-21

- Operator approved dedicated development Supabase Edge Function to avoid Vercel deployment protection bypass. Source: `supabase/functions/paddle-sandbox-webhook/index.ts` and `handler.mjs`. Deploy only to `rrpglnllrdvculbslxnn` with function name `paddle-sandbox-webhook` and `verify_jwt=false` (Paddle uses its own signature instead). Hard-coded development project URL guard prevents writes from a different project. No other function or project configuration is changed.
- It rejects unsigned, stale, tampered, oversized and malformed messages; uses Web Crypto to verify exact bytes before parsing; only calls service-role event inbox after signature validation. No raw payload, secrets or PII logged. Required signing secret `PADDLE_SANDBOX_WEBHOOK_SECRET` must be copied directly from sandbox notification destination to development Edge Function Secrets; absent secret fails closed. No checkout flag or paid activation. Local portable handler tests cover signature verification, dedup response, invalid requests and storage failure.
- Intended endpoint: https://rrpglnllrdvculbslxnn.supabase.co/functions/v1/paddle-sandbox-webhook . Paddle sandbox dashboard Events > Notifications > New destination, URL, selected transaction/subscription/adjustment events; use simulation and platform events. Validate actual signed notifications and ledger before enabling checkout. Keep Vercel webhook flag off to avoid redundant notification surface. The inbox cannot grant entitlements; reconciliation and usage enforcement outstanding.

## SUB-UAT-001 defect — 2026-12-21

Paddle delivery returned HTTP 400; hosted logs confirmed request and zero platform events. Operator supplied simulator envelope showing `ntfsimevt_` event ID and `ntfsimntf_` notification ID rather than ordinary `evt_` ID. The previous strict format rejected legitimate signed simulation traffic. Corrected candidate validates prefixes after raw-byte HMAC check and writes simulator receipts only to a separate private RLS-protected ledger via service-role RPC; platform inbox retains original constraint. Never reconcile simulation ledger or grant access from test payload. No customer payload retained. Hosted candidate requires rehearsal and development deployment before replay.

## SUB-UAT-001 hosted correction checkpoint — 2026-12-22

- Verified pinned branch head `448e20cc1245393e3fae7766c93edd29a24cd3d7`; Node qualification tests, Frontend build and Part 13 trial foundation rehearsal all succeeded on that commit. Development Edge Function `paddle-sandbox-webhook` is ACTIVE, version 4, with Paddle signature verification and JWT verification disabled for external delivery.
- Development migration `20261221120352 part13_sandbox_simulation_events` is already applied. Archive its exact candidate in `supabase/migrations/20261221120352_part13_sandbox_simulation_events.sql`; rehearsal compares the draft byte-for-byte with the versioned SQL and executes the latter. No hosted migration reapplication, production manifest changes, or production activation.
- Immediately before replay: zero platform webhook events, simulation receipts, checkout attempts, trial claims and trial entitlements in development.
- Next acceptance gate: replay the genuine signed sandbox `transaction.completed` simulation, confirm HTTP 200 and one matching simulation receipt, replay the same event ID for deduplication, then validate subscription lifecycle simulations. Simulation traffic must never enter the platform event ledger or grant access. Actual sandbox checkout and paid entitlement reconciliation remain separate, outstanding gates. Production remains on hold.

## SUB-UAT-001–008 webhook simulation acceptance — 2026-12-22

Verified development-only checkpoint: `5d39d0ff45b89bf05ab50a88f9174f419411d482`. All four GitHub CI workflows passed (Node qualification tests, Frontend build, Production bootstrap rehearsal, Part 13 trial foundation rehearsal). Operator replayed genuine signed Paddle sandbox simulations against development Edge Function version 4; screenshots confirmed HTTP 200 and hosted database queries matched the event types and object IDs.

| Test | Event / check | Result |
| --- | --- | --- |
| SUB-UAT-001 | transaction.completed | PASS — HTTP 200, isolated receipt |
| SUB-UAT-002 | Replay transaction.completed | PASS — HTTP 200; Paddle generated a new event ID for the same transaction. Separate hosted RPC invocation with original event ID and exact existing record returned duplicate; no additional row. Same-ID signed transport replay not observed. |
| SUB-UAT-003 | subscription.created | PASS — HTTP 200, isolated receipt |
| SUB-UAT-004 | subscription.activated | PASS — HTTP 200, isolated receipt |
| SUB-UAT-005 | subscription.updated | PASS — HTTP 200, isolated receipt |
| SUB-UAT-006 | subscription.canceled | PASS — HTTP 200, isolated receipt |
| SUB-UAT-007 | subscription.past_due | PASS — HTTP 200, isolated receipt |
| SUB-UAT-008 | transaction.payment_failed | PASS — HTTP 200, isolated receipt |

Final hosted verification: 8 unique simulation receipts (2 transaction.completed, 1 transaction.payment_failed, 1 each subscription.created/activated/updated/canceled/past_due); zero platform billing events, checkout attempts, trial claims and trial entitlements. No actual checkout, payment, paid period, renewal, cancellation, refund or subscription entitlement was reconciled. These tests cover signed notification delivery, receipt isolation and database-level event deduplication only; no production changes.

Next: verify real sandbox Starter catalog and authoritative provider reconciliation; design transaction and subscription idempotency, trusted workspace linkage and atomic entitlement updates; enforce trial usage/cost limits; implement billing UI and portal; conduct real sandbox checkout UAT and remaining lifecycle/refund tests. Production activation and live billing remain on hold.

## Initial sandbox settlement evidence candidate — 2026-12-22

- Added `src/services/paddleSandboxReconciliation.js`, a read-only verifier that requires a server-owned checkout attempt and matching persisted ordinary `evt_` transaction.completed event. Simulation IDs, foreign/unbound transactions and non-Preview environments fail before provider calls. Validates current Starter catalog; GETs authoritative transaction and subscription; checks matching IDs, checkout reference, customer, USD price/quantity/monthly interval, no proration/discount/credit, full captured payment and matching currently active billing periods. Returns minimized evidence, never a paid entitlement; no route, job, DB write or activation wiring.
- Deliberately restricted to one initial USD Starter monthly checkout with one captured payment. Tax-inclusive or tax-exclusive base rate is allowed; local currency, credits, multiple captures, discounts, plan changes, stale periods and uncertain/mismatched provider data fail closed. Exact period and custom_data linkage should be verified with real sandbox API response. No raw customer payload stored or returned.
- 24 dependency-free local tests passed, including simulated events denied before network, production denied, foreign transaction, payment/amount/customer/period mismatches, API failure. Tests use mock provider data, not account credentials.
- Actual hosted catalog check remains mandatory (existing owner-authenticated Preview-only catalog endpoint). Next implement private platform-inbox lookup and atomic unique transaction/subscription binding; add authoritative refund/adjustment checks, stale/out-of-order lifecycle/renewal processing, quota enforcement and owner-only safe UI. No paid authorization until all gates pass. Do not apply or create production migration, enable checkout, reveal sandbox key, or remove Vercel protection.
- Paddle API references: https://developer.paddle.com/api-reference/transactions/get-transaction/ and https://developer.paddle.com/api-reference/subscriptions/get-subscription/ .

## Starter configuration and private payment evidence candidate — 2026-12-22

- Operator screenshot of sandbox Edit price shows usage billing and Paddle trials disabled, automatic sales tax by location, and minimum/maximum quantity 1. Earlier operator screenshot showed USD 29 monthly active price. Save confirmation and authoritative hosted catalog API read remain outstanding; screenshot is not proof of a persisted API response.
- Both CI workflows on `4ae2a06a2175828bdec66f1c8776c1d1fab98521` passed.
- Candidate `supabase/drafts/part13_initial_payment_evidence.sql` adds private RLS-enabled initial-payment evidence ledger, service-role-only lookup from platform transaction.completed event joined to existing checkout and current owner, and atomic record operation that rechecks event/attempt/owner under locks. One immutable record per workspace/attempt/transaction/subscription/customer; repeat exact evidence is a no-op even under a new platform event ID, conflicting evidence fails closed. The conservative one-customer-per-workspace initial policy requires review before multi-workspace paid rollout. No direct table grants, no simulation ledger access, no entitlement or quota changes.
- Disposable rehearsal `supabase/tests/part13_initial_payment_evidence.sql` covers permissions, simulation denial, wrong workspace, expired/underpaid period, exact event retry, transaction-level duplicate, conflicting amount, subscription/customer rebinding, no trial entitlement. Hosted application requires explicit operator approval after successful CI. No runtime RPC wired, no actual provider settlement, no production migration or flags changed.

## Hosted initial payment evidence — 2026-12-22

- Operator explicitly approved exact candidate at `dde2bf287df27cfcdfc416db7613bc8c897ac7e0` after all CI workflows passed. Verified Node qualification, frontend build and Part 13 rehearsal green; fetched exact draft, confirmed unchanged. Applied only to development `rrpglnllrdvculbslxnn`, hosted version `20261222105856 part13_initial_payment_evidence`. Archive byte-identical SQL in `supabase/migrations/20261222105856_part13_initial_payment_evidence.sql`; replay executes versioned file after cmp. Historical production manifest remains unchanged.
- Verified RLS on evidence table, zero table SELECT/INSERT/UPDATE/DELETE grants to anon/authenticated/service_role; lookup and record RPCs executable by service_role only of these roles. Actual prior simulator ID returned null in hosted platform lookup. Disposable CI covers cross-workspace/transaction/customer collision and duplicate settlement evidence. No hosted test data inserted.
- Hosted counts: 8 simulation receipts, 0 platform events, 0 checkout attempts, 0 initial payment evidence, 0 trial claims and trial entitlements. Security advisor: no ERROR; expected private RLS without policy INFO, existing authenticated security-definer and leaked-password protection WARN; no evidence RPC exposed to authenticated role.
- No provider call, runtime RPC wiring, paid activation, production/flag changes or new infrastructure. Next: connect verified provider evidence to service-role RPC via guarded sandbox-only processing path and validate actual catalog before enabling sandbox checkout. Refund/reversal handling, lifecycle reconciliation, atomic entitlement admission and UI remain outstanding.

## Guarded sandbox evidence processing and catalog diagnostics — 2026-12-22

- `src/services/paddleSandboxSettlement.js` connects private service-role lookup to authoritative sandbox verification and immutable evidence recording. POST `/v1/billing/sandbox/reconcile` is owner/active-session/email-confirmed authenticated, strict event and workspace IDs, requires `PADDLE_SANDBOX_RECONCILIATION_ENABLED=true`, Vercel Preview, sandbox provider, and exact development Supabase URL. Flag remains off. Foreign/unlinked/simulated events never reach provider; provider mismatches never write; database duplicate is 200 no-op; conflicts fail closed. Response contains only outcome, no provider IDs or PII. No automatic worker or access grant.
- Added isolated Preview-only owner diagnostic page `/billing-sandbox` in web app, no dashboard navigation changes. Verifies development Supabase URL and current confirmed active owner session; explicit verification action calls existing read-only backend catalog endpoint at verified Preview branch alias using existing server-side access/bypass configuration (no credentials retrieved or changed). Only displays PASS or generic unavailable; no raw provider payload, checkout or charge. The page requires real owner UAT; actual provider result is not yet known. No production surface (404 outside development Preview).
- 30 focused Node tests passed locally (24 verifier + 6 integration). Route opt-in/wrong-project regression added for CI. No new migration, flags, infrastructure, checkout, entitlement or live payment. Existing eight simulations and hosted evidence schema unchanged.
- Next: run owner catalog diagnostic on READY Preview, then explicitly scoped sandbox checkout UAT and manual reconciliation flag activation only after successful catalog verification; renewals/refunds, paid entitlement and atomic usage limits still required before launch.

## SUB-UAT-009 — Paddle sandbox catalog verification (2026-12-22)

- PASS (operator screenshot): protected Preview billing diagnostic, QA Password Recovery workspace, Starter USD 29/month; application displayed `PASS — Starter catalog verified against Paddle Sandbox.`
- Development database post-test verification: 8 simulation receipts; 0 platform webhook events, checkout attempts, initial payment evidence, trial claims and trial entitlements. Catalog check did not create billing or access records.
- Last application revision `b0c3459321f9a65154da52891247392394a3b55b`: both triggered CI workflows passed. This is catalog verification only, not evidence of checkout, payment, subscription activation or paid entitlements.
- Next gate: prepare QA-workspace-restricted sandbox checkout UI and default payment link, then obtain scoped approval before enabling checkout/reconciliation in Preview. Production and live payments remain on hold.

## QA-only checkout candidate — SUB-UAT-010 preparation

- Checkout endpoint requires Vercel Preview, sandbox environment, exact development Supabase URL, explicit checkout opt-in, and an exact QA workspace ID allowlist (`PADDLE_SANDBOX_QA_BUSINESS_ID`). Existing active session, verified email, owner authorization, atomic attempt reservation and provider verification remain unchanged.
- Preview web diagnostic renders checkout only for the configured QA owner workspace with a sandbox client-side token and explicit opt-in. Server action rechecks authorization; forwards only the selected workspace and opens the server-created transaction in Paddle.js sandbox. No API credential passes to the browser. The button is one-shot, errors never automatically retry, and checkout client callbacks never grant access. Direct payment-link query transactions are not accepted by this QA UI.
- Both web and API need the same Preview-only QA workspace UUID and opt-in flag; existing public sandbox token on web is required. Configure the Paddle Sandbox default payment link to the protected Preview billing page before UAT. Do not change production configuration. Checkout and reconciliation remain disabled until explicitly scoped approval; no payment or entitlement activation.
- Next: after CI/Preview verification, operator configures the sandbox default payment link, then approve QA-only activation and run SUB-UAT-010–014.

## SUB-UAT-010 passed; abandoned checkout recovery candidate (2026-12-22)
- Operator screenshot: Paddle Test Mode, Starter USD 29/month, quantity 1, inclusive VAT USD 3.11. Development database: exactly one bound QA attempt, zero foreign attempts, zero real platform events, payment evidence and trial entitlements; 8 simulation receipts. Operator closed checkout before payment.
- Recovery candidate adds explicit Resume sandbox checkout with no transaction ID from browser, service-role read-only owner/session lookup, exact QA/Preview/development guard, authoritative sandbox GET and draft/ready, no payment attempt, matching price/quantity/custom linkage checks. Rechecks session and terminal event absence after provider read. No payment or entitlement change; no new attempt or retry of ambiguous creation.
- Hosted SQL requires separate approval after CI; until then the resume route fails closed. Existing QA checkout flags remain restricted. Production and reconciliation remain disabled.


## Hosted checkout recovery — development only (2026-12-22)
- Operator approved pinned candidate `6f83d1fc0a145a37506d2496833611ee7fa18a14` for development only after CI. Seven push/PR workflow runs succeeded; web and API Preview deployments READY.
- Applied hosted migration `20261222113249 part13_checkout_resume` to development only; repository migration is byte-identical to candidate and rehearsal checks equality.
- Post-migration verification: anon/authenticated execution denied, service role allowed, invalid identifiers return null; one bound QA attempt, eight isolated simulations, zero platform events, initial payment evidence, trial claims or entitlements.
- Next: operator resumes existing checkout in QA Password Recovery on protected Preview, uses Paddle Test Mode only. Reconciliation and production remain disabled; no paid access yet.

## SUB-UAT-011–012 — recovery and successful sandbox payment (2026-12-22)
- Operator screenshots confirm reopening recovered Starter checkout (USD 29, quantity one, test mode) and successful sandbox transaction. Database independent verification: one QA-bound attempt; three platform receipts (`transaction.completed` linked to existing attempt, `subscription.created`, `subscription.activated`); eight isolated simulation receipts; zero evidence, trial claims or entitlements.
- Archive commit `08108ffdc86c05930f43627b843c34098cce0924`: all eight CI runs passed. No production changes.
- QA-only manual reconciliation candidate: exact QA workspace guard on API before authentication, protected Preview web control and server action recheck active confirmed owner session and allowlist. Accepts only a platform event identifier; existing authoritative verification and immutable evidence RPC unchanged. No payment or access grant. Disabled until operator explicitly approves both Preview-only reconciliation flags after CI. No new database migration.

## SUB-UAT-013–014 — initial payment reconciliation and duplicate replay (2026-12-22)
- PASS: operator approved temporary QA-only reconciliation after all six push/PR CI runs passed on `ec8e60c416d388262cfb8e3bf830b728d00dd844`. New API and Web Preview deployments ready; both checkout opt-ins disabled. No production change.
- SUB-UAT-013 PASS: operator screenshot confirms initial sandbox payment evidence recorded, no access granted. Independently verified one USD 29 evidence record linked to the QA checkout and completed platform event.
- SUB-UAT-014 PASS: repeat of same event confirms existing evidence unchanged, no access granted. Post-replay development aggregates: one bound QA checkout attempt, three platform events, eight isolated simulations, one verified QA evidence record, zero trial claims and entitlements.
- Temporary reconciliation opt-ins set false for both branch-specific Preview configurations after UAT. New deployments must take these settings; older protected immutable deployments can retain previous settings but remain QA/owner-limited and evidence replay is idempotent. No live payments or paid access enabled.
- Next: implement and rehearse verified subscription lifecycle state and entitlement admission, including out-of-order/duplicate events, renewal, failed payment, cancellation and refund/reversal handling. Keep paid access disabled pending explicit migration and launch approvals.

## Sandbox subscription observation foundation — candidate (2026-12-22)
- New private RLS-protected subscription projection is linked exclusively to verified initial payment evidence and signed platform subscription events. Only service-role RPCs can look up/write; simulation, wrong workspace, wrong customer or price, unpaid subscription and malformed periods fail closed. Provider update timestamps order authoritative observations under the initial evidence row lock; equal-version conflict and canceled-subscription revival rejected. Duplicate/stale observations are no-ops. Scheduled cancellation/pause/resume are distinct from current status.
- New read-only sandbox GET verifier checks exact development project, QA workspace, platform event reference, customer/subscription/checkout linkage, Starter recurring price, timestamps and schedule. Six focused local Node tests passed with synthetic provider responses; no credentials retrieved and no real provider call made. Disposable SQL rehearsal includes activation, duplicate, stale, conflict, past due, recovery, schedule, pause, later period and cancellation coverage plus isolation/ACL checks.
- This is an observation candidate only, not entitlement, settlement, refund, renewal payment evidence or an automatic webhook worker. No API route or application access path uses it. No hosted DDL, production changes or feature activation; migration only after all CI passes and operator explicit development-only approval. Next: integrate authoritative service/RPC with guarded QA UAT, then renewal/refund verification and atomic entitlement admission.

## Hosted subscription observation and guarded QA connector — 2026-12-22
- Operator approved exact candidate `e75054dfb28046c360bd1f8b6397b66a0335aa77`; all seven push/PR CI runs passed. Applied development-only hosted migration `20261222115430 part13_subscription_observation`. Versioned copy matches draft byte-for-byte; rehearsal compares and replays it.
- Hosted read-only checks: RLS enabled, direct service-role writes denied, anon lookup and authenticated write denied, trusted RPC execution allowed. Zero state observations; one initial payment evidence record, two linked platform subscription events, zero linked simulations, zero trial entitlements. No production changes.
- QA connector candidate invokes lookup from signed platform event, authoritative sandbox GET, rechecks active owner session after I/O, then records observation through trusted RPC. Exact QA workspace, development Preview, and separate lifecycle opt-in on web/API; no access, renewal payment, refund handling or automatic worker. Eleven focused local Node tests passed, full CI pending. Feature stays disabled until explicit scoped activation approval.

- Connector CI initially failed due to an unintended JavaScript route insertion artifact. Corrected the server route from the validated pre-connector server source, verified `node --check`, preserved all lifecycle gates and existing API logic. Feature remains off until corrected CI passes.

## SUB-UAT-015–016 — authoritative sandbox subscription verification (2026-12-22)
- PASS: corrected revision `4f9c4dffa85e7b02a2b4dc784913dba3bccdb523` all six CI workflows succeeded. Prior connector SQL and production bootstrap rehearsals also passed; the earlier Node failures were due to the corrected route insertion syntax. Operator approved temporary branch-specific lifecycle activation only in QA development Preview.
- SUB-UAT-015 operator screenshot: verified sandbox subscription observation recorded, no access granted. Hosted verification: one QA-linked active subscription observation; billing period matches immutable USD 29 initial payment evidence (2026-12-22 to 2027-01-22), no scheduled action.
- SUB-UAT-016 operator screenshot: existing subscription observation unchanged, no access granted. Hosted post-replay counts: one verified QA observation, one payment evidence record, three platform events, eight simulation receipts, zero trial entitlements and claims. No duplicate record or paid access.
- Both temporary lifecycle Preview opt-ins set false; redeploy with disabled config. Checkout and initial payment reconciliation remain off. Older protected immutable previews may retain previous configuration; QA and owner authorization, service-only observation and idempotency remain enforced. Production remains untouched.
- Next: verify renewal payment evidence and refund/chargeback adjustments; implement fail-closed entitlement admission, atomic trial/model budget consumption and customer-facing billing. Provider active status alone is not sufficient for paid access.
