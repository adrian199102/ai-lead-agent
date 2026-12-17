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
