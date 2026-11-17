import { BookingRepository, BookingRow } from '@/repositories/BookingRepository';
import { CarRepository } from '@/repositories/CarRepository';
import { UserRepository } from '@/repositories/UserRepository';
import { PaymentRepository } from '@/repositories/PaymentRepository';
import { BookingStatus, PaymentReceipt, PaymentType } from '@/domain/interfaces';
import { findDestination } from '@/lib/destinations';
import { validateBookingInput } from '@/lib/validation';

export class BookingService {
  private bookingRepo = new BookingRepository();
  private carRepo = new CarRepository();
  private userRepo = new UserRepository();
  private paymentRepo = new PaymentRepository();

  async getAllBookings(customerId?: string): Promise<BookingRow[]> {
    return this.bookingRepo.findAll(customerId);
  }

  async createBooking(params: {
    userId: string;
    carId: string;
    startDate: string;
    endDate: string;
    destinationName?: string;
    paymentType?: PaymentType;
    bankCode?: string;
    walletProvider?: string;
    phoneNumber?: string;
    instantPay?: boolean;
  }) {
    const paymentType: PaymentType = params.paymentType || 'QRIS';
    const validationErr = validateBookingInput({
      carId: params.carId,
      destinationName: params.destinationName || '',
      startDate: params.startDate,
      endDate: params.endDate,
      paymentType,
      bankCode: params.bankCode,
      walletProvider: params.walletProvider,
      phoneNumber: params.phoneNumber
    });
    if (validationErr) throw new Error(validationErr);

    const user = await this.userRepo.findById(params.userId);
    if (!user) throw new Error('User tidak ditemukan. Silakan login ulang.');
    if (user.role !== 'CUSTOMER') throw new Error('Hanya akun penyewa yang dapat melakukan booking');

    const car = await this.carRepo.findById(params.carId);
    if (!car) throw new Error('Kendaraan tidak ditemukan');
    if (car.status !== 'AVAILABLE') throw new Error('Kendaraan sedang tidak tersedia');

    const days = Math.max(
      1,
      Math.ceil((new Date(params.endDate).getTime() - new Date(params.startDate).getTime()) / 86400000)
    );
    const baseCost = car.calculateBaseCost(days);
    const totalPrice = user.membership.applyDiscount(baseCost);
    const earnedPoints = user.membership.calculatePoints(days);

    // Proses pembayaran polimorfik; jika tabel payment_methods masih diblokir RLS,
    // lanjutkan booking dengan catatan peringatan agar pemesanan tidak gagal total.
    let receipt: PaymentReceipt;
    let paymentMethodId: string | undefined;
    let warning: string | undefined;

    try {
      receipt = await this.paymentRepo.create({
        paymentType,
        amount: totalPrice,
        bankCode: params.bankCode,
        walletProvider: params.walletProvider,
        phoneNumber: params.phoneNumber,
        instantPay: Boolean(params.instantPay)
      });
      paymentMethodId = receipt.paymentId;
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!/row-level security/i.test(msg)) throw err;
      receipt = {
        paymentId: 'LOCAL',
        transactionId: `TRX-OFFLINE-${Date.now().toString().slice(-5)}`,
        paymentType,
        status: 'PENDING',
        amount: totalPrice,
        instructions: `Tagihan Rp ${totalPrice.toLocaleString('id-ID')} (${paymentType}). Jalankan migrasi 002_yukjalan_app_support.sql di Supabase agar payment_methods tersimpan.`
      };
      warning =
        'Booking tersimpan, tetapi tabel payment_methods masih terblokir RLS Supabase. Jalankan supabase/migrations/002_yukjalan_app_support.sql di SQL Editor Supabase.';
    }

    const { id } = await this.bookingRepo.create({
      userId: params.userId,
      carId: params.carId,
      startDate: params.startDate,
      endDate: params.endDate,
      paymentMethodId,
      destination: findDestination(params.destinationName)
    });

    await this.carRepo.updateStatus(car.id, 'RENTED');
    const totalPoints = await this.userRepo.addLoyaltyPoints(user.id, earnedPoints);

    return {
      id,
      carName: car.fullName,
      totalDays: days,
      baseCost,
      totalPrice,
      membershipTier: user.membershipTier,
      earnedPoints,
      totalPoints,
      receipt,
      warning
    };
  }

  async updateStatus(id: string, status: BookingStatus) {
    const updated = await this.bookingRepo.updateStatus(id, status);
    if (updated?.vehicle_id) {
      if (status === 'COMPLETED' || status === 'CANCELLED') {
        await this.carRepo.updateStatus(updated.vehicle_id, 'AVAILABLE');
      } else if (status === 'CONFIRMED') {
        await this.carRepo.updateStatus(updated.vehicle_id, 'RENTED');
      }
    }
    return updated;
  }
}
