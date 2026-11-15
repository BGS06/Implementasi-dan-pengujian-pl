import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { Booking } from '@/domain/models/Booking';
import { BookingStatus } from '@/domain/interfaces';

const VIP_DISCOUNT = 0.1;

function daysBetween(start: string, end: string): number {
  const s = new Date(start).getTime();
  const e = new Date(end).getTime();
  return Math.max(1, Math.ceil((e - s) / (1000 * 3600 * 24)));
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function one(rel: any): any {
  return Array.isArray(rel) ? rel[0] ?? null : rel ?? null;
}

/** Status default bila kolom bookings.status belum ada (diturunkan dari tanggal). */
function deriveStatus(start: string, end: string): BookingStatus {
  const today = new Date().toISOString().slice(0, 10);
  if (today > end) return 'COMPLETED';
  return 'CONFIRMED';
}

const isMissingColumn = (msg?: string) => !!msg && /column|schema cache/i.test(msg);

export interface BookingRow extends Booking {
  customerName: string;
  destinationName: string | null;
  destinationLatitude: number | null;
  destinationLongitude: number | null;
}

export class BookingRepository {
  private async nextId(): Promise<string> {
    const { data } = await supabase.from('bookings').select('id').like('id', 'B%');
    const max = (data ?? []).reduce((acc, r) => {
      const n = parseInt(String(r.id).slice(1), 10);
      return Number.isFinite(n) && n > acc ? n : acc;
    }, 0);
    return `B${String(max + 1).padStart(3, '0')}`;
  }

  async findAll(customerId?: string): Promise<BookingRow[]> {
    if (!isSupabaseConfigured()) return [];

    let query = supabase
      .from('bookings')
      .select('*, vehicles(brand, model, base_rate_per_day), customers(users(name), memberships(tier_name))')
      .order('start_date', { ascending: false });
    if (customerId) query = query.eq('customer_id', customerId);

    const { data, error } = await query;
    if (error || !data) {
      if (error) console.error('[BookingRepository] findAll:', error.message);
      return [];
    }

    return data.map((row) => {
      const vehicle = one(row.vehicles);
      const customer = one(row.customers);
      const tier = one(customer?.memberships)?.tier_name;
      const days = daysBetween(row.start_date, row.end_date);
      const base = Number(vehicle?.base_rate_per_day ?? 0) * days;
      const total = tier === 'VIP' ? Math.round(base * (1 - VIP_DISCOUNT)) : base;

      return {
        id: row.id,
        userId: row.customer_id,
        carId: row.vehicle_id,
        carName: vehicle ? `${vehicle.brand} ${vehicle.model}` : row.vehicle_id,
        startDate: row.start_date,
        endDate: row.end_date,
        totalDays: days,
        totalPrice: total,
        status: (row.status as BookingStatus) || deriveStatus(row.start_date, row.end_date),
        customerName: one(customer?.users)?.name ?? row.customer_id,
        destinationName: row.destination_name ?? null,
        destinationLatitude: row.destination_latitude != null ? Number(row.destination_latitude) : null,
        destinationLongitude: row.destination_longitude != null ? Number(row.destination_longitude) : null
      } as BookingRow;
    });
  }

  async create(booking: {
    userId: string;
    carId: string;
    startDate: string;
    endDate: string;
    destination?: { name: string; latitude: number; longitude: number } | null;
  }): Promise<{ id: string }> {
    if (!isSupabaseConfigured()) throw new Error('Supabase belum dikonfigurasi');
    const id = await this.nextId();

    const { error } = await supabase.from('bookings').insert({
      id,
      customer_id: booking.userId,
      vehicle_id: booking.carId,
      start_date: booking.startDate,
      end_date: booking.endDate
    });
    if (error) throw new Error(`Gagal menyimpan booking: ${error.message}`);

    // Kolom tambahan (opsional, dari migrasi 002). Diabaikan bila belum ada.
    const extra: Record<string, unknown> = { status: 'CONFIRMED' };
    if (booking.destination) {
      extra.destination_name = booking.destination.name;
      extra.destination_latitude = booking.destination.latitude;
      extra.destination_longitude = booking.destination.longitude;
    }
    const { error: extraErr } = await supabase.from('bookings').update(extra).eq('id', id);
    if (extraErr && !isMissingColumn(extraErr.message)) {
      console.warn('[BookingRepository] kolom tambahan:', extraErr.message);
    }
    return { id };
  }

  async updateStatus(id: string, status: BookingStatus) {
    if (!isSupabaseConfigured()) return null;

    const { data, error } = await supabase
      .from('bookings')
      .update({ status })
      .eq('id', id)
      .select('id, vehicle_id')
      .single();

    if (error) {
      if (isMissingColumn(error.message)) {
        throw new Error('Kolom bookings.status belum ada. Jalankan supabase/migrations/002_yukjalan_app_support.sql');
      }
      throw new Error(error.message);
    }
    return data as { id: string; vehicle_id: string };
  }
}
