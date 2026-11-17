import { NextResponse } from 'next/server';
import { AuthService } from '@/services/AuthService';
import { UserRepository } from '@/repositories/UserRepository';

export const dynamic = 'force-dynamic';

export async function GET() {
  const authService = new AuthService();
  const userRepo = new UserRepository();

  const email = 'admin@yukjalan.com';
  const password = 'password123';

  try {
    const existing = await userRepo.findByEmail(email);
    if (existing) {
      await userRepo.updatePassword(existing.id, password);
      return NextResponse.json(
        {
          message: 'Akun Admin sudah ada dan password disinkronkan!',
          data: existing.toSession()
        },
        { status: 200 }
      );
    }

    const newAdmin = await authService.register({
      name: 'Admin',
      email,
      password,
      role: 'ADMIN'
    });

    return NextResponse.json(
      {
        message: 'Akun Admin berhasil dibuat!',
        data: newAdmin.toSession()
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Gagal membuat akun admin';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
