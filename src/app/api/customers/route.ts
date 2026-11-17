import { NextResponse } from 'next/server';
import { UserRepository } from '@/repositories/UserRepository';
import { MembershipTier } from '@/domain/interfaces';

export const dynamic = 'force-dynamic';

const userRepo = new UserRepository();

export async function GET(request: Request) {
  const userId = new URL(request.url).searchParams.get('userId');
  if (userId) {
    const user = await userRepo.findById(userId);
    if (!user) return NextResponse.json({ error: 'Pelanggan tidak ditemukan' }, { status: 404 });
    return NextResponse.json({ data: user.toSession() });
  }
  const customers = await userRepo.findAllCustomers();
  return NextResponse.json({ data: customers });
}

export async function PATCH(request: Request) {
  try {
    const { userId, targetTier, redeemPoints } = (await request.json()) as {
      userId: string;
      targetTier: MembershipTier;
      redeemPoints?: number;
    };
    if (!userId || (targetTier !== 'REGULAR' && targetTier !== 'VIP')) {
      return NextResponse.json({ error: 'Parameter tidak valid' }, { status: 400 });
    }
    const result = await userRepo.updateCustomerMembership(userId, targetTier, Number(redeemPoints) || 0);
    return NextResponse.json({ data: result });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Gagal memperbarui membership';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
