import { NextResponse } from 'next/server';
import { CarRepository } from '@/repositories/CarRepository';
import { BookingRepository } from '@/repositories/BookingRepository';
import { fallbackDestination } from '@/lib/destinations';

export const dynamic = 'force-dynamic';

const carRepo = new CarRepository();
const bookingRepo = new BookingRepository();

export interface FleetTrip {
  vehicleId: string;
  name: string;
  plateNumber: string;
  vehicleType: 'CAR' | 'MOTORCYCLE';
  categoryLabel: string;
  latitude: number;
  longitude: number;
  speedKmh: number;
  bookingId: string | null;
  customerName: string | null;
  startDate: string | null;
  endDate: string | null;
  destination: { name: string; latitude: number; longitude: number };
}

/**
 * GET  /api/fleet  -> armada yang sedang disewa (berjalan) + armada parkir
 * POST /api/fleet  -> simpan telemetri GPS terbaru { vehicleId, latitude, longitude, speedKmh }
 */
export async function GET() {
  const [cars, bookings] = await Promise.all([carRepo.findAll(), bookingRepo.findAll()]);
  const today = new Date().toISOString().slice(0, 10);

  const activeBookingByVehicle = new Map<string, (typeof bookings)[number]>();
  for (const b of bookings) {
    if (b.status === 'CANCELLED' || b.status === 'COMPLETED') continue;
    const isActiveToday = b.startDate <= today && today <= b.endDate;
    if (isActiveToday) activeBookingByVehicle.set(b.carId, b);
  }
  // Booking terbaru untuk kendaraan RENTED yang tidak punya booking hari ini
  const latestBookingByVehicle = new Map<string, (typeof bookings)[number]>();
  for (const b of bookings) {
    if (b.status === 'CANCELLED') continue;
    const prev = latestBookingByVehicle.get(b.carId);
    if (!prev || prev.startDate < b.startDate) latestBookingByVehicle.set(b.carId, b);
  }

  const trips: FleetTrip[] = [];
  const parked: { vehicleId: string; name: string; plateNumber: string; status: string; latitude: number; longitude: number; vehicleType: string }[] = [];

  for (const car of cars) {
    const booking = activeBookingByVehicle.get(car.id) ?? (car.status === 'RENTED' ? latestBookingByVehicle.get(car.id) : undefined);
    const isMoving = car.status === 'RENTED' || activeBookingByVehicle.has(car.id);

    if (!isMoving) {
      parked.push({
        vehicleId: car.id,
        name: car.fullName,
        plateNumber: car.plateNumber,
        status: car.status,
        latitude: car.latitude,
        longitude: car.longitude,
        vehicleType: car.vehicleType
      });
      continue;
    }

    const dest =
      booking?.destinationName && booking.destinationLatitude != null && booking.destinationLongitude != null
        ? { name: booking.destinationName, latitude: booking.destinationLatitude, longitude: booking.destinationLongitude }
        : fallbackDestination(booking?.id ?? car.id);

    trips.push({
      vehicleId: car.id,
      name: car.fullName,
      plateNumber: car.plateNumber,
      vehicleType: car.vehicleType,
      categoryLabel: car.categoryLabel,
      latitude: car.latitude,
      longitude: car.longitude,
      speedKmh: car.speedKmh,
      bookingId: booking?.id ?? null,
      customerName: booking?.customerName ?? null,
      startDate: booking?.startDate ?? null,
      endDate: booking?.endDate ?? null,
      destination: dest
    });
  }

  return NextResponse.json({ data: { trips, parked, generatedAt: new Date().toISOString() } });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const updates: { vehicleId: string; latitude: number; longitude: number; speedKmh: number }[] = Array.isArray(body)
      ? body
      : [body];
    for (const u of updates) {
      if (!u?.vehicleId || !Number.isFinite(u.latitude) || !Number.isFinite(u.longitude)) continue;
      await carRepo.updateGps(u.vehicleId, u.latitude, u.longitude, Number(u.speedKmh) || 0);
    }
    return NextResponse.json({ ok: true });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Gagal menyimpan telemetri';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
