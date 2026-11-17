export type UserRole = 'CUSTOMER' | 'ADMIN';
export type MembershipTier = 'REGULAR' | 'VIP';
export type CarStatus = 'AVAILABLE' | 'RENTED' | 'MAINTENANCE';
export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';
export type PaymentType = 'BANK_TRANSFER' | 'QRIS' | 'EWALLET';
export type PaymentStatus = 'PENDING' | 'PAID' | 'FAILED';

export interface PaymentReceipt {
  paymentId: string;
  transactionId: string;
  paymentType: PaymentType;
  status: PaymentStatus;
  amount: number;
  instructions: string;
}

export interface IPaymentGateway {
  processPayment(amount: number): PaymentReceipt;
}

export interface MembershipStrategy {
  readonly tier: MembershipTier;
  readonly discountRate: number;
  applyDiscount(amount: number): number;
  calculatePoints(days: number): number;
}

export interface IAIAdvisor {
  getRecommendation(prompt: string, membershipTier?: MembershipTier): Promise<string>;
}

export interface IRepository<T> {
  findAll(): Promise<T[]>;
  findById(id: string): Promise<T | null>;
}
