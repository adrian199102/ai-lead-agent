# Part 12 — Universal Widget Integration & Omnichannel Customer Onboarding

Status: planned; Part 11 security and preview acceptance remain prerequisite. Production activation remains on hold.

## Requirements
- WID-001 Universal asynchronous loader, idempotent initialization, no dependencies on host framework, isolated iframe, accessible launcher and teardown.
- WID-002 Owner/admin domain allowlist, exact normalized origins, HTTPS, server-enforced frame-ancestors and origin-bound session admission; public hosted link remains separate. Widget ID is public, never a credential.
- WID-003 Strict postMessage origin/source/schema checks, no secrets in snippet or URLs, tenant isolation, rate limits and existing consent controls.
- WID-004 Installation wizard: copy snippet, platform-specific instructions, verification and actionable diagnostics, hosted link fallback.
- WID-005 Responsive mobile layout, keyboard/focus management, screen-reader labels, reduced motion, safe areas, no host CSS interference.
- WID-006 Test WordPress/WooCommerce, Shopify, Wix, Squarespace, Webflow, static HTML, React/Next.js; document plan restrictions, CSP and sandbox limitations. Never claim universal compatibility without evidence.
- WID-007 Hosted link and QR for Facebook, Instagram, Messenger, WhatsApp, email and physical stores; native messaging APIs are separate P1 scope, subject to platform permissions.
- WID-008 Chrome, Edge, Firefox, Safari, iOS Safari, Android Chrome, in-app browsers, third-party cookie blocking, slow/offline network, ad blockers, CSP, repeated initialization and SPA navigation. Graceful fallback to hosted link where embedding is blocked.
- WID-009 Branding, welcome message, position, live preview; preserve existing ICE qualification and sales controls.
- WID-010 Installation acceptance: no customer API keys, no backend setup, no console errors on supported fixtures, no duplicate launcher, no cross-tenant data, no host layout shift, no automatic AI invocation on page load.
- WID-011 Dedicated WordPress plugin and Shopify app distribution after universal loader validation; platform review and plan limitations tracked separately.

No additional LLMs. No production promotion. No guarantee of zero technical issues across arbitrary websites; publish verified compatibility matrix and fallback paths.


## WID-002 checkpoint — 2026-12-16
Database regression commit e83afdd056a9550e89d8e24fd8bf385ad988b455: all four mandatory CI workflows passed, full DB run 49796372050. Draft SQL blob 17f3daa9a5c947e4be03b8c3ecf91a8817e87256. Latest normalization commit c8bb54190df98ee85e002a742dad49318cee0ec1 Node CI passed; other workflows pending at observation. Hosted compatibility preflight and explicit migration approval still required. No hosted changes. Part 11 release gates remain open.

## Dashboard preview acceptance — 2026-12-17
Hosted WID-002 migration 20261216123115 applied with explicit approval (blob 17f3daa9a5c947e4be03b8c3ecf91a8817e87256). Preview dpl_HuBZdUkgPYUYGvxVhVtwjt9XD7q3 READY, commit f0ccd078b56be46cb63d9baa18cebabc5d55eada, all four CI passed. Vercel quota cleared without upgrade. User reported WID-UAT-001–010 all pass. Batch 1 QA Password Recovery: hosted origins exactly https://shop.example.com and https://www.example.com, no duplicate or HTTP origin; screenshot confirmed HTTP rejection. Batch 2 hosted read-only verification: QA Password Recovery enabled, saved empty array; QA Tenant A enabled, no explicit allowlist row, effective empty list; QA Tenant B no widget. UI viewer restrictions, hosted chat load and disabled embed confirmed by user, not independently replayed HTTP. No model invocation required. WID-SEC-001 canonical parity, 002 session locking, 003 ownership immutability remain open; iframe flag stays disabled. Production HOLD.


### WID-004 dashboard acceptance — 2026-12-17
User reported WID-UAT-011 through 022 all passed (12/12), preview commit 67d2b48. DEF-UI-009: viewer Sales and ICE menus intentionally restricted by existing role checks. User elected to retain permissions and defer read-only Sales access to beta feedback. No permission change authorized. Embedded conversations remain unavailable; production on hold.


## Hosted visual and persistence acceptance — 2026-12-21
- User reported UI-001–008 PASS (8/8), including prefix-free bubbles and left/right alignment. DEF-EMB-001/002 and DEF-UI-009/010 resolved by user UAT; do not interpret this as independent origin-denial testing.
- Branch observed at 72a5be08cb154c9f20279bf7abb3efe715a61e4f: Node qualification and frontend build passed (runs 50613387541 and 50613387539). Widget browser QA at 1ca2ad275031e9a3c532fb355403547f8748b624 passed Chromium, Firefox and WebKit (run 50611925230). The latest ready frontend deployment observed was 191731f46891228343f4dca6b840cb7e0a78c2c8; latest ready API was 70eab67710325dd458464c478c942e9b5d51ef31. Head deployments were canceled; do not represent head as deployed.
- EMB-019 PASS: read-only DB verification from prior session and dashboard history verification this session; two synthetic website leads, 6 + 2 persisted messages, both present in Recent Leads and conversation selection. Embedded transcript showed all six messages, PHP 250,000 and requested launch within 45 days.
- EMB-020 PASS: both QA leads have contact consent, timestamp and consented sessions persisted; dashboard ICE shows granted email consent.
- EMB-011 partial: read-only PostgreSQL transaction used authenticated role and QA Tenant A owner's existing session context (not a live HTTP JWT). Own leads 9, own messages 27, own widgets 1; Tenant B leads 0 visible (2 exist), messages 0 visible, widgets 0 visible. No database mutations, credentials exposed or policy changes. Live HTTP negative access test remains open, and Tenant B has no widget fixture for a positive widget isolation control.
- EMB-009 partial: existing direct chat page displayed consent form and disabled Start chat without consent. Actual fallback navigation from rejected embed remains pending. Alternate QA fixture redirected to Vercel sign-in; this is deployment protection, not evidence of application origin rejection.
- EMB-008 and EMB-010 pending live origin/mobile acceptance. EMB-012 user UAT pass. Platform wizard already exists with preliminary guides; no verified platform compatibility claim. Keep production HOLD; no changes to flags, aliases, credentials, tenants, models, or security controls; 7000 accounted token limit retained. No new LLMs.


