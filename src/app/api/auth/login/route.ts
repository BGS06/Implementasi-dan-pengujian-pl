import { NextResponse } from 'next/server';
import { AuthService } from '@/services/AuthService';

const authService = new AuthService();

export async function POST(request: Request) {
  try {
    const { identifier, password } = await request.json();

    if (!identifier || !password) {
      return NextResponse.json({ error: 'Email/Nomor HP dan password wajib diisi.' }, { status: 400 });
    }

    const user = await authService.login(identifier.trim(), password);
    return NextResponse.json({ data: user.toSession() }, { status: 200 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Email atau Password salah';
    return NextResponse.json({ error: message }, { status: 401 });
  }
}
