import { UserRepository } from '@/repositories/UserRepository';
import { User } from '@/domain/models/User';
import { UserRole } from '@/domain/interfaces';

export class AuthService {
  private userRepo = new UserRepository();

  async login(identifier: string, password: string): Promise<User> {
    const user = await this.userRepo.findByEmail(identifier);
    if (!user) {
      throw new Error('Akun tidak ditemukan. Silakan periksa email/nomor HP atau daftar baru.');
    }
    if (!user.verifyPassword(password)) {
      throw new Error('Password yang Anda masukkan salah.');
    }
    return user;
  }

  async register(params: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    driverLicenseNumber?: string;
  }): Promise<User> {
    if (!params.name?.trim() || !params.email?.trim() || !params.password) {
      throw new Error('Nama, email/nomor HP, dan password wajib diisi.');
    }
    if (params.password.length < 6) {
      throw new Error('Password minimal 6 karakter.');
    }
    const existing = await this.userRepo.findByEmail(params.email);
    if (existing) {
      throw new Error('Email sudah terdaftar. Silakan langsung masuk.');
    }
    return this.userRepo.create(params);
  }
}
