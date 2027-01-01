# Production bootstrap — 2026-12-21

Status: **provisioned, not activated; schema installation pending validation/approval**.

## Environment separation

- Development: `ai-agent`, ref `rrpglnllrdvculbslxnn`.
- Production: `ai-agent-prod`, ref `sxtqlsbdhwppusilpfyg`, Orion Org, us-west-2, PostgreSQL 17, ACTIVE_HEALTHY.
- Operator authorized creation after the $0/month incremental quote. Creation succeeded without requesting payment or a plan upgrade. Immediately verified: public tables = 0, migrations = 0, auth.users = 0.
- No QA data, credentials or Auth users copied; no Vercel alias or env var changed.

## Bootstrap blocker and resolution plan

The initial hosted migration starts by altering four preexisting tables (leads, lead_state, messages, agent_runs). The CI-only reconstructed baseline is `supabase/tests/baseline.sql` (blob `3cce301182b3a6a19ee9d48b42caba7a87eca312`); it is an evidence source, not production-approved SQL. CI fake Auth schemas/users and QA fixture SQL must never be deployed. Prepare a dedicated schema-only baseline with explicit RLS and least-privilege grants from the outset, compare legacy constraints/defaults/grants/indexes against development, and validate complete replay in a disposable PostgreSQL/Supabase environment. Supabase Data API exposure defaults may differ between existing and new projects: verify actual role grants and RLS rather than assuming equivalence.

## Ordered migration manifest

Read-only verification against development `supabase_migrations.schema_migrations`: 40 entries, each with one stored SQL statement string; computed Git blob SHA-1 from the UTF-8 stored SQL and matched all 40 against actual repository file blob IDs. SHA-256 computed from the same hosted SQL bytes. This establishes content identity, not approval to execute or schema parity. Use one candidate per row in hosted order; do not glob migrations/drafts. Two candidates have different filename timestamps from their hosted version. No data export or row migration.

