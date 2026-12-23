-- Customers can be saved with a mobile number only; email becomes optional.
-- Safe to run more than once. Empty strings are stored as NULL, so the
-- unique email rule (if any) still only applies to real addresses.
alter table public.customer_profiles alter column email drop not null;

update public.customer_profiles set email = null where email is not null and btrim(email) = '';
