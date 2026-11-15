import { NextResponse } from 'next/server';
import { AuthService } from '@/services/AuthService';

const authService = new AuthService();

export async function POST(request: Request) {
  try {
    const { identifier, password } = await request.json();
    const user = await authService.login(identifier, password);
    return NextResponse.json({ data: user.toSession() });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Email atau Password salah';
    return NextResponse.json({ error: message }, { status: 401 });
  }
}
