import { supabase } from './supabase';

/** Menghasilkan ID berurutan seperti U011, MB011, P016, B016 sesuai kolom VARCHAR(10). */
export async function nextSequentialId(
  table: string,
  column: string,
  prefix: string,
  pad: number
): Promise<string> {
  const { data, error } = await supabase.from(table).select(column).like(column, `${prefix}%`);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as unknown as Record<string, unknown>[];
  const max = rows.reduce((acc, row) => {
    const n = parseInt(String(row[column]).slice(prefix.length), 10);
    return Number.isFinite(n) && n > acc ? n : acc;
  }, 0);
  return `${prefix}${String(max + 1).padStart(pad, '0')}`;
}
