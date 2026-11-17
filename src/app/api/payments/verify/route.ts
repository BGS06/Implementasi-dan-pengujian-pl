import { NextResponse } from 'next/server';
import { BookingRepository } from '@/repositories/BookingRepository';
import { PaymentRepository } from '@/repositories/PaymentRepository';
import { PaymentType } from '@/domain/interfaces';
import { validatePaymentVerification } from '@/lib/validation';

export const dynamic = 'force-dynamic';

const bookingRepo = new BookingRepository();
const paymentRepo = new PaymentRepository();

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      bookingId,
      paymentId,
      paymentType,
      bankCode,
      walletProvider,
      senderName,
      senderAccount,
      referenceCode,
      qrisRefCode,
      phoneNumber,
      otpCode,
      paidAmount
    } = body as {
      bookingId: string;
      paymentId?: string;
      paymentType: PaymentType;
      bankCode?: string;
      walletProvider?: string;
      senderName?: string;
      senderAccount?: string;
      referenceCode?: string;
      qrisRefCode?: string;
      phoneNumber?: string;
      otpCode?: string;
      paidAmount: number;
    };

    if (!bookingId) {
      return NextResponse.json({ error: 'ID booking wajib disertakan.' }, { status: 400 });
    }

    const bookings = await bookingRepo.findAll();
    const booking = bookings.find((b) => b.id === bookingId);
    if (!booking) {
      return NextResponse.json({ error: `Booking ${bookingId} tidak ditemukan.` }, { status: 404 });
    }
    if (booking.status === 'CANCELLED') {
      return NextResponse.json({ error: 'Booking yang sudah dibatalkan tidak dapat dibayar.' }, { status: 400 });
    }
    if (booking.payment?.status === 'PAID') {
      return NextResponse.json({ error: 'Pembayaran untuk booking ini sudah lunas (PAID).' }, { status: 400 });
    }

    const expectedAmount = booking.totalPrice;
    const validationErr = validatePaymentVerification({
      paymentType,
      expectedAmount,
      paidAmount: Number(paidAmount),
      bankCode,
      walletProvider,
      senderName,
      senderAccount,
      referenceCode,
      qrisRefCode,
      phoneNumber,
      otpCode
    });
    if (validationErr) {
      return NextResponse.json({ error: validationErr }, { status: 400 });
    }

    // Jika booking sudah memiliki paymentId valid dan metodenya sama, update status menjadi PAID;
    // jika belum (atau user mengganti metode pembayaran), buat record payment_methods baru berstatus PAID.
    const existingPaymentId = paymentId || booking.payment?.paymentId;
    const sameType = booking.payment?.paymentType === paymentType;
    let verifiedPaymentId = existingPaymentId;
    let transactionId = booking.payment?.transactionId || '';
    let warning: string | undefined;

    try {
      if (existingPaymentId && existingPaymentId !== 'LOCAL' && sameType) {
        const updated = await paymentRepo.updateStatus(existingPaymentId, 'PAID');
        verifiedPaymentId = updated.id;
        transactionId = updated.transaction_id;
      } else {
        const created = await paymentRepo.create({
          paymentType,
          amount: expectedAmount,
          bankCode,
          walletProvider,
          phoneNumber,
          instantPay: true
        });
        verifiedPaymentId = created.paymentId;
        transactionId = created.transactionId;
        await bookingRepo.attachPaymentMethod(booking.id, created.paymentId);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!/row-level security/i.test(msg)) throw err;
      verifiedPaymentId = existingPaymentId || 'LOCAL';
      transactionId = transactionId || `TRX-VERIFIED-${Date.now().toString().slice(-5)}`;
      warning =
        'Verifikasi valid, namun pembaruan tabel payment_methods terblokir RLS Supabase. Jalankan supabase/migrations/002_yukjalan_app_support.sql di SQL Editor Supabase.';
    }

    const detailRef =
      paymentType === 'BANK_TRANSFER'
        ? `${bankCode} • Pengirim ${senderName?.trim()} (${senderAccount?.trim()}) • Ref ${referenceCode?.trim()}`
        : paymentType === 'QRIS'
          ? `QRIS RRN ${qrisRefCode?.trim()}`
          : `${walletProvider} (${phoneNumber?.trim()})`;

    return NextResponse.json({
      data: {
        bookingId: booking.id,
        paymentId: verifiedPaymentId,
        transactionId,
        paymentType,
        status: 'PAID',
        amount: expectedAmount,
        verifiedAt: new Date().toISOString(),
        detail: detailRef,
        warning
      }
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Gagal memverifikasi pembayaran';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
