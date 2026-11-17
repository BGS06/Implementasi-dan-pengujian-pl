import { User } from '@/domain/models/User';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { hashPassword } from '@/lib/password';
import { nextSequentialId } from '@/lib/id';
import { MembershipTier } from '@/domain/interfaces';

export { hashPassword, verifyPasswordHash } from '@/lib/password';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function one(rel: any): any {
  return Array.isArray(rel) ? rel[0] ?? null : rel ?? null;
}

function fallbackTierFromMembershipId(membershipId?: string | null): MembershipTier {
  // Sesuai YukJalan_SQL.sql: MB006..MB010 adalah VIP
  if (membershipId && /^MB0(0[6-9]|10)$/.test(membershipId)) return 'VIP';
  return 'REGULAR';
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapUser(data: any): User {
  const customer = one(data.customers);
  const membership = one(customer?.memberships);
  const tier =
    data.role === 'ADMIN'
      ? 'ADMIN'
      : membership?.tier_name || fallbackTierFromMembershipId(customer?.membership_id);
  return new User(
    data.id,
    data.name,
    data.email,
    data.role,
    tier,
    '',
    data.password_hash,
    Number(customer?.loyalty_points ?? 0),
    customer?.driver_license_number ?? ''
  );
}

const USER_SELECT =
  'id, name, email, password_hash, role, customers(driver_license_number, loyalty_points, membership_id, memberships(tier_name))';

export interface CustomerSummary {
  id: string;
  name: string;
  email: string;
  driverLicenseNumber: string;
  membershipId: string;
  membershipTier: MembershipTier;
  loyaltyPoints: number;
}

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

  // Pencarian dinamis untuk Email atau Nomor HP (disimpan sebagai <digits>@yukjalan.id)
  async findByIdentifier(identifier: string): Promise<User | null> {
    if (!isSupabaseConfigured()) return null;

    const clean = identifier.trim().toLowerCase();
    const emailQuery = clean.includes('@') ? clean : `${clean.replace(/\D/g, '')}@yukjalan.id`;

    const { data, error } = await supabase
      .from('users')
      .select(USER_SELECT)
      .ilike('email', emailQuery)
      .maybeSingle();

    if (error) {
      console.error('[UserRepository] findByIdentifier:', error.message);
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

  async findAllCustomers(): Promise<CustomerSummary[]> {
    if (!isSupabaseConfigured()) return [];
    const { data, error } = await supabase
      .from('customers')
      .select('user_id, driver_license_number, loyalty_points, membership_id, users(name, email), memberships(tier_name)')
      .order('user_id', { ascending: true });
    if (error || !data) return [];

    return data.map((row) => {
      const u = one(row.users);
      const m = one(row.memberships);
      const tier = m?.tier_name ? (m.tier_name === 'VIP' ? 'VIP' : 'REGULAR') : fallbackTierFromMembershipId(row.membership_id);
      return {
        id: row.user_id,
        name: u?.name ?? row.user_id,
        email: u?.email ?? '',
        driverLicenseNumber: row.driver_license_number,
        membershipId: row.membership_id,
        membershipTier: tier as MembershipTier,
        loyaltyPoints: Number(row.loyalty_points ?? 0)
      };
    });
  }

  async addLoyaltyPoints(userId: string, delta: number): Promise<number> {
    if (!isSupabaseConfigured()) return 0;
    const { data, error } = await supabase
      .from('customers')
      .select('loyalty_points')
      .eq('user_id', userId)
      .maybeSingle();
    if (error || !data) return 0;

    const nextPoints = Math.max(0, Number(data.loyalty_points ?? 0) + delta);
    await supabase.from('customers').update({ loyalty_points: nextPoints }).eq('user_id', userId);
    return nextPoints;
  }

  async updateCustomerMembership(
    userId: string,
    targetTier: MembershipTier,
    pointCost = 0
  ): Promise<{ membershipTier: MembershipTier; loyaltyPoints: number }> {
    if (!isSupabaseConfigured()) throw new Error('Supabase belum dikonfigurasi');

    const { data: cust, error } = await supabase
      .from('customers')
      .select('membership_id, loyalty_points')
      .eq('user_id', userId)
      .maybeSingle();
    if (error || !cust) throw new Error('Data pelanggan tidak ditemukan');

    const currentPoints = Number(cust.loyalty_points ?? 0);
    if (pointCost > 0 && currentPoints < pointCost) {
      throw new Error(`Poin loyalitas belum cukup (butuh ${pointCost} poin, tersedia ${currentPoints} poin).`);
    }

    const membershipId = cust.membership_id;
    const { data: updatedMem, error: updErr } = await supabase
      .from('memberships')
      .update({ tier_name: targetTier })
      .eq('id', membershipId)
      .select('id')
      .maybeSingle();
    if (updErr) {
      if (/row-level security/i.test(updErr.message)) {
        throw new Error('Update memberships diblokir RLS Supabase. Jalankan supabase/migrations/002_yukjalan_app_support.sql di SQL Editor Supabase.');
      }
      throw new Error(updErr.message);
    }
    if (!updatedMem) {
      throw new Error('Gagal memperbarui tabel memberships (kemungkinan terblokir RLS Supabase — jalankan supabase/migrations/002_yukjalan_app_support.sql).');
    }

    // Sinkronkan tabel subclass regular_memberships / vip_memberships
    if (targetTier === 'VIP') {
      await supabase.from('regular_memberships').delete().eq('membership_id', membershipId);
      await supabase.from('vip_memberships').upsert({ membership_id: membershipId });
    } else {
      await supabase.from('vip_memberships').delete().eq('membership_id', membershipId);
      await supabase.from('regular_memberships').upsert({ membership_id: membershipId });
    }

    const nextPoints = currentPoints - pointCost;
    if (pointCost > 0) {
      await supabase.from('customers').update({ loyalty_points: nextPoints }).eq('user_id', userId);
    }
    return { membershipTier: targetTier, loyaltyPoints: nextPoints };
  }

  async updatePassword(userId: string, newPassword: string): Promise<void> {
    if (!isSupabaseConfigured()) throw new Error('Supabase belum dikonfigurasi.');
    const passwordHash = hashPassword(newPassword);
    const { error } = await supabase.from('users').update({ password_hash: passwordHash }).eq('id', userId);
    if (error) throw new Error(`Gagal memperbarui password: ${error.message}`);
  }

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

    if (params.role === 'CUSTOMER' && params.driverLicenseNumber?.trim()) {
      const { data: dupSim } = await supabase
        .from('customers')
        .select('user_id')
        .ilike('driver_license_number', params.driverLicenseNumber.trim())
        .maybeSingle();
      if (dupSim) {
        throw new Error('Gagal menyimpan data customer: Nomor SIM sudah terdaftar pada akun lain.');
      }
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

    let createdMembershipId: string | null = null;
    try {
      if (params.role === 'CUSTOMER') {
        const membershipId = await nextSequentialId('memberships', 'id', 'MB', 3);
        const { error: mErr } = await supabase.from('memberships').insert({ id: membershipId, tier_name: 'REGULAR' });
        if (mErr) throw new Error(mErr.message);
        createdMembershipId = membershipId;

        const { error: rErr } = await supabase.from('regular_memberships').insert({ membership_id: membershipId });
        if (rErr) throw new Error(rErr.message);

        const { error: cErr } = await supabase.from('customers').insert({
          user_id: newId,
          driver_license_number: params.driverLicenseNumber?.trim() || `SIM-PENDING-${newId}`,
          membership_id: membershipId,
          loyalty_points: 0
        });
        if (cErr) {
          if (/driver_license_number|unique/i.test(cErr.message)) {
            throw new Error('Nomor SIM sudah terdaftar pada akun lain.');
          }
          throw new Error(cErr.message);
        }
      } else {
        const { error: aErr } = await supabase.from('admins').insert({ user_id: newId, department: 'Operasional' });
        if (aErr) throw new Error(aErr.message);
      }
    } catch (err) {
      await supabase.from('users').delete().eq('id', newId);
      if (createdMembershipId) await supabase.from('memberships').delete().eq('id', createdMembershipId);
      throw new Error(`Gagal menyimpan data ${params.role.toLowerCase()}: ${(err as Error).message}`);
    }

    const tier = params.role === 'ADMIN' ? 'ADMIN' : 'REGULAR';
    return new User(newId, params.name, params.email, params.role, tier, '', passwordHash, 0);
  }
}
