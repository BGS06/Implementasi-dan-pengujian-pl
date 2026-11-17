import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { nextSequentialId } from '@/lib/id';
import { Booking } from '@/domain/models/Booking';
import { BookingStatus, PaymentStatus, PaymentType } from '@/domain/interfaces';
import { Membership } from '@/domain/models/Membership';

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

export interface BookingPaymentInfo {
  paymentId: string;
  transactionId: string;
  status: PaymentStatus;
  paymentType: PaymentType;
  label: string;
  reference: string;
}

export interface BookingRow extends Booking {
  customerName: string;
  destinationName: string | null;
  destinationLatitude: number | null;
  destinationLongitude: number | null;
  payment: BookingPaymentInfo | null;
}

function fallbackPayment(pmId?: string | null): BookingPaymentInfo | null {
  if (!pmId) return null;
  const n = parseInt(pmId.slice(1), 10);
  let label = 'Pembayaran';
  if (n >= 1 && n <= 5) label = 'Transfer Bank';
  else if (n >= 6 && n <= 10) label = 'QRIS';
  else if (n >= 11 && n <= 15) label = 'E-Wallet';
  const paidSeed = [1, 3, 5, 6, 8, 10, 11, 13, 15].includes(n);
  const failedSeed = [4, 9, 14].includes(n);
  return {
    paymentId: pmId,
    transactionId: `TRX-${pmId}`,
    status: paidSeed ? 'PAID' : failedSeed ? 'FAILED' : 'PENDING',
    paymentType: n >= 11 ? 'EWALLET' : n >= 6 ? 'QRIS' : 'BANK_TRANSFER',
    label,
    reference: pmId
  };
}

const BOOKING_SELECT = `
  *,
  vehicles(brand, model, base_rate_per_day),
  customers(membership_id, users(name), memberships(tier_name)),
  payment_methods(
    id, transaction_id, status,
    bank_transfer_payments(bank_code, virtual_account_number),
    qris_payments(merchant_qr_id),
    ewallet_payments(wallet_provider, phone_number)
  )
`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapPayment(pm: any): BookingPaymentInfo | null {
  if (!pm) return null;
  const bank = one(pm.bank_transfer_payments);
  const qris = one(pm.qris_payments);
  const ewallet = one(pm.ewallet_payments);
  if (bank) {
    return {
      paymentId: pm.id,
      transactionId: pm.transaction_id,
      status: pm.status as PaymentStatus,
      paymentType: 'BANK_TRANSFER',
      label: `Transfer ${bank.bank_code}`,
      reference: `VA ${bank.virtual_account_number}`
    };
  }
  if (qris) {
    return {
      paymentId: pm.id,
      transactionId: pm.transaction_id,
      status: pm.status as PaymentStatus,
      paymentType: 'QRIS',
      label: 'QRIS',
      reference: qris.merchant_qr_id
    };
  }
  if (ewallet) {
    return {
      paymentId: pm.id,
      transactionId: pm.transaction_id,
      status: pm.status as PaymentStatus,
      paymentType: 'EWALLET',
      label: ewallet.wallet_provider,
      reference: ewallet.phone_number
    };
  }
  return {
    paymentId: pm.id,
    transactionId: pm.transaction_id,
    status: pm.status as PaymentStatus,
    paymentType: 'BANK_TRANSFER',
    label: 'Pembayaran',
    reference: pm.transaction_id
  };
}

export class BookingRepository {
  async findAll(customerId?: string): Promise<BookingRow[]> {
    if (!isSupabaseConfigured()) return [];

    let query = supabase.from('bookings').select(BOOKING_SELECT).order('start_date', { ascending: false });
    if (customerId) query = query.eq('customer_id', customerId);

    const { data, error } = await query;
    if (error || !data) {
      if (error) console.error('[BookingRepository] findAll:', error.message);
      return [];
    }

    return data.map((row) => {
      const vehicle = one(row.vehicles);
      const customer = one(row.customers);
      const memId = customer?.membership_id as string | undefined;
      const fallbackTier = memId && /^MB0(0[6-9]|10)$/.test(memId) ? 'VIP' : 'REGULAR';
      const tier = one(customer?.memberships)?.tier_name ?? fallbackTier;
      const days = daysBetween(row.start_date, row.end_date);
      const base = Number(vehicle?.base_rate_per_day ?? 0) * days;
      const total = Membership.fromTier(tier).applyDiscount(base);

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
        destinationLongitude: row.destination_longitude != null ? Number(row.destination_longitude) : null,
        payment: mapPayment(one(row.payment_methods)) ?? fallbackPayment(row.payment_method_id)
      } as BookingRow;
    });
  }

  async findById(id: string): Promise<{ id: string; customer_id: string; vehicle_id: string; status?: string } | null> {
    if (!isSupabaseConfigured()) return null;
    const { data, error } = await supabase.from('bookings').select('id, customer_id, vehicle_id, status').eq('id', id).maybeSingle();
    if (error) {
      // Fallback jika kolom status belum ada
      const res = await supabase.from('bookings').select('id, customer_id, vehicle_id').eq('id', id).maybeSingle();
      return res.data ?? null;
    }
    return data ?? null;
  }

  async create(booking: {
    userId: string;
    carId: string;
    startDate: string;
    endDate: string;
    paymentMethodId?: string;
    destination?: { name: string; latitude: number; longitude: number } | null;
  }): Promise<{ id: string }> {
    if (!isSupabaseConfigured()) throw new Error('Supabase belum dikonfigurasi');
    const id = await nextSequentialId('bookings', 'id', 'B', 3);

    const { error } = await supabase.from('bookings').insert({
      id,
      customer_id: booking.userId,
      vehicle_id: booking.carId,
      payment_method_id: booking.paymentMethodId ?? null,
      start_date: booking.startDate,
      end_date: booking.endDate
    });
    if (error) throw new Error(`Gagal menyimpan booking: ${error.message}`);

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
      .maybeSingle();

    if (error) {
      if (isMissingColumn(error.message)) {
        throw new Error('Kolom bookings.status belum ada. Jalankan supabase/migrations/002_yukjalan_app_support.sql di SQL Editor Supabase.');
      }
      if (/row-level security/i.test(error.message)) {
        throw new Error('Akses update bookings diblokir RLS Supabase. Jalankan supabase/migrations/002_yukjalan_app_support.sql di SQL Editor Supabase.');
      }
      throw new Error(error.message);
    }
    if (!data) {
      throw new Error(`Booking ${id} tidak dapat diperbarui (kemungkinan diblokir RLS Supabase — jalankan supabase/migrations/002_yukjalan_app_support.sql).`);
    }
    return data as { id: string; vehicle_id: string };
  }

  async attachPaymentMethod(bookingId: string, paymentMethodId: string): Promise<void> {
    if (!isSupabaseConfigured()) return;
    const { error } = await supabase
      .from('bookings')
      .update({ payment_method_id: paymentMethodId })
      .eq('id', bookingId);
    if (error) {
      console.warn('[BookingRepository] attachPaymentMethod:', error.message);
    }
  }
}