## Hosted origin and fallback regression — 2026-12-21
- Vercel sign-in restored. QA fixture deployment dpl_7n65WCFmNjNS1UAo5sRoXY8L2d3Y (READY) has stable preview alias; the immutable deployment hostname was used as an intentionally non-allowlisted identical fixture. The signed-in Tenant A dashboard showed only the stable QA hostname allowlisted.
- EMB-008 PASS for hosted browser origin admission: authorized alias inline iframe displayed contact and consent controls; same deployment's non-allowlisted immutable hostname displayed iframe refused-to-connect, while the floating launcher was absent. Authorized floating launcher was visible in screenshots, opened successfully, and displayed consent controls. Initial AX/DOM snapshot omitted the launcher, not a verified UI defect.
- EMB-009 PASS for direct link navigation: clicked Open chat in a new tab from the rejected embedded fixture; standalone direct chat form loaded, unchecked consent and disabled Start chat. No chat session started and no LLM calls made. Fixture supplies explicit link; native CSP-blocked iframe does not supply its own fallback UI.
- EMB-012 desktop launcher regression PASS independently as above (previous user message-turn UAT retained).
- EMB-011 additional partial: using the existing QA Tenant A owner browser session, requested dashboard with QA Tenant B business ID on the previously signed-in dashboard preview. Dashboard remained QA Tenant A owner, nine leads, no Tenant B workspace rendered. No mutations. Prior database role simulation also passed. Direct live API negative requests and reverse tenant coverage still pending; UI route evidence is not equivalent to API verification.
- EMB-010 mobile acceptance pending: desktop browser tested, no mobile viewport/device verified in this session. Production HOLD, no flag/alias/allowlist changes, no additional models, no AI usage in app during these checks.


## Mobile and live HTTP isolation regression — 2026-12-21
- EMB-010 automated evidence: UI fix commit 191731f46891228343f4dca6b840cb7e0a78c2c8 had successful widget browser run 50613318124 (Chromium, Firefox, WebKit). Pinned test script asserts 390x844 and 320x480 floating chat layout, transcript bottom, no horizontal overflow, compact frame bounds. This is browser emulation, not physical-device/live-host mobile UAT.
- Extended script at commit 2a8f039a39075ca3f193e6dbc44a6445e8fd54f9 adds compact inline consent/conversation bounds, host overflow, transcript scroll and direct iframe fallback. Node syntax check passed; Node and frontend CI passed (50779477879, 50779478171); widget CI 50779478172 at observation Chromium/Firefox passed, WebKit running. No app code changed. Retain mobile hosted/device UAT as pending.
- EMB-011 read-only fixture baseline: Tenant A 9 leads, 27 messages, 1 widget, 6 sessions; Tenant B 2 leads, 2 messages, 0 widgets/sessions. New scripts/qa-widget-isolation.mjs (5208da17c5d36f489699b081e99bdfc3b57009d1) uses two actual supported QA-owner sign-ins and read-only Supabase Data API requests with publishable key only. Checks own/foreign businesses, leads and messages, A widget visibility, private session denial; logs statuses/counts only; local signout of test-created sessions. Syntax verified but not executed against hosted auth (credentials required locally). Operator must run with QA_CONFIRM=isolated-preview-only, QA_SUPABASE_KEY, QA_OWNER_A_PASSWORD and QA_OWNER_B_PASSWORD, then share only assertion output. No LLM calls, no customer data or service-role key. App-specific cross-widget token negative test remains separate (B has no widget fixture).
- Production HOLD. No production promotion, application model, database or security configuration changes. No additional LLMs.


## EMB-011 — Hosted Data API acceptance — 2026-12-21
- Operator-provided terminal screenshots: run qa-widget-isolation-03bef4f5-4de6-4644-8fbd-ee8e1f426046, 18/18 assertions PASS. Both QA-owner sign-ins succeeded using real Auth sessions. Tenant A own businesses/leads/messages = 1/9/27; Tenant B own businesses/leads/messages = 1/2/2. Foreign-business, lead and message reads returned HTTP 200 with zero rows for both owners. Tenant A widget visible to A (1), not B (0). Direct private chat session reads denied for both (HTTP 403, PostgreSQL 42501). No test failure or setup note at end of output.
- EMB-011 hosted Data API tenant isolation acceptance passed for the tested read paths, complementing earlier browser and database-role checks. App-specific cross-widget session-token denial remains untested with two widgets (Tenant B has no widget); do not claim complete API coverage or write-path testing.
- Expanded mobile CI run 50779478172: Chromium and Firefox passed, WebKit still in progress at observation. Physical mobile UAT remains pending. Production HOLD; no app/model/schema/security configuration changes or chat calls in this batch.
