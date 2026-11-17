import { NextResponse } from 'next/server';
import { PaymentRepository } from '@/repositories/PaymentRepository';
import { PaymentStatus } from '@/domain/interfaces';

export const dynamic = 'force-dynamic';

const paymentRepo = new PaymentRepository();

export async function PATCH(request: Request) {
  try {
    const { paymentId, status } = (await request.json()) as { paymentId: string; status: PaymentStatus };
    if (!paymentId || !status) {
      return NextResponse.json({ error: 'paymentId dan status wajib diisi' }, { status: 400 });
    }
    const updated = await paymentRepo.updateStatus(paymentId, status);
    return NextResponse.json({ data: updated });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Gagal memperbarui status pembayaran';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
