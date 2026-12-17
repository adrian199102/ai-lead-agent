# WID-003 browser acceptance
Preview only. Production remains on hold. No chat submissions or model calls.
## Fixture
Use widget-qa.example.test mapped to 127.0.0.1 with a locally trusted TLS certificate for that hostname. Do not disable TLS validation. Run scripts/widget-browser-fixture.mjs with QA_CONFIRM=isolated-preview-only, QA_WIDGET_ORIGIN (pinned Vercel preview origin), QA_WIDGET_ID (dedicated QA widget), QA_TLS_KEY_FILE and QA_TLS_CERT_FILE. Never commit certificate private keys. Both servers bind loopback only.
Authorize only https://widget-qa.example.test:8443 on the dedicated QA widget. Port 8444 must remain unauthorized. Do not modify customer widgets. Confirm the preview flag is scoped to the intended preview and not production before enabling; record approval first. Restore QA allowlist and disable flag after testing.
## Acceptance
- E2E-001: 8443 opens iframe, status establishes secure connection, no chat submission.
- E2E-002: 8444 fails framing; launcher times out and hosted link remains.
- E2E-003: duplicate bootstrap produces one launcher.
- E2E-004: block iframe request; fallback remains after timeout.
- E2E-005: mobile viewport and resize stay within viewport.
- E2E-006: keyboard opens/closes; focus returns to launcher.
- E2E-007: block script or frame via CSP; static hosted link remains.
- E2E-008: disabled QA widget cannot establish handshake.
- E2E-009: third-party cookies disabled; shell handshake works.
- E2E-010: record actual browser/version for Chrome, Edge, Firefox, Safari; unavailable browsers are pending, not pass.
Record console errors and status only, no credentials or session tokens. Functional conversation acceptance is a separate later gate. Browser fixture is not a customer installation.
