import { MembershipStrategy, MembershipTier } from '../interfaces';

export abstract class Membership implements MembershipStrategy {
  constructor(
    public readonly tier: MembershipTier,
    public readonly discountRate: number
  ) {}

  public applyDiscount(amount: number): number {
    return Math.round(amount * (1 - this.discountRate));
  }

  public abstract calculatePoints(days: number): number;

  public static fromTier(tier: string): Membership {
    return tier === 'VIP' ? new VipMembership() : new RegularMembership();
  }
}

export class RegularMembership extends Membership {
  constructor() {
    super('REGULAR', 0);
  }

  public calculatePoints(days: number): number {
    return Math.max(1, days) * 10;
  }
}

export class VipMembership extends Membership {
  constructor() {
    super('VIP', 0.1);
  }

  public calculatePoints(days: number): number {
    return Math.max(1, days) * 20;
  }
}
