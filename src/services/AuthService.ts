import { UserRepository } from '@/repositories/UserRepository';
import { User } from '@/domain/models/User';
import { UserRole } from '@/domain/interfaces';
import { validateRegisterInput } from '@/lib/validation';

export class AuthService {
  private userRepo = new UserRepository();

  async login(identifier: string, password: string): Promise<User> {
    if (!identifier?.trim() || !password) {
      throw new Error('Email/Nomor HP dan password wajib diisi.');
    }
    const user = await this.userRepo.findByIdentifier(identifier);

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
    confirmPassword?: string;
    role: UserRole;
    usePhone?: boolean;
    phone?: string;
  }): Promise<User> {
    const err = validateRegisterInput({
      role: params.role,
      usePhone: params.usePhone,
      name: params.name,
      email: params.email,
      phone: params.phone,
      password: params.password,
      confirmPassword: params.confirmPassword
    });
    if (err) throw new Error(err);

    const existing = await this.userRepo.findByEmail(params.email);
    if (existing) {
      throw new Error('Email sudah terdaftar. Silakan langsung masuk.');
    }

    return this.userRepo.create(params);
  }
}
