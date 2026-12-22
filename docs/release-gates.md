# Part 11 release gates — 2026-12-16
Production HOLD. Development continuation does not waive release gates.

| Gate | Evidence / status | Required before external beta |
|---|---|---|
| SEC010 concurrency | CON001–006 and CON008 persistence pass; CON007 hosted closure pending | Controlled fixture closure; operational reconciliation and retention policy |
| SEC011 privileged RPC | 14 catalog checks; prior authorization regressions | Review behavioral evidence and explicit residual-risk acceptance |
| SEC011 RLS | Nine intentional deny-by-default tables verified | Preserve ACLs and regression |
| SEC009 leaked passwords | Disabled | Enable or explicitly approve documented compensating controls |
| SEC009 SMTP | User deferred | External recipient delivery, sender verification, rate limits and recovery acceptance |
| SEC007 abuse | CAPTCHA deferred; native Auth bypass of app admission remains | Provider-side abuse controls and explicit residual-risk decision |
| SEC008 recovery | Browser recovery passed; original JWT replay pending | Direct replay and post-policy-change Auth enforcement |
| SEC012 environment | Shared development fixtures retained | Separate production credentials/data, inventory and verify no QA fixtures exposed |
| SEC012 operations | Preview only | Backup/restore exercise, monitoring, incident response, rollback, retention and privacy review |
| Part12 distribution | Requirements documented | Verified browser/platform matrix, hosted fallback, secure embed and consent acceptance |

Do not delete QA fixtures or alter production aliases. Revoke dedicated QA bypass after testing, not unrelated bypasses. Never publish secrets. No additional LLMs. No paid upgrades without approval.

Part12 development can proceed in isolated feature work with production gates open; no customer launch or production promotion implied.


## Production fast-track assessment — 2026-12-21
- Operator UAT and hosted Data API read isolation (18/18) accepted; embedded origin rejection and direct fallback independently observed. Rollback-only synthetic two-widget test on existing development project: positive session binding for both tenants, A token rejected at B widget and B token rejected at A widget by website_chat_send (42501 Session unavailable). Guarded and legacy conversation reservation paths each passed positive controls and both swapped-token negatives; no negative turns or accounted tokens. All temporary rows rolled back; independent post-check: A 1 widget/6 sessions/9 leads/27 messages, B 0 widgets/0 sessions/2 leads/2 messages. This is hosted database RPC evidence, not two-widget end-to-end HTTP replay. No app model invocation, permanent data or config change.
- Expanded compact mobile CI run 50779478172: Chromium/Firefox pass; WebKit browser dependency installation still running at observation. Physical/mobile-host UAT remains open. Prior three-engine browser QA passed earlier UI-fix commit. Do not hide unfinished CI.
- Current Supabase security advisor: zero ERROR; 15 authenticated SECURITY DEFINER warnings, one leaked-password protection warning, ten deny-by-default RLS informational findings. New setter set_widget_allowed_origins has anonymous execute denied, empty search_path, auth.uid and active-session checks, locked owner/admin membership and exact origin validation. Catalog evidence only; no waiver. See https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection and https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable.
- Supabase inventory shows only current development ai-agent project, which contains QA fixtures; separate clean production project is a critical-path requirement. Existing Vercel production deployments exist but are not promotion of this feature head. Do not rewire production aliases or publish QA data. Ask operator for organization/cost and environment provisioning approval. Use schema migrations only, never copy QA users/rows/keys. Verify migrations, credentials scoped per environment, default deny, and smoke tests before promotion.
- Recommended accelerated scope (pending operator decision): controlled invite-only pilot using Direct Chat Link, with public self-service signup, native messaging channels, and platform-specific integration claims deferred. Keep embedded/floating preview guards until their remaining release criteria are met. An invite-only pilot still requires enforceable admission, password/security risk disposition, SMTP or verified controlled onboarding/recovery method, current dependency audit, backup/restore, rollback, monitoring and privacy/retention decision. Do not treat scope reduction as approval to waive the gates above. Separate production setup, validation, and an explicit promotion approval remain required.
- No paid upgrade, production activation, production credential creation, or model change performed.

## Production environment provisioned — 2026-12-21
- Operator approved $0/month incremental project creation in Orion Org. `ai-agent-prod` (`sxtqlsbdhwppusilpfyg`) is ACTIVE_HEALTHY in us-west-2; zero public application tables, hosted migrations and Auth users verified. No payment request, QA import, Vercel changes or activation.
- All 40 development hosted migration SQL strings exactly match repository file blobs (including two differing source filename timestamps). Ordered manifest, baseline gap and clean-room rehearsal requirements: [production-bootstrap.md](production-bootstrap.md). Do not glob historical variants or deploy CI-only fixtures.
- Production schema installation, environment-scoped credentials, security/operational gates, pilot scope and explicit release approval remain pending. The earlier single-project inventory above is superseded by this provisioning record.

## Hosted production schema installed — 2026-12-21
- `ai-agent-prod` now contains all 40 verified historical migrations plus baseline and ACL reconciliation (42 ledger entries); 9 public and 5 private catalog fingerprint groups matched development. All 23 public tables RLS-enabled and empty; zero Auth users/sessions. Anonymous workspace creation denied. [Detailed evidence and ledger](production-bootstrap.md).
- Hosted security advisor: 0 ERROR, 15 authenticated SECURITY DEFINER WARN, 10 deny-by-default RLS no-policy INFO. Risk disposition, real hosted Auth/Data API tenant isolation, environment-scoped application configuration, monitoring/backup/restore, privacy/retention and explicit pilot release decision remain pending. No QA import or production traffic activation.
