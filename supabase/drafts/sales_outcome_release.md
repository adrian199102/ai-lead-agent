# Part 10 sales outcome migration candidate
Status: awaiting explicit hosted migration approval. Production activation prohibited.
Exact SQL: supabase/drafts/sales_outcome_events.sql at commit f1b25cf5d3af9bdd3421f921237621f3d52c2d97, blob ce9c0b69ea57a1cd24eb8b4a90d1383c05776ebf.
CI: all four passed; full DB run 48531973514.
Hosted read-only preflight: table and both RPCs absent, no composite lead index, authenticated auth schema usage and auth.uid execute present.
Apply exact pinned SQL via hosted migration mechanism only after approval; reconcile actual migration timestamp into repository. Do not apply draft twice.
Post-apply: inspect RLS, grants, invoker/search_path, indexes, run rollback-only owner/admin, foreign tenant, unauthorized roles, replay/conflict, analytics tests; check advisors. Enable preview flag only after successful verification. Production flag remains off.
Known limitations: direct authenticated insert permitted under RLS; feature flag gates app only, not authorized Data API access. FK restricts deletion of referenced leads and auth users. Latest is insertion timestamp, UUID tie-break, not commit order. No revenue or time-window attribution. UI retry ID is in-memory.
Rollback if separately approved: disable preview flag, export/preserve any outcome records before destructive changes; drop metrics and recording RPCs, table, then composite index. Never silently delete business outcomes.
