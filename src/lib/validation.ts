import { PaymentType } from '@/domain/interfaces';
import { DESTINATIONS } from './destinations';

export const ALLOWED_BANKS = ['BCA', 'BNI', 'BRI', 'MANDIRI', 'BSI'] as const;
export const ALLOWED_WALLETS = ['GoPay', 'OVO', 'DANA', 'ShopeePay', 'LinkAja'] as const;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^08[0-9]{8,12}$/;
const NAME_RE = /^[a-zA-Z\s'.-]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Tanggal hari ini (zona lokal / WIB) dalam format YYYY-MM-DD. */
export function todayDateString(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
}

export function validateRegisterInput(input: {
  role?: 'CUSTOMER' | 'ADMIN';
  usePhone?: boolean;
  name: string;
  email: string;
  phone?: string;
  password: string;
  confirmPassword?: string;
}): string | null {
  const name = (input.name || '').trim();
  if (name.length < 3) return 'Nama lengkap minimal 3 karakter.';
  if (!NAME_RE.test(name)) return 'Nama lengkap hanya boleh berisi huruf dan spasi (tanpa angka/simbol).';

  if (input.usePhone) {
    const phone = (input.phone || '').trim();
    if (!PHONE_RE.test(phone)) return 'Nomor HP harus diawali 08 dan terdiri dari 10–14 digit angka.';
  } else {
    const email = (input.email || '').trim();
    if (!EMAIL_RE.test(email)) return 'Format email tidak valid (contoh: nama@email.com).';
  }

  const pwd = input.password || '';
  if (pwd.length < 6) return 'Password minimal 6 karakter.';
  if (!/[a-zA-Z]/.test(pwd) || !/[0-9]/.test(pwd)) {
    return 'Password harus mengandung kombinasi huruf dan angka.';
  }

  if (input.confirmPassword !== undefined && input.confirmPassword !== pwd) {
    return 'Konfirmasi password tidak cocok dengan password.';
  }

  return null;
}

export function validateBookingInput(input: {
  carId: string;
  destinationName: string;
  startDate: string;
  endDate: string;
  paymentType: PaymentType | string;
  bankCode?: string;
  walletProvider?: string;
  phoneNumber?: string;
}): string | null {
  if (!input.carId?.trim()) return 'Pilih unit kendaraan terlebih dahulu.';

  if (!DESTINATIONS.some((d) => d.name === input.destinationName)) {
    return 'Tujuan perjalanan wajib dipilih dari daftar tujuan yang tersedia.';
  }

  if (!DATE_RE.test(input.startDate || '') || !DATE_RE.test(input.endDate || '')) {
    return 'Format tanggal sewa tidak valid.';
  }
  const startMs = Date.parse(input.startDate);
  const endMs = Date.parse(input.endDate);
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    return 'Tanggal mulai atau tanggal selesai tidak valid.';
  }

  if (input.startDate < todayDateString()) {
    return 'Tanggal mulai sewa tidak boleh sebelum hari ini.';
  }
  if (endMs < startMs) {
    return 'Tanggal selesai harus sama dengan atau setelah tanggal mulai sewa.';
  }

  const days = Math.max(1, Math.ceil((endMs - startMs) / 86400000));
  if (days > 30) return 'Durasi sewa maksimal 30 hari per transaksi.';

  if (!['BANK_TRANSFER', 'QRIS', 'EWALLET'].includes(input.paymentType)) {
    return 'Metode pembayaran tidak valid.';
  }

  if (input.paymentType === 'BANK_TRANSFER') {
    const bank = (input.bankCode || '').toUpperCase();
    if (!ALLOWED_BANKS.includes(bank as (typeof ALLOWED_BANKS)[number])) {
      return 'Kode bank tujuan transfer tidak valid.';
    }
  }

  if (input.paymentType === 'EWALLET') {
    if (!ALLOWED_WALLETS.includes((input.walletProvider || '') as (typeof ALLOWED_WALLETS)[number])) {
      return 'Penyedia E-Wallet tidak valid.';
    }
    if (!PHONE_RE.test((input.phoneNumber || '').trim())) {
      return 'Nomor HP E-Wallet harus diawali 08 dan terdiri dari 10–14 digit angka.';
    }
  }

  return null;
}

export function validatePaymentVerification(input: {
  paymentType: PaymentType | string;
  expectedAmount: number;
  paidAmount: number;
  bankCode?: string;
  walletProvider?: string;
  senderName?: string;
  senderAccount?: string;
  referenceCode?: string;
  qrisRefCode?: string;
  phoneNumber?: string;
  otpCode?: string;
}): string | null {
  if (!['BANK_TRANSFER', 'QRIS', 'EWALLET'].includes(input.paymentType)) {
    return 'Metode pembayaran tidak dikenali.';
  }

  const paid = Number(input.paidAmount);
  const expected = Math.round(Number(input.expectedAmount));
  if (!Number.isFinite(paid) || paid <= 0) {
    return 'Nominal pembayaran harus berupa angka lebih dari Rp 0.';
  }
  if (Math.round(paid) < expected) {
    return `Nominal pembayaran kurang dari total tagihan (Rp ${expected.toLocaleString('id-ID')}).`;
  }
  if (Math.round(paid) > expected) {
    return `Nominal pembayaran melebihi total tagihan (Rp ${expected.toLocaleString('id-ID')}).`;
  }

  if (input.paymentType === 'BANK_TRANSFER') {
    const bank = (input.bankCode || '').toUpperCase();
    if (!ALLOWED_BANKS.includes(bank as (typeof ALLOWED_BANKS)[number])) {
      return 'Bank tujuan transfer tidak valid.';
    }
    const sender = (input.senderName || '').trim();
    if (sender.length < 3 || !NAME_RE.test(sender)) {
      return 'Nama pemilik rekening pengirim minimal 3 huruf dan tanpa angka/simbol.';
    }
    if (!/^[0-9]{8,16}$/.test((input.senderAccount || '').trim())) {
      return 'Nomor rekening pengirim harus berupa 8–16 digit angka.';
    }
    if (!/^[A-Za-z0-9-]{6,30}$/.test((input.referenceCode || '').trim())) {
      return 'Kode referensi transfer minimal 6 karakter (huruf, angka, atau tanda "-").';
    }
  }

  if (input.paymentType === 'QRIS') {
    if (!/^[0-9]{12}$/.test((input.qrisRefCode || '').trim())) {
      return 'Nomor Referensi (RRN) QRIS harus tepat 12 digit angka.';
    }
  }

  if (input.paymentType === 'EWALLET') {
    if (!ALLOWED_WALLETS.includes((input.walletProvider || '') as (typeof ALLOWED_WALLETS)[number])) {
      return 'Penyedia E-Wallet tidak valid.';
    }
    if (!PHONE_RE.test((input.phoneNumber || '').trim())) {
      return 'Nomor HP E-Wallet harus diawali 08 dan terdiri dari 10–14 digit angka.';
    }
    const otp = (input.otpCode || '').trim();
    if (!/^[0-9]{6}$/.test(otp)) {
      return 'Kode OTP / PIN E-Wallet harus tepat 6 digit angka.';
    }
    if (otp === '000000') {
      return 'Kode OTP / PIN ditolak oleh gateway E-Wallet (tidak valid).';
    }
  }

  return null;
}
