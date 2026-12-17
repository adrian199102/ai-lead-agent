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
