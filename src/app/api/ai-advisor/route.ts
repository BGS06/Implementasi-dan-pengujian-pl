import { NextResponse } from 'next/server';
import { AICarAdvisorService } from '@/services/AICarAdvisorService';
import { MembershipTier } from '@/domain/interfaces';

const advisorService = new AICarAdvisorService();

export async function POST(request: Request) {
  try {
    const { message, membershipTier } = await request.json();
    const tier: MembershipTier = membershipTier === 'VIP' ? 'VIP' : 'REGULAR';
    const reply = await advisorService.getRecommendation(message || '', tier);
    return NextResponse.json({ reply });
  } catch {
    return NextResponse.json(
      { reply: 'Maaf, layanan AI Advisor sedang sibuk.' },
      { status: 500 }
    );
  }
}
