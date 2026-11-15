import { NextResponse } from 'next/server';
import { CarRepository } from '@/repositories/CarRepository';
import { VehicleCategory } from '@/domain/models/Car';

export const dynamic = 'force-dynamic';

const carRepo = new CarRepository();

export async function GET() {
  const cars = await carRepo.findAll();
  return NextResponse.json({ data: cars });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const created = await carRepo.create({
      brand: body.brand,
      model: body.model,
      plateNumber: body.plateNumber,
      category: (body.category || 'CITY_CAR') as VehicleCategory,
      seats: Number(body.seats) || 5,
      pricePerDay: Number(body.pricePerDay) || 500000
    });
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Gagal menambah armada';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  try {
    const { id, status } = await request.json();
    const updated = await carRepo.updateStatus(id, status);
    return NextResponse.json({ data: updated });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Gagal memperbarui status';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
