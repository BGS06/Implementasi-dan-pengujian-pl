import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://iplajbwrvmguasksocxv.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-key';

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: { persistSession: false },
  global: {
    // Nonaktifkan Next.js fetch cache agar query ke Supabase selalu membaca data terbaru
    fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' })
  }
});

/**
 * Supabase dianggap terkonfigurasi bila URL & anon key tersedia
 * dan bukan nilai placeholder.
 */
export const isSupabaseConfigured = (): boolean => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || supabaseUrl;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return Boolean(url) && !url.includes('placeholder') && Boolean(key) && key !== 'placeholder-key';
};