| Hosted version | Source file | Git blob SHA | SQL SHA-256 |
|---|---|---|---|
| 20261122122328 | `supabase/migrations/20261122122328_secure_existing_tables_and_tenant_foundation.sql` | `483065cfdad9062c0f9c6db1c010e33e7ebed03e` | `50ee997770e45c976f22e54cc9e67d3af2f578e2153cf6072c5c005f8a639f27` |
| 20261122122436 | `supabase/migrations/20261122122436_transactional_qualified_lead_rpc.sql` | `c1ad6a5fb4c10a41300d89453f4fbf8381485ce5` | `d64ddd9cb456b4d8d77e725bdd6e1e1a9e15990b28df63364c47114a954a1b01` |
| 20261122122636 | `supabase/migrations/20261122122636_tenant_scoped_read_policies.sql` | `d98fa4ee54467abf46499b88c5125453b5d26a11` | `cc34a36dbc8085f8b5e5322ce1b419e382d5b30003b36b8b0a0e2d8ad7bd18a3` |
| 20261123114232 | `supabase/migrations/20261123114232_workspace_invitation_roles.sql` | `2236816f2fe1ca875be97c6cf7e3fafbadacd3ba` | `6b6ecddaffe519ee8841338c01fbf2d9cc03e1d17ade216383f1ab689a616043` |
| 20261123121120 | `supabase/migrations/20261123121120_workspace_member_management_rbac.sql` | `8fc60d44799821e120ef3fee0566d47a57e2cb64` | `69835b1d18dc922eb8365351533015c399383ec761d71f15d7fdd314cbd0b319` |
| 20261123123933 | `supabase/migrations/20261123123933_phase2_qualification_policy_and_assessment_history.sql` | `cf1c8172b134eec467062c0a1edb640bc58e792d` | `0643d3e74ff2e323546ee8daa9cf8e4fe79deb9b1eda1602ec34b747e3f8f942` |
| 20261123124000 | `supabase/migrations/20261123124000_phase2_owner_admin_qualification_rule_configuration.sql` | `698ac59eca29a7689a29e16f618fda12aabb8cf5` | `af9a37bf1e6300babdd07a841c75d78937c74671b78b74f1d925600156ea6b81` |
| 20261124115224 | `supabase/migrations/20261124115224_append_inbound_lead_message.sql` | `dafed5b2af00f1bb49bd8ba47d42b25d3f1bf834` | `84e61104edca8710d0e6df6e3c6a11d5b380753ca294ea44ff475a732002971f` |
| 20261124120316 | `supabase/migrations/20261124120316_append_and_assess_inbound_message.sql` | `8af9f46c713338576e1da1ddcc7e6bc122af1c01` | `d8459c09e2072a162452dcd30de13008f9586590bc618060bf272b91b4b82ecf` |
| 20261124122111 | `supabase/migrations/20261124122111_automated_conversation_responses.sql` | `c2aa697a8e16d05a169839ee7124a621ceef942d` | `f7f214b9df924011466759e4531de469d2332e6c4e2549a668bf83feec6f6436` |
| 20261124124250 | `supabase/migrations/20261124124250_workspace_conversation_message_reads.sql` | `cf376bd51cd009aaf401cf217717ba30b524aec9` | `3dd10b150e24e12cc475884fb06a6f030c46c2aaac04e626f41c13fe8cc1c571` |
| 20261124124950 | `supabase/migrations/20261124124950_human_qualification_review.sql` | `bf9ff529cb1677dc94b1e27f63720c3768af2c3b` | `35f8b36eede8f8efe5647152c99adb1e0b94e456328967faa969d40019c3acfb` |
| 20261124125050 | `supabase/migrations/20261124125050_human_review_assessment_statuses.sql` | `97413b3f9868843e735cf6f73c3e046008ee47b9` | `9a0593048d979445bdda10029a361cc7db7b9ff079f4dba21d2274a036b89762` |
| 20261124130658 | `supabase/migrations/20261124130658_human_follow_up_management.sql` | `02707379f6cef2a3912da2d526fdc3c31baf5f19` | `52213320cd5f93c8047be1eee84109f5f5ac2a9fbafeed865748622f2771e88d` |
| 20261124133139 | `supabase/migrations/20261124133139_workspace_currency_settings.sql` | `5c3ba8ab7bc22d85c2229077d2debcd415e129d6` | `2378c3e1910cd567f17bbd8606436a9dae7bfde9b3d60de2c83d4b3b922ad818` |
| 20261125110719 | `supabase/migrations/20261125110719_shared_messaging_channel_metadata.sql` | `960cc456c452d17cdddea7a35db6cf7b358975ed` | `d048ce0424e42fe5508e637ed3451ce1aab1bb7bf610d5736932f93f98a4531d` |
| 20261125110954 | `supabase/migrations/20261125110954_website_chat_secure_sessions.sql` | `83196f193d3dc47197a82f3d501b80b3520b3a96` | `6c5176310794bdff3b7f9650f5714e26e52ce0463b514af69c787e751ed3f89c` |
| 20261125111007 | `supabase/migrations/20261125111007_website_chat_first_reply_and_replay.sql` | `8099fc4d615710896c34f180f79689c3a41d6056` | `928b7375e7c4f7dfa3838529a7ed3c341d06b77edd7003e1773a906206de378e` |
| 20261125111017 | `supabase/migrations/20261125111017_website_chat_session_throttle.sql` | `03cd9034ee3798c00bc8d72ab5810cd310381982` | `7b0f1c3087610af70f2fc1ce650cd5b87e2a9a4756370c42cdeb2337336f22e4` |
| 20261125111108 | `supabase/migrations/20261125111108_website_chat_owner_settings_policies.sql` | `b84ae9b193e65124d43bb93babe4dd5099655099` | `1d3cc17425e68ec9a146ccc77e6e5dfc2159d1655f72f29401db341df90b9cdc` |
| 20261125114304 | `supabase/migrations/20261125114304_website_chat_contact_preferences_and_consent.sql` | `f3e89a6fce579913f28de2a2539d9a7cc5ef911a` | `459e52bf8c3c1ffa546b1afa058c150e02681fe41e33941bc14730e1020a72d7` |
| 20261125121655 | `supabase/migrations/20261125121655_conversation_turns_foundation.sql` | `ef010b6b580db2227e0265aa81239e2c7f2e729e` | `e872ebd8105f92a36c14eae964d525d2df6d7ea2995dc3b52d3d9bfbdbf02220` |
| 20261125121837 | `supabase/migrations/20261125121837_conversation_reservation_context_release.sql` | `c73bdd969f4dfe2361adebb1a13f17184e9a897b` | `0ee3db9eb61f904a8efa9b5763e85b75426de807406c28bbea6ff8cc2a56126c` |
| 20261125121954 | `supabase/migrations/20261125121954_complete_conversation_turn.sql` | `fc3367e8b44714d06b551be636bb2df49f5090b0` | `08fd0e37f747c154645a11ae375c0d39383085c63bfa35e5cb74d66a859f2409` |
| 20261125122532 | `supabase/migrations/20261125122532_business_knowledge_context.sql` | `f6f38f3dd83bb3f80607176efa5de274f9604b1c` | `fc19ef4a9c95b9f827ae7baee13366f48b60cd2ea227e40d968eff4d8d82d552` |
| 20261130023041 | `supabase/migrations/20261130023041_workspace_rbac_security_hardening.sql` | `a17541d8050fff87c4ab4b5ee688a75a7f8d3de2` | `73e1d5cdea5fb3414f78ad8bc7607c7d357ce2a81bdd6cdbb653e16f8f41e433` |
| 20261201114010 | `supabase/migrations/20261201114010_password_recovery_foundation.sql` | `282037c7648c41a83cd96f86b374b51537135ae0` | `bed7fefa53ce1f0a4bdf2cfd1ba12c876a25eb2db6cdb3c59c5f55362e51c5c6` |
| 20261202112126 | `supabase/migrations/20261202112126_ice_guardrails_handover_monitoring_protocol.sql` | `dbb63ff826ba4b5d18f203f5c6fe2c4e964674e3` | `454c97a0193f306ea4ed5f8cdfb1a28f6db15384e0b20c2cc091c7dd8b0bcb83` |
| 20261202115556 | `supabase/migrations/20261202115556_ice_explicit_handover.sql` | `820f39e09fdc7fe37fa6e1444855c8dab5d82aa5` | `8714a8f84d34e15382179a62c05613d555637a54c629f5469544299f3bd7ef6f` |
| 20261207032953 | `supabase/migrations/20261202130000_business_knowledge_management.sql` | `8224df305f43a7d4e1b854c6d70f6393b7b77edb` | `15b62a8356c0996724d1d6480d1ed2512ba1aaf18255a974e7ae572edc9247cd` |
| 20261208123024 | `supabase/migrations/20261208130000_ice_reason_aware_handover.sql` | `88387ae34cf6d31771b30779d3ed91834f22cce0` | `7fc084336cbbfde3fcbe13c4b18d2e69c749bd4c37b508ad827e77b1278c5f4c` |
| 20261209120417 | `supabase/migrations/20261209120417_part9_sales_decision_readiness_monitoring.sql` | `fda32ffca474e30677010e07db9e832ba2b19996` | `e36a66e8f29aafcfe89bcbe6ef18b509353a56846d80b141eaade84634fafd93` |
| 20261210111203 | `supabase/migrations/20261210111203_part10_sales_outcome_tracking.sql` | `ce9c0b69ea57a1cd24eb8b4a90d1383c05776ebf` | `f2330d9883e47712332234048b57ddec3b7c3ba9a4e1c2b36cf0fc50bca1cea5` |
| 20261214095238 | `supabase/migrations/20261214095238_membership_authorization_locking.sql` | `40011a54018b9f35ad0cb640ee34a6e111a405e2` | `145a6a6983db0d55af610c94aa6c34f580d0a9d90c271ab9ce2823814d80a638` |
| 20261214100205 | `supabase/migrations/20261214100205_prd_sec_005_invitation_authorization_locking.sql` | `91251cd94fb94b78b586687998476dfdbc482383` | `77eb0cf963c850047b470b8702f822bad2ed46ecce80efe6d951d20fd57bb475` |
| 20261214101937 | `supabase/migrations/20261214101937_prd_sec_006_privileged_rpc_authorization_locking.sql` | `f0187c13956df83b7da9aa79fe93f944f4e3f099` | `48be921e7c0d5ccacd2f9799f21f5492d6a08013dfedac120a328b315959a1e8` |
| 20261215115943 | `supabase/migrations/20261215115943_prd_sec_008_active_session_enforcement.sql` | `36ff19579ca6dbf51fa4365a1fdf048a7494b977` | `540a672265d87acc4f881ba4ebd821eff5d6b41f70b94482e52d42d850a94206` |
| 20261216114335 | `supabase/migrations/20261216114335_prd_sec_010_api_extraction_enforcement.sql` | `325a00db950b44385c6158c806bbf69fb4d65a20` | `b2a9681d64ca0c42ffe5c9827ec93ab93aa1639693c905483f1475ff1a7cd33d` |
| 20261216123115 | `supabase/migrations/20261216123115_wid_002_widget_allowed_origins.sql` | `17f3daa9a5c947e4be03b8c3ecf91a8817e87256` | `c4a897d534788ee21eec8af61d91e7ea4106d9f2171dca43a29af70848e32a1b` |
| 20261217111611 | `supabase/migrations/20261217111611_wid_sec_001_003_widget_authorization_hardening.sql` | `a9daeea01947d49f73627302dbb87469fc8cfcb9` | `372b8001cc679dbf4908c64545ce1fa8e3147905b000f8af8615b42acad670fc` |

