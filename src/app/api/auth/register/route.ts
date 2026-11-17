import { NextResponse } from 'next/server';
import { AuthService } from '@/services/AuthService';

const authService = new AuthService();

export async function POST(request: Request) {
  try {
    const body = await request.json();
    // Pendaftaran publik selalu sebagai CUSTOMER
    const user = await authService.register({
      name: body.name,
      email: body.email,
      phone: body.phone,
      usePhone: Boolean(body.usePhone),
      password: body.password,
      confirmPassword: body.confirmPassword,
      role: 'CUSTOMER'
    });
    return NextResponse.json({ data: user.toSession() }, { status: 201 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Gagal membuat akun';
    console.error('[register]', message);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
