import { IPaymentGateway, PaymentReceipt, PaymentStatus, PaymentType } from '../interfaces';

export abstract class PaymentMethod implements IPaymentGateway {
  constructor(
    public readonly id: string,
    public readonly transactionId: string,
    public status: PaymentStatus,
    public readonly paymentType: PaymentType
  ) {}

  public abstract processPayment(amount: number): PaymentReceipt;
}

export class BankTransferPayment extends PaymentMethod {
  constructor(
    id: string,
    transactionId: string,
    status: PaymentStatus,
    public readonly bankCode: string,
    public readonly virtualAccountNumber: string
  ) {
    super(id, transactionId, status, 'BANK_TRANSFER');
  }

  public processPayment(amount: number): PaymentReceipt {
    return {
      paymentId: this.id,
      transactionId: this.transactionId,
      paymentType: this.paymentType,
      status: this.status,
      amount,
      instructions: `Transfer ke Virtual Account ${this.bankCode} ${this.virtualAccountNumber} sebesar Rp ${amount.toLocaleString('id-ID')}`
    };
  }
}

export class QrisPayment extends PaymentMethod {
  constructor(
    id: string,
    transactionId: string,
    status: PaymentStatus,
    public readonly merchantQrId: string
  ) {
    super(id, transactionId, status, 'QRIS');
  }

  public processPayment(amount: number): PaymentReceipt {
    return {
      paymentId: this.id,
      transactionId: this.transactionId,
      paymentType: this.paymentType,
      status: this.status,
      amount,
      instructions: `Scan kode QRIS ${this.merchantQrId} sebesar Rp ${amount.toLocaleString('id-ID')}`
    };
  }
}

export class EWalletPayment extends PaymentMethod {
  constructor(
    id: string,
    transactionId: string,
    status: PaymentStatus,
    public readonly walletProvider: string,
    public readonly phoneNumber: string
  ) {
    super(id, transactionId, status, 'EWALLET');
  }

  public processPayment(amount: number): PaymentReceipt {
    return {
      paymentId: this.id,
      transactionId: this.transactionId,
      paymentType: this.paymentType,
      status: this.status,
      amount,
      instructions: `Bayar melalui ${this.walletProvider} (${this.phoneNumber}) sebesar Rp ${amount.toLocaleString('id-ID')}`
    };
  }
}
