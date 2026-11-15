import { NextResponse } from 'next/server';
import { AuthService } from '@/services/AuthService';

const authService = new AuthService();

export async function POST(request: Request) {
  try {
    const body = await request.json();
    // Pendaftaran publik selalu sebagai CUSTOMER (admin tidak bisa daftar sendiri)
    const user = await authService.register({
      name: body.name,
      email: body.email,
      password: body.password,
      role: 'CUSTOMER',
      driverLicenseNumber: body.driverLicenseNumber
    });
    return NextResponse.json({ data: user.toSession() }, { status: 201 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Gagal membuat akun';
    console.error('[register]', message);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