Other migration-directory files not selected (duplicates/alternate historical candidates; do not replay as additional migrations):
- `supabase/migrations/20261122_qualified_lead.sql`
- `supabase/migrations/20261122_tenant_read_policies.sql`
- `supabase/migrations/20261124000100_append_inbound_lead_message.sql`
- `supabase/migrations/20261124000200_append_and_assess_inbound_message.sql`
- `supabase/migrations/20261124000300_automated_conversation_responses.sql`
- `supabase/migrations/20261124000400_workspace_conversation_message_reads.sql`
- `supabase/migrations/20261124000500_human_qualification_review.sql`
- `supabase/migrations/20261124000600_human_review_assessment_statuses.sql`
- `supabase/migrations/20261124000700_human_follow_up_management.sql`
- `supabase/migrations/20261124000800_workspace_currency_settings.sql`
- `supabase/migrations/20261125000100_shared_messaging_channel_metadata.sql`

## Release execution gates

1. Review baseline + ordered migrations for data writes, environment-specific literals, extensions, Auth/Storage dependencies, security and rollback. Compare development catalog to resulting schema (tables, columns, constraints, indexes, functions, triggers, policies, ACLs and configured API schemas). Rehearse clean bootstrap and failure recovery in disposable DB with test-only fixtures, not on production.
2. Pin validated candidate and request explicit hosted production schema installation approval. Apply only to the new project, initially without Vercel connection; preserve version mapping and post-install evidence.
3. Verify no customer/QA data; audit RLS, tenant isolation, RPC permissions, direct REST/API deny/allow and advisors. Configure separate production-only credentials and Auth settings, SMTP/onboarding/recovery, monitoring, backups/restore, dependency and privacy/retention checks. Do not reuse development keys. See [release gates](release-gates.md).
4. Pilot scope and promotion remain separately gated: invite-only direct chat recommended, embedded/public activation deferred until applicable gates pass; no paid upgrades or model change without operator instruction.

