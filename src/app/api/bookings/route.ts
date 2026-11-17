import { NextResponse } from 'next/server';
import { BookingService } from '@/services/BookingService';

export const dynamic = 'force-dynamic';

const bookingService = new BookingService();

export async function GET(request: Request) {
  const userId = new URL(request.url).searchParams.get('userId') || undefined;
  const bookings = await bookingService.getAllBookings(userId);
  return NextResponse.json({ data: bookings });
}

export async function PATCH(request: Request) {
  try {
    const { id, status } = await request.json();
    const updated = await bookingService.updateStatus(id, status);
    return NextResponse.json({ data: updated });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Gagal memperbarui status';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (!body.userId) throw new Error('Silakan login terlebih dahulu untuk memesan.');
    const booking = await bookingService.createBooking({
      userId: body.userId,
      carId: body.carId,
      startDate: body.startDate,
      endDate: body.endDate,
      destinationName: body.destinationName,
      paymentType: body.paymentType,
      bankCode: body.bankCode,
      walletProvider: body.walletProvider,
      phoneNumber: body.phoneNumber,
      instantPay: body.instantPay
    });
    return NextResponse.json({ data: booking }, { status: 201 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Gagal membuat booking';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
