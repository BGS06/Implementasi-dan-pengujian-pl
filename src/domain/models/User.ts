import { verifyPasswordHash } from '@/lib/password';
import { Membership } from './Membership';

export class User {
  public readonly membership: Membership;

  constructor(
    public readonly id: string,
    public name: string,
    public email: string,
    public role: 'CUSTOMER' | 'ADMIN' = 'CUSTOMER',
    public membershipTier: string = 'REGULAR',
    public phone: string = '',
    private passwordHash: string = '',
    public loyaltyPoints: number = 0,
    public driverLicenseNumber: string = ''
  ) {
    this.membership = Membership.fromTier(membershipTier);
  }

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
      membershipTier: this.membershipTier,
      loyaltyPoints: this.loyaltyPoints
    };
  }
}
