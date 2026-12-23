-- ===========================================================================
-- Fix: trigger functions that write to audit/history tables were refused by
-- row-level security, e.g.
--   42501  new row violates row-level security policy for table "promotion_activity"
--   42501  new row violates row-level security policy for table "promotion_status_history"
-- ===========================================================================
--
-- WHY
--
-- These history/derived tables are read-only for users on purpose: no insert
-- or update policy, "the trigger writes it". But the trigger functions below
-- were created without SECURITY DEFINER, so they run as the signed-in user,
-- who has no write right. Any write the app makes directly with the user's
-- session therefore fails:
--   - creating, editing, pausing or archiving a campaign (promotions)
--   - saving loyalty settings (loyalty_settings)
-- The two loyalty/redemption triggers only work today because they are
-- reached through SECURITY DEFINER functions; they are fixed the same way so
-- a direct write never breaks them.
--
-- Each function now runs as its owner, like the existing
-- sweep_promotion_statuses(). Users still cannot write to these tables
-- directly: no insert/update policies are added.
--
-- Safe to run more than once. Run it in the Supabase SQL editor.
-- ===========================================================================

begin;

do $$
declare
  fn text;
begin
  foreach fn in array array[
    'log_promotion_activity',
    'log_promotion_status_change',
    'log_loyalty_settings_change',
    'bump_promotion_redemption_counts',
    'apply_loyalty_entry_to_wallet'
  ]
  loop
    if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
               where n.nspname = 'public' and p.proname = fn and p.pronargs = 0) then
      execute format('alter function public.%I() security definer', fn);
      execute format('alter function public.%I() set search_path = public, pg_temp', fn);
      -- Only their triggers should call them.
      execute format('revoke execute on function public.%I() from public, anon, authenticated', fn);
      raise notice 'fixed %', fn;
    else
      raise notice 'skipped % (not found)', fn;
    end if;
  end loop;
end;
$$;

commit;

-- Check it: every row should show prosecdef = true
-- select proname, prosecdef from pg_proc
-- where proname in ('log_promotion_activity','log_promotion_status_change',
--   'log_loyalty_settings_change','bump_promotion_redemption_counts','apply_loyalty_entry_to_wallet');
