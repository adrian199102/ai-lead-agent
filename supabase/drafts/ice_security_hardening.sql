-- Defense in depth: trigger-only function is not a client RPC.
revoke execute on function public.website_chat_copy_contact() from public, anon, authenticated;
