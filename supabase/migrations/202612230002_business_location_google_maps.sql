-- Migration: Add business location & Google Maps link to public.tenants
-- Never edit previously applied migrations.

ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS business_address text,
  ADD COLUMN IF NOT EXISTS google_maps_url text;
