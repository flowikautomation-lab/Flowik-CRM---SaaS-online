-- Add meeting link + meeting/slot distinction to appointments, and customizable design JSON to booking_links

ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS meeting_url text,
  ADD COLUMN IF NOT EXISTS appointment_type text NOT NULL DEFAULT 'horario';

ALTER TABLE public.booking_links
  ADD COLUMN IF NOT EXISTS design jsonb NOT NULL DEFAULT '{}'::jsonb;
