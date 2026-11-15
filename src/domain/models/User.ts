import { verifyPasswordHash } from '@/repositories/UserRepository';

export class User {
  constructor(
    public readonly id: string,
    public name: string,
    public email: string,
    public role: 'CUSTOMER' | 'ADMIN' = 'CUSTOMER',
    public membershipTier: string = 'REGULAR',
    public phone: string = '',
    private passwordHash: string = ''
  ) {}

  public verifyPassword(inputPassword: string): boolean {
    return verifyPasswordHash(inputPassword, this.passwordHash);
  }

  /** Data aman untuk dikirim ke klien (tanpa hash password). */
  public toSession() {
    return {
      id: this.id,
      name: this.name,
      email: this.email,
      role: this.role,
      membershipTier: this.membershipTier
    };
  }
}
