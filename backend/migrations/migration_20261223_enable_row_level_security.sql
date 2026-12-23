-- Enable Row Level Security on every table.
--
-- BEFORE applying: the deployed backend must use the service role key. With the
-- anon key every query returns no rows afterwards, and nobody can log in.
-- Safe to re-run.

BEGIN;

-- =========================================
-- Row Level Security
-- =========================================
-- Only the backend reads and writes these tables, with the service role key,
-- which bypasses Row Level Security. Enabling it with no policies closes the
-- public Supabase API to the anon and authenticated keys.

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profile ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.asset_type ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.asset ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.asset_type_field ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.asset_spec_value ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.asset_loan ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.asset_loan_extension_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.asset_loan_item ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.software_license ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.license_link_asset ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_log ENABLE ROW LEVEL SECURITY;

COMMIT;
