-- Production bootstrap candidate: reconcile the one observed public RPC ACL mismatch.
-- Match validated development permissions; do not modify historical migration bytes.
-- Rehearsal run 50783294439 showed anon EXECUTE inherited on this function.
BEGIN;
REVOKE EXECUTE ON FUNCTION public.create_business_workspace(text) FROM PUBLIC, anon;
COMMIT;
