import { NextResponse } from 'next/server';
import { CarRepository } from '@/repositories/CarRepository';
import { GpsCoordinate } from '@/domain/models/GpsCoordinate';

export const dynamic = 'force-dynamic';

const carRepo = new CarRepository();

/** Koordinat GPS terakhir setiap armada (langsung dari tabel gps_coordinates). */
export async function GET() {
  const cars = await carRepo.findAll();
  const coordinates = cars.map(
    (car) => new GpsCoordinate(car.id, car.latitude, car.longitude, car.speedKmh)
  );
  return NextResponse.json({ data: coordinates });
}
