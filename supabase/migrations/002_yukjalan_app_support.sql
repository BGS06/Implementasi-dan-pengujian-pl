-- 002_yukjalan_app_support.sql
-- Jalankan seluruh script ini di SQL Editor Supabase (https://supabase.com/dashboard -> SQL Editor)
-- untuk mengaktifkan:
-- 1. Kolom status & tujuan perjalanan pada tabel bookings
-- 2. Akses baca/tulis pada seluruh tabel YukJalan_SQL.sql (menonaktifkan RLS & memberi hak anon)

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'CONFIRMED',
  ADD COLUMN IF NOT EXISTS destination_name VARCHAR(120),
  ADD COLUMN IF NOT EXISTS destination_latitude NUMERIC(10,7),
  ADD COLUMN IF NOT EXISTS destination_longitude NUMERIC(10,7);

ALTER TABLE public.users DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.memberships DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.regular_memberships DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.vip_memberships DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.admins DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicles DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.gps_coordinates DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.cars DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.city_cars DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_cars DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.luxury_cars DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.electric_cars DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.motorcycles DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.scooter_motorcycles DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.sport_motorcycles DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.adventure_motorcycles DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.electric_motorcycles DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_methods DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.bank_transfer_payments DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.qris_payments DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.ewallet_payments DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings DISABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon, authenticated;
