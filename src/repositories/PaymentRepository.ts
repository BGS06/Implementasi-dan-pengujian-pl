import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { nextSequentialId } from '@/lib/id';
import { PaymentReceipt, PaymentStatus, PaymentType } from '@/domain/interfaces';
import { BankTransferPayment, EWalletPayment, PaymentMethod, QrisPayment } from '@/domain/models/Payment';

export interface CreatePaymentInput {
  paymentType: PaymentType;
  amount: number;
  bankCode?: string;
  walletProvider?: string;
  phoneNumber?: string;
  instantPay?: boolean;
}

export class PaymentRepository {
  async create(input: CreatePaymentInput): Promise<PaymentReceipt> {
    if (!isSupabaseConfigured()) throw new Error('Supabase belum dikonfigurasi');

    const id = await nextSequentialId('payment_methods', 'id', 'P', 3);
    const num = id.slice(1);
    const status: PaymentStatus = input.instantPay ? 'PAID' : 'PENDING';
    const stamp = Date.now().toString().slice(-4);

    let gateway: PaymentMethod;
    if (input.paymentType === 'BANK_TRANSFER') {
      const bank = (input.bankCode || 'BCA').toUpperCase();
      const va = `8800${num.padStart(4, '0')}${stamp}`;
      gateway = new BankTransferPayment(id, `TRX-BANK-${num}-${stamp}`, status, bank, va);
    } else if (input.paymentType === 'QRIS') {
      gateway = new QrisPayment(id, `TRX-QRIS-${num}-${stamp}`, status, `QR-YJ-${num}-${stamp}`);
    } else {
      const provider = input.walletProvider || 'GoPay';
      const phone = input.phoneNumber?.trim() || '081200000000';
      gateway = new EWalletPayment(id, `TRX-EWALLET-${num}-${stamp}`, status, provider, phone);
    }

    const { error: parentErr } = await supabase.from('payment_methods').insert({
      id: gateway.id,
      transaction_id: gateway.transactionId,
      status: gateway.status
    });
    if (parentErr) throw new Error(`Gagal menyimpan pembayaran: ${parentErr.message}`);

    try {
      if (gateway instanceof BankTransferPayment) {
        const { error } = await supabase.from('bank_transfer_payments').insert({
          payment_id: gateway.id,
          bank_code: gateway.bankCode,
          virtual_account_number: gateway.virtualAccountNumber
        });
        if (error) throw new Error(error.message);
      } else if (gateway instanceof QrisPayment) {
        const { error } = await supabase.from('qris_payments').insert({
          payment_id: gateway.id,
          merchant_qr_id: gateway.merchantQrId
        });
        if (error) throw new Error(error.message);
      } else if (gateway instanceof EWalletPayment) {
        const { error } = await supabase.from('ewallet_payments').insert({
          payment_id: gateway.id,
          wallet_provider: gateway.walletProvider,
          phone_number: gateway.phoneNumber
        });
        if (error) throw new Error(error.message);
      }
    } catch (err) {
      await supabase.from('payment_methods').delete().eq('id', gateway.id);
      throw new Error(`Gagal menyimpan detail pembayaran: ${(err as Error).message}`);
    }

    return gateway.processPayment(input.amount);
  }

  async updateStatus(paymentId: string, status: PaymentStatus) {
    if (!isSupabaseConfigured()) throw new Error('Supabase belum dikonfigurasi');
    if (paymentId === 'LOCAL') {
      throw new Error('Pembayaran belum tersimpan ke Supabase karena RLS tabel payment_methods masih aktif. Jalankan supabase/migrations/002_yukjalan_app_support.sql di SQL Editor Supabase.');
    }
    const { data, error } = await supabase
      .from('payment_methods')
      .update({ status })
      .eq('id', paymentId)
      .select('id, transaction_id, status')
      .maybeSingle();
    if (error) {
      if (/row-level security/i.test(error.message)) {
        throw new Error('Update payment_methods diblokir RLS Supabase. Jalankan supabase/migrations/002_yukjalan_app_support.sql di SQL Editor Supabase.');
      }
      throw new Error(error.message);
    }
    if (!data) {
      throw new Error('Data pembayaran tidak dapat diperbarui (kemungkinan terblokir RLS — jalankan supabase/migrations/002_yukjalan_app_support.sql).');
    }
    return data;
  }
}
