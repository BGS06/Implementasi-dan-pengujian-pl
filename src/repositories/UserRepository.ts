import { randomBytes, scryptSync, timingSafeEqual } from 'crypto';
import { User } from '@/domain/models/User';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';

/** Hash password dengan scrypt (format: scrypt$salt$hash). */
export function hashPassword(plain: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(plain, salt, 32).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPasswordHash(plain: string, stored: string): boolean {
  if (!stored) return false;
  if (stored.startsWith('scrypt$')) {
    const [, salt, hash] = stored.split('$');
    const candidate = scryptSync(plain, salt, 32);
    const expected = Buffer.from(hash, 'hex');
    return expected.length === candidate.length && timingSafeEqual(expected, candidate);
  }
  // Kompatibilitas data lama / data uji (password disimpan apa adanya)
  return stored === plain;
}

async function nextSequentialId(table: string, column: string, prefix: string, pad: number): Promise<string> {
  const { data, error } = await supabase.from(table).select(column).like(column, `${prefix}%`);
  if (error) throw new Error(error.message);
  const max = (data ?? []).reduce((acc: number, row: Record<string, unknown>) => {
    const n = parseInt(String(row[column]).slice(prefix.length), 10);
    return Number.isFinite(n) && n > acc ? n : acc;
  }, 0);
  return `${prefix}${String(max + 1).padStart(pad, '0')}`;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapUser(data: any): User {
  const customer = Array.isArray(data.customers) ? data.customers[0] : data.customers;
  const membership = customer
    ? Array.isArray(customer.memberships)
      ? customer.memberships[0]
      : customer.memberships
    : null;
  const tier = data.role === 'ADMIN' ? 'ADMIN' : membership?.tier_name || 'REGULAR';
  return new User(data.id, data.name, data.email, data.role, tier, '', data.password_hash);
}

const USER_SELECT = 'id, name, email, password_hash, role, customers(loyalty_points, memberships(tier_name))';

export class UserRepository {
  async findByEmail(email: string): Promise<User | null> {
    if (!isSupabaseConfigured()) return null;

    const { data, error } = await supabase
      .from('users')
      .select(USER_SELECT)
      .ilike('email', email.trim())
      .maybeSingle();

    if (error) {
      console.error('[UserRepository] findByEmail:', error.message);
      throw new Error(`Gagal membaca tabel users: ${error.message}`);
    }
    return data ? mapUser(data) : null;
  }

  async findById(id: string): Promise<User | null> {
    if (!isSupabaseConfigured()) return null;
    const { data, error } = await supabase.from('users').select(USER_SELECT).eq('id', id).maybeSingle();
    if (error || !data) return null;
    return mapUser(data);
  }

  /**
   * Mendaftarkan user baru ke Supabase mengikuti skema YukJalan_SQL.sql:
   * users -> customers (+ memberships & regular_memberships) atau admins.
   */
  async create(params: {
    name: string;
    email: string;
    password: string;
    role: 'CUSTOMER' | 'ADMIN';
    driverLicenseNumber?: string;
  }): Promise<User> {
    if (!isSupabaseConfigured()) {
      throw new Error('Supabase belum dikonfigurasi. Periksa NEXT_PUBLIC_SUPABASE_URL & NEXT_PUBLIC_SUPABASE_ANON_KEY di .env');
    }

    const newId = await nextSequentialId('users', 'id', 'U', 3);
    const passwordHash = hashPassword(params.password);

    const { error: userErr } = await supabase.from('users').insert({
      id: newId,
      name: params.name,
      email: params.email.trim().toLowerCase(),
      password_hash: passwordHash,
      role: params.role
    });
    if (userErr) throw new Error(`Gagal menyimpan user: ${userErr.message}`);

    try {
      if (params.role === 'CUSTOMER') {
        // Setiap customer memiliki baris membership sendiri (default REGULAR)
        const membershipId = await nextSequentialId('memberships', 'id', 'MB', 3);
        const { error: mErr } = await supabase.from('memberships').insert({ id: membershipId, tier_name: 'REGULAR' });
        if (mErr) throw new Error(mErr.message);
        const { error: rErr } = await supabase.from('regular_memberships').insert({ membership_id: membershipId });
        if (rErr) throw new Error(rErr.message);

        const { error: cErr } = await supabase.from('customers').insert({
          user_id: newId,
          driver_license_number: params.driverLicenseNumber?.trim() || `SIM-PENDING-${newId}`,
          membership_id: membershipId,
          loyalty_points: 0
        });
        if (cErr) throw new Error(cErr.message);
      } else {
        const { error: aErr } = await supabase.from('admins').insert({ user_id: newId, department: 'Operasional' });
        if (aErr) throw new Error(aErr.message);
      }
    } catch (err) {
      // Rollback sederhana agar tidak ada user "yatim" tanpa subclass
      await supabase.from('users').delete().eq('id', newId);
      throw new Error(`Gagal menyimpan data ${params.role.toLowerCase()}: ${(err as Error).message}`);
    }

    return new User(newId, params.name, params.email, params.role, 'REGULAR', '', passwordHash);
  }
}