## Clean-room rehearsal result — 2026-12-21

- PostgreSQL 17.12 disposable GitHub Actions runs `50783090070` and `50783294439` replayed all 40 verified SQL files successfully, with zero rows, zero Auth users/sessions, and RLS on every public application table. The first comparison found one effective RPC ACL difference: `anon` inherited EXECUTE on `public.create_business_workspace(text)` in clean replay, whereas development denies it. All other public catalog fingerprints and per-function effective ACLs matched.
- Candidate fix `supabase/production-bootstrap/post-replay-acl.sql` revokes EXECUTE from PUBLIC and anon only, preserving authenticated and service_role access. Historical SQL bytes unchanged. No hosted changes.
- **PASS** [rehearsal 50783479260](https://github.com/adrian199102/ai-lead-agent/actions/runs/50783479260) at commit `a4d18217feeb4bb83ede08ff1b70977ca850c05a`: hash check, exact ordered replay, empty data, RLS, per-public-RPC access and all nine catalog categories matched (23 relations, 190 columns, 124 constraints, 48 indexes, 44 functions, 132 public function role grants, 34 policies, 69 table role grants, 2 triggers).
- Candidate installation order: `supabase/production-bootstrap/legacy-baseline.sql`, exactly 40 rows of `manifest.tsv` in order, then `post-replay-acl.sql`. Scripts in `.github/workflows/production-bootstrap.yml` that create platform Auth stubs are for disposable CI only; never execute them on hosted Supabase. Two historical data backfills affect only existing businesses/sessions; the clean database remains empty after replay. No copied QA data.
- Limitation: PostgreSQL rehearsal models platform Auth functions/roles; it is not actual hosted Supabase Auth/PostgREST verification. Public catalog fingerprint excludes private-schema function definitions and ACLs, platform schemas, default privileges and API exposure config; verify those on hosted production and run tenant isolation/smoke tests before activation. Production recheck still zero public application tables and zero Auth users.
- **Pending explicit hosted schema installation approval.** Do not connect production Vercel environment, create users, or activate traffic as part of schema installation.

## Hosted installation checkpoint — 2026-12-21

- Operator instructed proceeding after explicit request to install validated commit `a4d18217feeb4bb83ede08ff1b70977ca850c05a`. All 40 pinned file blobs and SQL hashes reverified against hosted development history. Initial production project was ACTIVE_HEALTHY with zero public tables and migrations.
- Applied legacy baseline plus first four historical migrations using Supabase migration API on production ref `sxtqlsbdhwppusilpfyg`. Verified hosted migration ledger:
  - 20261221104852 prod_bootstrap_legacy_baseline
  - 20261221104901 prod_replay_20261122122328_secure_existing_tables_and_tenant_foundation
  - 20261221104904 prod_replay_20261122122436_transactional_qualified_lead_rpc
  - 20261221104907 prod_replay_20261122122636_tenant_scoped_read_policies
  - 20261221104910 prod_replay_20261123114232_workspace_invitation_roles
- Fifth migration, hosted-source version `20261123121120_workspace_member_management_rbac`, returned `status: declined`; stop, do not retry/bypass without operator approval. This creates scoped workspace member management RPCs, including authorized member removal; it does not execute any removal. Verified only five migration ledger rows and eight empty RLS-enabled public tables after stop. Resume at fifth historical file after fresh explicit approval and ledger/hash checks; do not reapply completed steps.
- No production traffic, data import, env changes or paid upgrade. Hosted schema, catalog and security verification still incomplete.

## Hosted production installation completed — 2026-12-21

- Operator approved resume. Completed remaining 36 historical migrations and the final `prod_bootstrap_post_replay_acl` using the pinned validated candidate `a4d18217feeb4bb83ede08ff1b70977ca850c05a`.
- Hosted production ref `sxtqlsbdhwppusilpfyg`: 42 migration ledger rows; all 40 replayed historical SQL strings exactly match the verified development SHA-256 manifest. All 9 public catalog category fingerprints match development: 23 relations, 190 columns, 124 constraints, 48 indexes, 44 functions, 132 role/function checks, 34 policies, 69 table ACL checks, 2 triggers. All 23 public application tables have RLS and zero rows. Auth users=0, sessions=0; anon cannot execute workspace creation.
- Private application schemas `app_private`, `ice_private`, `private`: 5 additional category fingerprints matched development (4 function definitions, 12 function role checks, 9 schema role checks, 2 table/RLS/owner entries, 6 table role checks). This does not compare all private table columns/constraints/indexes or platform schemas.
- Production security advisor: 0 ERROR; 15 authenticated SECURITY DEFINER warnings and 10 intentional deny-by-default RLS no-policy informational findings. Warnings still require explicit risk disposition and hosted runtime tests, not automatic acceptance. See [authenticated function advisory](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable).
- No application data or Auth users imported, no Vercel alias/env changes, no public activation, no paid plan changes. Next gate: enforce production onboarding/auth settings, credential scoping, controlled hosted REST/RPC tenant-isolation smoke tests, operational and privacy controls, explicit release approval.

### Installed ledger names and stored SQL hashes

- `prod_bootstrap_legacy_baseline` — stored SQL SHA-256 `772207374a7529f70a0ce1d77c83b5c61e692c7d2f14f6c6cdf31600d66dd12a`
- `prod_replay_20261122122328_secure_existing_tables_and_tenant_foundation` — stored SQL SHA-256 `50ee997770e45c976f22e54cc9e67d3af2f578e2153cf6072c5c005f8a639f27`
- `prod_replay_20261122122436_transactional_qualified_lead_rpc` — stored SQL SHA-256 `d64ddd9cb456b4d8d77e725bdd6e1e1a9e15990b28df63364c47114a954a1b01`
- `prod_replay_20261122122636_tenant_scoped_read_policies` — stored SQL SHA-256 `cc34a36dbc8085f8b5e5322ce1b419e382d5b30003b36b8b0a0e2d8ad7bd18a3`
- `prod_replay_20261123114232_workspace_invitation_roles` — stored SQL SHA-256 `6b6ecddaffe519ee8841338c01fbf2d9cc03e1d17ade216383f1ab689a616043`
- `prod_replay_20261123121120_workspace_member_management_rbac` — stored SQL SHA-256 `69835b1d18dc922eb8365351533015c399383ec761d71f15d7fdd314cbd0b319`
- `prod_replay_20261123123933_phase2_qualification_policy_and_assessment_history` — stored SQL SHA-256 `0643d3e74ff2e323546ee8daa9cf8e4fe79deb9b1eda1602ec34b747e3f8f942`
- `prod_replay_20261123124000_phase2_owner_admin_qualification_rule_configuration` — stored SQL SHA-256 `af9a37bf1e6300babdd07a841c75d78937c74671b78b74f1d925600156ea6b81`
- `prod_replay_20261124115224_append_inbound_lead_message` — stored SQL SHA-256 `84e61104edca8710d0e6df6e3c6a11d5b380753ca294ea44ff475a732002971f`
- `prod_replay_20261124120316_append_and_assess_inbound_message` — stored SQL SHA-256 `d8459c09e2072a162452dcd30de13008f9586590bc618060bf272b91b4b82ecf`
- `prod_replay_20261124122111_automated_conversation_responses` — stored SQL SHA-256 `f7f214b9df924011466759e4531de469d2332e6c4e2549a668bf83feec6f6436`
- `prod_replay_20261124124250_workspace_conversation_message_reads` — stored SQL SHA-256 `3dd10b150e24e12cc475884fb06a6f030c46c2aaac04e626f41c13fe8cc1c571`
- `prod_replay_20261124124950_human_qualification_review` — stored SQL SHA-256 `35f8b36eede8f8efe5647152c99adb1e0b94e456328967faa969d40019c3acfb`
- `prod_replay_20261124125050_human_review_assessment_statuses` — stored SQL SHA-256 `9a0593048d979445bdda10029a361cc7db7b9ff079f4dba21d2274a036b89762`
- `prod_replay_20261124130658_human_follow_up_management` — stored SQL SHA-256 `52213320cd5f93c8047be1eee84109f5f5ac2a9fbafeed865748622f2771e88d`
- `prod_replay_20261124133139_workspace_currency_settings` — stored SQL SHA-256 `2378c3e1910cd567f17bbd8606436a9dae7bfde9b3d60de2c83d4b3b922ad818`
- `prod_replay_20261125110719_shared_messaging_channel_metadata` — stored SQL SHA-256 `d048ce0424e42fe5508e637ed3451ce1aab1bb7bf610d5736932f93f98a4531d`
- `prod_replay_20261125110954_website_chat_secure_sessions` — stored SQL SHA-256 `6c5176310794bdff3b7f9650f5714e26e52ce0463b514af69c787e751ed3f89c`
- `prod_replay_20261125111007_website_chat_first_reply_and_replay` — stored SQL SHA-256 `928b7375e7c4f7dfa3838529a7ed3c341d06b77edd7003e1773a906206de378e`
- `prod_replay_20261125111017_website_chat_session_throttle` — stored SQL SHA-256 `7b0f1c3087610af70f2fc1ce650cd5b87e2a9a4756370c42cdeb2337336f22e4`
- `prod_replay_20261125111108_website_chat_owner_settings_policies` — stored SQL SHA-256 `1d3cc17425e68ec9a146ccc77e6e5dfc2159d1655f72f29401db341df90b9cdc`
- `prod_replay_20261125114304_website_chat_contact_preferences_and_consent` — stored SQL SHA-256 `459e52bf8c3c1ffa546b1afa058c150e02681fe41e33941bc14730e1020a72d7`
- `prod_replay_20261125121655_conversation_turns_foundation` — stored SQL SHA-256 `e872ebd8105f92a36c14eae964d525d2df6d7ea2995dc3b52d3d9bfbdbf02220`
- `prod_replay_20261125121837_conversation_reservation_context_release` — stored SQL SHA-256 `0ee3db9eb61f904a8efa9b5763e85b75426de807406c28bbea6ff8cc2a56126c`
- `prod_replay_20261125121954_complete_conversation_turn` — stored SQL SHA-256 `08fd0e37f747c154645a11ae375c0d39383085c63bfa35e5cb74d66a859f2409`
- `prod_replay_20261125122532_business_knowledge_context` — stored SQL SHA-256 `fc19ef4a9c95b9f827ae7baee13366f48b60cd2ea227e40d968eff4d8d82d552`
- `prod_replay_20261130023041_workspace_rbac_security_hardening` — stored SQL SHA-256 `73e1d5cdea5fb3414f78ad8bc7607c7d357ce2a81bdd6cdbb653e16f8f41e433`
- `prod_replay_20261201114010_password_recovery_foundation` — stored SQL SHA-256 `bed7fefa53ce1f0a4bdf2cfd1ba12c876a25eb2db6cdb3c59c5f55362e51c5c6`
- `prod_replay_20261202112126_ice_guardrails_handover_monitoring_protocol` — stored SQL SHA-256 `454c97a0193f306ea4ed5f8cdfb1a28f6db15384e0b20c2cc091c7dd8b0bcb83`
- `prod_replay_20261202115556_ice_explicit_handover` — stored SQL SHA-256 `8714a8f84d34e15382179a62c05613d555637a54c629f5469544299f3bd7ef6f`
- `prod_replay_20261207032953_business_knowledge_management` — stored SQL SHA-256 `15b62a8356c0996724d1d6480d1ed2512ba1aaf18255a974e7ae572edc9247cd`
- `prod_replay_20261208123024_ice_reason_aware_handover` — stored SQL SHA-256 `7fc084336cbbfde3fcbe13c4b18d2e69c749bd4c37b508ad827e77b1278c5f4c`
- `prod_replay_20261209120417_part9_sales_decision_readiness_monitoring` — stored SQL SHA-256 `e36a66e8f29aafcfe89bcbe6ef18b509353a56846d80b141eaade84634fafd93`
- `prod_replay_20261210111203_part10_sales_outcome_tracking` — stored SQL SHA-256 `f2330d9883e47712332234048b57ddec3b7c3ba9a4e1c2b36cf0fc50bca1cea5`
- `prod_replay_20261214095238_membership_authorization_locking` — stored SQL SHA-256 `145a6a6983db0d55af610c94aa6c34f580d0a9d90c271ab9ce2823814d80a638`
- `prod_replay_20261214100205_prd_sec_005_invitation_authorization_locking` — stored SQL SHA-256 `77eb0cf963c850047b470b8702f822bad2ed46ecce80efe6d951d20fd57bb475`
- `prod_replay_20261214101937_prd_sec_006_privileged_rpc_authorization_locking` — stored SQL SHA-256 `48be921e7c0d5ccacd2f9799f21f5492d6a08013dfedac120a328b315959a1e8`
- `prod_replay_20261215115943_prd_sec_008_active_session_enforcement` — stored SQL SHA-256 `540a672265d87acc4f881ba4ebd821eff5d6b41f70b94482e52d42d850a94206`
- `prod_replay_20261216114335_prd_sec_010_api_extraction_enforcement` — stored SQL SHA-256 `b2a9681d64ca0c42ffe5c9827ec93ab93aa1639693c905483f1475ff1a7cd33d`
- `prod_replay_20261216123115_wid_002_widget_allowed_origins` — stored SQL SHA-256 `c4a897d534788ee21eec8af61d91e7ea4106d9f2171dca43a29af70848e32a1b`
- `prod_replay_20261217111611_wid_sec_001_003_widget_authorization_hardening` — stored SQL SHA-256 `372b8001cc679dbf4908c64545ce1fa8e3147905b000f8af8615b42acad670fc`
- `prod_bootstrap_post_replay_acl` — stored SQL SHA-256 `3986b21687cb9912805c63ddab8bed300ca5c9cc9b4aead802772ee18f7bf394`


## December 30 — clean schema-only Part 13 continuation rehearsal (development evidence only)

- Starting pinned HEAD 59cc2641d4c0c1550b26adac764718836388810b, all seven triggered CI PASS. Development ACTIVE_HEALTHY. Read-only hosted migration metadata independently returned exactly 52 ordered versions through 20261227115921; each contained one stored SQL string. SHA-256 of all 52 hosted strings matched the exact pinned repository file bytes (40 base manifest rows including two historical filename aliases; 12 Part 13 continuation rows). No hosted SQL contents, credentials or data exported.
- New `part13-manifest.tsv` under `supabase/production-bootstrap/` pins the 12 archived development-approved continuations separately from the historical 40-row manifest and baseline/ACL reconciliation. Production bootstrap workflow now validates historical catalog, then replays the 12 in strictly ordered, hash-checked, disposable PostgreSQL without any test fixtures. Final `part13-release-catalog.sql` verifies 23 public + 14 private RLS-enabled empty application tables, empty auth users/sessions, exact 17 authenticated SECURITY DEFINER signatures/role ACLs/empty search_path/active-session source references, exact 22 Part 13 public wrapper signatures/ACLs, 22 reviewed deny-by-default table/column ACLs (billing service direct access denied), and private billing helpers denied to client/service roles.
- This is a clean-room release rehearsal, not a hosted migration or security approval. Keep the existing historical production installation record intact; no production project was accessed on Dec 30, so current production ledger, drift, environment config, and advisor state are NOT reverified. Before any production schema continuation, require explicit exact pinned operator authorization and separately recheck actual target/ledger, backup/restore, dependency/authorization compatibility, RLS/Data API exposure, environment isolation and rollback strategy. Never glob migrations/drafts or run CI platform stubs/fixtures on hosted infrastructure.
- No runtime files, grants, migrations or flags changed. Local PostgreSQL unavailable; workflow shell syntax and exact file hash checks available locally, disposable CI is authoritative for SQL replay. No paid access, trial enforcement, production traffic or promotion permitted.
