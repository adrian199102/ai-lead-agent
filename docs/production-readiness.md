# Production readiness verification — 2026-11-22

## Verified
- CI: 10/10 Node tests passed, including parallel same-key requests against a mocked atomic RPC. This is **not** a real concurrent PostgreSQL load test.
- Supabase SQL: two temporary auth.users identities and two businesses were inserted in a single transaction. With `role authenticated` and separate JWT subject claims, each user saw only its own lead. Transaction was rolled back and the project still had zero auth users/businesses/leads. This verifies database RLS behavior, **not** actual Supabase-issued JWT login.
- Supabase SQL: invalid inbound message rejected without partial lead/event records; temporary test business removed.
- Production route `POST /v1/leads/qualify`: verifies bearer JWT via `db.auth.getUser`, checks business membership and role, then uses server-only RPC. Mock tests cover missing/invalid JWT, cross-tenant access, viewer denial, and authorized request.

## Outstanding blockers
1. Create two **development-only** Supabase Auth users through supported Auth flows. Set up two businesses and memberships, obtain actual access tokens, and verify direct Data API RLS and API route access across tenants. Never share JWTs or service-role keys in chat.
2. Configure a trusted server runtime with `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `OPENAI_API_KEY` in its secret manager; run the API against development Supabase with actual bearer tokens. Keep service-role keys off browser clients and GitHub source.
3. Real concurrent PostgreSQL/API idempotency load test with parallel connections and an isolated development tenant; check exactly one lead/message/state/event persisted.
4. npm audit identified **four high severity dependency packages**: `fast-uri`, `fastify`, `find-my-way`, `form-data`. The CI workflow currently reports vulnerabilities but does **not** fail on them. Update dependencies and lockfile via `npm audit fix` in a controlled environment, review resulting changes, run `npm ci && npm test && npm audit --omit=dev --audit-level=high`, then enforce audit in CI. Do not mark production ready while these remain.
5. Reconcile Supabase remote migration history with repository SQL files; remote migrations already applied. Review function `SECURITY DEFINER` and service-role-only grants before launch.

## Operational caution
The production endpoint is source code in draft PR #1; no public deployment or real-secret API integration has been performed. Keep PR draft.


## 2026-12-14 — Part 11 verified checkpoint
- PRD-SEC-004/005/006 hosted migrations recorded; SEC006 version 20261214101937, pinned blob f0187c13956df83b7da9aa79fe93f944f4e3f099.
- All four CI workflows passed at 60d41cd832f553025aafc328499bf0ac7d407ee5, including versioned migration regression. Backend and frontend mandatory npm audit --audit-level=high gates passed; lower severity findings not assessed.
- Security advisor: 0 errors, 14 authenticated SECURITY DEFINER warnings, 1 leaked-password protection warning, 8 RLS-without-policy informational findings. Direct table access restrictions previously checked; actual HTTP isolation remains outstanding.
- The existing web/app/api/security-test/route.ts requires NODE_ENV=development and INTERNAL_QA_ENABLED=true. Do not relax this restriction for hosted preview. Use a trusted local client with actual development-only user sessions and authorized Vercel protection access. Never copy credentials into chat or logs.
- Required HTTP evidence: missing/invalid JWT 401; foreign workspace and viewer 403; authorized synthetic create 201; replay 200 same ID; conflicting replay 409; direct Data API tenant isolation; verify persisted counts and audit records. Deployment protection responses are not application authorization evidence.
- Production activation remains on hold. Historical dependency findings above are superseded at the high/critical CI threshold, not a claim of zero vulnerabilities.

## Part 11 — Live HTTP acceptance, 2026-12-14
- Runner commit 7e779f77db1be0fc9046687d5ca08f83f2ad690f; four CI workflows passed. Local syntax check passed.
- Operator-provided runner output: qa-http-500c5f4b-5b85-4d07-8cb4-0f62547a2977. HTTP-001/002 401, 003/004 403, 005/006 201, 007 200 same lead, 008 409, 009 direct lead read isolation passed for both owners and viewer.
- Independent hosted SQL verification: HTTP-010 passed. Exactly one lead, original inbound message, state, assessment and inbound event per QA Tenant A/B; only two run-prefixed events, no rejected-request events or duplicate leads. Sequential replay only, not hosted concurrent load evidence.
- API preview dpl_4CZeS2gtuiibLF4XmbhpwACFJ1U5, source cd04416fe1051808a2ad4c03067f429e5f5bc48c. Production remains on hold. Temporary bypass revocation and local credential cleanup requested, not yet confirmed. Retain isolated QA fixtures.
- Remaining: password recovery abuse review, session revocation, leaked-password protection, advisor dispositions and hosted concurrency evidence.

## Auth hardening roadmap decision — 2026-12-14
PRD-SEC-007-B CAPTCHA integration deferred by product owner. Candidate: Cloudflare Turnstile for sign-in, registration and recovery. Not a blocker for Part 11 development; residual direct Auth bot/abuse risk remains and must be considered at production acceptance. Native and application recovery quotas retained. No hosted settings changed. Production activation remains on hold.


### PRD-SEC-008 dashboard acceptance — 2026-12-15

User confirmed SES-UAT-001 through SES-UAT-008 all pass (8/8). SES-UAT-005 uses current menu Sales > Sales Intelligence; DEF-SES-003 withdrawn as test terminology error, not application defect. Frontend preview f0f5165 and API preview 0207e8e READY; all four mandatory CI workflows passed at 0207e8e. Live revoked-token replay runner scripts/qa-preview-session.mjs remains unexecuted. Production activation remains on hold.


### PRD-SEC-008 live acceptance — 2026-12-15

User-provided terminal evidence: qa-session-2ceea156-7f00-418e-a7a3-0fb25fac4b11, SES-LIVE-001–008 all pass. Active probe/read/RPC 200; local sign-out succeeds; revoked probe false (200), RLS empty (200), RPC denied (403), backend denied (401) with exact application error. DEF-SES-004 resolved after replacing revoked automation bypass; no application security changes. Global sign-out, password-reset replay and independent persistence verification remain pending. Production hold unchanged.


### PRD-SEC-008 global session acceptance — 2026-12-15

User terminal evidence run qa-global-session-cb6935a2-6dd7-420a-b719-9cfcf99d1858: all 12 assertions passed (SES-LIVE-001–008 repeated with global signout and SES-GLOBAL-001–004). Two distinct sessions established, second active before signout and inactive afterward; both backend token replays denied with application HTTP 401. Password-reset replay and independent persistence verification remain pending. Production activation on hold.


### PRD-SEC-008 password recovery UAT — 2026-12-15
- Dedicated isolated QA Password Recovery workspace and owner account used. Existing owner account untouched.
- SES-RESET-001–004, 005A/B, 006–008 passed (user browser evidence and hosted session count verification: two original sessions before reset, zero active and zero original session rows after reset).
- DEF-SES-005 diagnostic commit b30060b727ef1ad16186f8a20289cc68ca415efe: four CI workflows passed; runtime origin_mismatch confirmed on immutable preview URL. Recovery email and reset succeeded via stable preview workflow per user. No origin security relaxation or configuration edit performed.
- SES-RESET-005 direct original JWT replay after password recovery remains pending; browser rejection and prior local/global replay tests do not substitute. Original JWTs were not captured in browser UAT. Production remains on hold.


### 2026-12-16 — PRD-SEC-007-A / 009-A assessment
- Four mandatory CI workflows passed at e93eb873ddf044497280b3884e8b570527118849. SES-RESET-005 deferred pending credential-safe execution; not passed. Dedicated QA membership and runner payload verified. Private Data API exposure remains unconfirmed.
- Source review: forgot-password route applies strict origin and HMAC admission quotas before invoking public Supabase Auth resetPasswordForEmail. Native Auth recovery requests are not covered by application admission RPC; provider limits remain separate. Architectural finding, not live exploit reproduction. Evaluate provider-side Send Email hook and SMTP before beta; no CAPTCHA or paid upgrade without approval.
- Reset page enforces 12-character minimum in browser and invokes auth.updateUser directly. Authoritative Auth minimum length and requirements must be verified in hosted settings. Do not treat client validation as server enforcement. Leaked password protection and SMTP remain launch gates.
- No password change, hosted migration or production activation performed.


### PRD-SEC-009-A — password policy acceptance, 2026-12-16
- User confirmed hosted Auth minimum password length changed from 6 to 12 and secure password change enabled. Other settings retained. Hosted enforcement not independently tested.
- Registration form aligned to 12 characters, existing sign-in has no frontend minimum: cb4da1fea141cb121941b5a5dc9f75fb24b900f4. Eight source-contract assertions added in f2ee33d70ff3fcb85d45898b4674979cbfa4bc72; all four mandatory CI workflows passed at that commit, frontend run 49778506395 confirms regression step success.
- Frontend preview dpl_B9AQc1gLbeymfypkEdP2SWWEwAoC READY at application commit cb4da1f; stable alias verified, login HTTP 200, existing sign-in form has no minimum length, recovery option present.
- User reported PWD-UAT-001–004 all PASS: existing account sign-in, registration instructions, browser short password rejection, return to sign-in. No new account or password change required for these tests.
- Direct hosted Auth enforcement, older-session reauthentication, and recovery after configuration change remain pending; browser/source assertions do not substitute. SES-RESET-005 remains deferred. No production activation.


### PRD-SEC-009-C — SMTP readiness and acceptance gate
Reference: https://supabase.com/docs/guides/auth/auth-smtp
- Existing QA recovery email delivery is evidence for that recipient only; current custom SMTP configuration is not accessible through connected tools. Verify in hosted dashboard without revealing credentials.
- Candidate approach: transactional SMTP provider with a verified sender domain, TLS, separate authentication sender identity, SPF/DKIM and DMARC alignment. Evaluate free-tier eligibility and domain requirements before selecting provider. No purchase or provider registration authorized.
- Preserve strict recovery origin, generic response, application admission quotas and provider limits. Do not disable email confirmation or increase limits to bypass testing. Native Auth email requests remain outside application admission RPC; assess provider-side controls before beta.
- SMTP-001: confirm configured provider and TLS without recording credentials. SMTP-002: verify sender domain DNS and alignment. SMTP-003: isolated external recipient receives signup confirmation. SMTP-004: isolated external recipient receives recovery and valid redirect to stable preview. SMTP-005: invitation delivery where supported by existing flow. SMTP-006: expired/reused links rejected. SMTP-007: rate limit and generic response maintained. SMTP-008: sanitized provider delivery/failure observability and rollback procedure verified. All pending; no external messages sent in this assessment.
- Before any SMTP change capture nonsecret baseline, confirm provider/domain and approval, enter credentials directly in dashboard, test isolated recipients, and restore previous settings if regression occurs. Never store SMTP passwords or recovery links in repository or logs.
- Hosted advisor refresh: three returned categories (INFO rls_enabled_no_policy, WARN authenticated_security_definer_function_executable, WARN auth_leaked_password_protection), no ERROR category returned. Counts are categories, not individual objects. No finding waived.
- CI for 465dc5d840be9a513e0806f7f657e4258c3139d9 observed Node success, remaining mandatory workflows in progress. Production HOLD.


### PRD-SEC-012-A — QA fixture isolation and release cleanup
User agreed to retain the QA Password Recovery workspace and normal workspace selector until outstanding tests finish. Before beta, inventory QA accounts, memberships, synthetic leads/conversations and temporary bypass secrets; verify production environment separation and customer tenant isolation. Prefer a clean separate production environment rather than deleting development fixtures. Any deletion requires explicit approval of exact targets and dependency/backup review. Preserve existing owner workspaces and unrelated bypass secrets. No cleanup executed. SMTP configuration confirmation remains pending.


### 2026-12-16 — SMTP roadmap decision / PRD-SEC-010 concurrency assessment
- User screenshot confirms custom SMTP disabled. User explicitly deferred integration to roadmap; external beta gate remains open, no provider purchase/configuration.
- DEF-CON-001: source inspection of server.js authenticated POST /v1/leads/qualify and /v1/leads/:leadId/messages/inbound shows event lookup before extract(message), then authoritative persistence RPC. Concurrent requests can both observe no event and invoke extraction before persistence resolves the race. Sequential replay acceptance and database uniqueness do not establish single model admission. Source-derived race, not reproduced on hosted API.
- Inbound endpoint also invokes extraction before persistence RPC validates target lead existence/tenant association. Assess pre-extraction authorization and atomic reservation, without changing accepted qualification behavior.
- CON-001 identical concurrent qualification: one persisted lead/event, same returned lead ID, at most one admitted extraction. CON-002 conflicting concurrent payload: one accepted payload, conflict response, no second extraction. CON-003 same key across tenants: independent authorized results. CON-004 unauthorized concurrent calls: no persistence or extraction. CON-005 identical concurrent inbound: one inbound/outbound pair and at most one extraction. CON-006 foreign/missing lead: no extraction or persistence. CON-007 failure/retry and abandoned reservation: bounded recovery without duplicate writes or uncontrolled model retries. CON-008 hosted persistence and model admission evidence. All pending.
- Proposed durable tenant/operation/key reservation before extraction, payload hash conflict handling, bounded in-progress response and explicit failure semantics; process-local mutex insufficient for Vercel. Review existing reservation implementation for reuse before drafting migration. No hosted stress tests or schema changes performed. Production HOLD.

### PRD-SEC-010 migration preflight
- Candidate: `supabase/drafts/prd_sec_010_api_extraction_enforcement.sql`, blob `325a00db950b44385c6158c806bbf69fb4d65a20`.
- Hosted read-only catalog review: private schema exists, reservation table and five new RPC names absent; required columns and businesses primary key compatible; three existing RPC signatures and service-only ACLs verified.
- DEF-CON-002 intermediate staged mock mismatch resolved; subsequent CI passed. Concurrent closure regression passed in disposable PostgreSQL with simplified persistence fixture.
- Deployment order: validate consolidated candidate and full persistence integration; obtain explicit hosted approval; apply and verify catalog/ACL/advisors; activate staged backend only in preview; run isolated hosted concurrency acceptance. Do not activate production.
- Rollback: before backend activation, leave additive migration dormant if needed. After activation, stop affected preview traffic before reverting backend; retain reservation records to preserve one-shot admission evidence. Do not drop reservation table or retry uncertain events automatically. Legacy backend rollback reintroduces extraction race; not an acceptable security fix.
- Outstanding: consolidated CI, real persistence integration, operational closure interface and retention policy, hosted acceptance. No hosted changes authorized or applied.

### SEC010 hosted acceptance gate
- Full persistence integration commit: 3d0254325a1301d83eb9d140a188832028c47f1d; require all four CI workflows green before hosted approval.
- Pinned candidate remains 325a00db950b44385c6158c806bbf69fb4d65a20.
- Hosted acceptance: isolated QA tenants only; verify identical concurrent qualification, conflicting payload, independent tenant keys, unauthorized requests, identical inbound concurrency, missing/foreign lead rejection, abandoned reservation behavior and persisted event counts. Distinguish model admission evidence from actual provider billing. Never log JWTs, passwords or service keys.
- After migration verify RLS, five service-only RPC ACLs, empty search paths, existing RPC compatibility and advisors. No production promotion. Operational closure interface and retention policy remain release gates.


### SEC010 hosted acceptance — 2026-12-16
Preview dpl_8vFm3W4avUDaohgaxiwPG2uwDzUy, commit e6d026c513e46901732628948088541aad410062. User run qa-con-29515afa-56c9-4187-bb85-24e1dffea0a7: all 13 executed HTTP checks passed (CON-001 through CON-006 including replay, concurrent conflict, and authorization variants). Independent hosted SQL: tenant A two qualification events/two distinct leads/one inbound event/three completed reservations; tenant B one qualification event/one distinct lead/zero inbound events/one completed reservation. No other run-prefixed reservations. CON-008 persistence/admission evidence passes; provider invocation/billing not independently measured. CON-007 controlled abandoned reservation hosted fixture remains pending; disposable CI closure tests passed previously. Production hold unchanged.


### SEC011 advisor disposition checkpoint — 2026-12-16
Hosted advisor: 0 ERROR, 15 WARN (14 authenticated SECURITY DEFINER functions, 1 leaked password protection disabled), 9 INFO (RLS without policies). All nine flagged tables have RLS enabled and no anon/authenticated SELECT/INSERT/UPDATE/DELETE privileges. Intentional deny-by-default; do not add permissive policies to silence lint. All 14 flagged functions deny anonymous execution, use empty search_path, and contain auth.uid(), active session guard and membership references. Catalog evidence is not full behavioral proof; retain earlier SEC004–008 regression evidence and require explicit residual-risk disposition before production. Leaked password protection remains unresolved; no paid upgrade or waiver authorized. CON007 hosted closure fixture still pending; read-only reconciliation confirmed completed/not_reserved. No production promotion.
