'use client';

import React, { useMemo, useState } from 'react';
import { PaymentType } from '@/domain/interfaces';
import {
  ALLOWED_BANKS,
  ALLOWED_WALLETS,
  validatePaymentVerification
} from '@/lib/validation';

export interface VerifiableBooking {
  bookingId: string;
  carName: string;
  totalPrice: number;
  paymentId?: string;
  transactionId?: string;
  paymentType?: PaymentType;
  label?: string;
  reference?: string;
}

export interface VerifiedPaymentResult {
  bookingId: string;
  paymentId: string;
  transactionId: string;
  paymentType: PaymentType;
  status: 'PAID';
  amount: number;
  verifiedAt: string;
  detail: string;
  warning?: string;
}

/** Menghasilkan pola QR SVG deterministik dari kode transaksi/merchant untuk simulasi QRIS. */
function QrisSvg({ seed }: { seed: string }) {
  const cells = useMemo(() => {
    const size = 21;
    const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
    const drawFinder = (r0: number, c0: number) => {
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const edge = r === 0 || r === 6 || c === 0 || c === 6;
          const inner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          grid[r0 + r][c0 + c] = edge || inner;
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    let hash = 2166136261;
    for (let i = 0; i < seed.length; i++) {
      hash = Math.imul(hash ^ seed.charCodeAt(i), 16777619);
    }
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const inFinder = (r < 8 && c < 8) || (r < 8 && c >= size - 8) || (r >= size - 8 && c < 8);
        if (inFinder) continue;
        hash = Math.imul(hash ^ (r * 31 + c), 16777619);
        grid[r][c] = (hash & 1) === 1;
      }
    }
    return grid;
  }, [seed]);

  return (
    <svg width="132" height="132" viewBox="0 0 21 21" style={{ background: '#fff', padding: 8, borderRadius: 12, border: '1px solid #cbd5e1' }}>
      {cells.map((row, r) =>
        row.map((on, c) => (on ? <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#0f2926" /> : null))
      )}
    </svg>
  );
}

export default function PaymentVerificationModal({
  target,
  onClose,
  onVerified
}: {
  target: VerifiableBooking;
  onClose: () => void;
  onVerified: (result: VerifiedPaymentResult) => void;
}) {
  const [paymentType, setPaymentType] = useState<PaymentType>(target.paymentType || 'QRIS');
  const [bankCode, setBankCode] = useState<string>('BCA');
  const [walletProvider, setWalletProvider] = useState<string>('GoPay');

  // Field form verifikasi
  const [senderName, setSenderName] = useState('');
  const [senderAccount, setSenderAccount] = useState('');
  const [referenceCode, setReferenceCode] = useState('');
  const [qrisRefCode, setQrisRefCode] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [paidAmount, setPaidAmount] = useState(String(target.totalPrice));

  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [verified, setVerified] = useState<VerifiedPaymentResult | null>(null);

  const virtualAccount =
    target.paymentType === 'BANK_TRANSFER' && target.reference?.startsWith('VA ')
      ? target.reference.slice(3)
      : `8800${target.bookingId.replace(/\D/g, '').padStart(4, '0')}2026`;

  const merchantQrId =
    target.paymentType === 'QRIS' && target.reference
      ? target.reference
      : `QR-YJ-${target.bookingId}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const parsedAmount = Number(paidAmount);
    const clientErr = validatePaymentVerification({
      paymentType,
      expectedAmount: target.totalPrice,
      paidAmount: parsedAmount,
      bankCode,
      walletProvider,
      senderName,
      senderAccount,
      referenceCode,
      qrisRefCode,
      phoneNumber,
      otpCode
    });
    if (clientErr) {
      setErrorMsg(clientErr);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/payments/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingId: target.bookingId,
          paymentId: target.paymentId,
          paymentType,
          bankCode,
          walletProvider,
          senderName: senderName.trim(),
          senderAccount: senderAccount.trim(),
          referenceCode: referenceCode.trim(),
          qrisRefCode: qrisRefCode.trim(),
          phoneNumber: phoneNumber.trim(),
          otpCode: otpCode.trim(),
          paidAmount: parsedAmount
        })
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || 'Gagal memverifikasi pembayaran.');
      } else {
        setVerified(json.data);
        onVerified(json.data);
      }
    } catch {
      setErrorMsg('Terjadi kesalahan jaringan saat memverifikasi pembayaran.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 41, 38, 0.6)',
        zIndex: 1000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16
      }}
    >
      <div
        style={{
          background: '#ffffff',
          borderRadius: 22,
          maxWidth: 540,
          width: '100%',
          maxHeight: '92vh',
          overflowY: 'auto',
          padding: 24,
          boxShadow: '0 24px 48px rgba(0, 0, 0, 0.22)'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 14 }}>
          <div>
            <span style={{ fontSize: 12, fontWeight: 800, color: '#00a896', textTransform: 'uppercase' }}>
              Verifikasi Pembayaran Penyewa
            </span>
            <h3 style={{ margin: '4px 0 0', fontSize: 20, fontWeight: 800, color: '#0f2926' }}>
              {target.carName} ({target.bookingId})
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ border: 'none', background: '#f1f5f9', width: 32, height: 32, borderRadius: 999, fontSize: 18, cursor: 'pointer' }}
            aria-label="Tutup modal"
          >
            ×
          </button>
        </div>

        {/* Ringkasan Tagihan */}
        <div
          style={{
            background: '#f5f8f7',
            border: '1px solid #e2e8f0',
            borderRadius: 14,
            padding: '12px 16px',
            marginBottom: 16,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10
          }}
        >
          <div>
            <div style={{ fontSize: 12, color: '#64748b' }}>Total Tagihan</div>
            <div style={{ fontSize: 22, fontWeight: 900, color: '#007f71' }}>
              Rp {target.totalPrice.toLocaleString('id-ID')}
            </div>
          </div>
          {target.transactionId && (
            <div style={{ textAlign: 'right', fontSize: 12, color: '#475569' }}>
              ID Transaksi
              <div style={{ fontWeight: 700, color: '#0f2926' }}>{target.transactionId}</div>
            </div>
          )}
        </div>

        {verified ? (
          <div style={{ background: '#ecfdf5', border: '1px solid #6ee7b7', borderRadius: 16, padding: 18 }}>
            <div style={{ fontWeight: 900, fontSize: 17, color: '#065f46', marginBottom: 8 }}>
              ✅ Pembayaran Berhasil Diverifikasi (PAID)
            </div>
            <div style={{ fontSize: 13.5, color: '#064e3b', lineHeight: 1.6 }}>
              <div>ID Booking: <strong>{verified.bookingId}</strong></div>
              <div>ID Transaksi: <strong>{verified.transactionId}</strong></div>
              <div>Nominal: <strong>Rp {verified.amount.toLocaleString('id-ID')}</strong></div>
              <div>Detail: {verified.detail}</div>
              <div>Waktu Verifikasi: {new Date(verified.verifiedAt).toLocaleString('id-ID')}</div>
              {verified.warning && (
                <div style={{ marginTop: 8, color: '#92400e', fontWeight: 600 }}>⚠️ {verified.warning}</div>
              )}
            </div>
            <button type="button" onClick={onClose} className="bobo-btn-primary" style={{ width: '100%', marginTop: 14 }}>
              Selesai
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {/* Tabs Metode Pembayaran */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              {(
                [
                  ['QRIS', '📱 QRIS'],
                  ['BANK_TRANSFER', '🏦 Transfer Bank'],
                  ['EWALLET', '💳 E-Wallet']
                ] as [PaymentType, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setPaymentType(key);
                    setErrorMsg('');
                  }}
                  className={`bobo-pill ${paymentType === key ? 'active' : ''}`}
                  style={{ padding: '10px 8px', fontSize: 12.5 }}
                >
                  {label}
                </button>
              ))}
            </div>

            {paymentType === 'BANK_TRANSFER' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div>
                      <div style={{ fontSize: 11.5, color: '#64748b' }}>Virtual Account Tujuan ({bankCode})</div>
                      <div style={{ fontSize: 17, fontWeight: 800, color: '#0f2926', letterSpacing: 0.5 }}>{virtualAccount}</div>
                    </div>
                    <select
                      className="bobo-select"
                      style={{ width: 'auto', padding: '7px 10px', fontSize: 12.5 }}
                      value={bankCode}
                      onChange={(e) => setBankCode(e.target.value)}
                    >
                      {ALLOWED_BANKS.map((b) => (
                        <option key={b} value={b}>{b}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="bobo-field">
                  <label>Nama Pemilik Rekening Pengirim</label>
                  <input
                    type="text"
                    className="bobo-input"
                    placeholder="Contoh: Andi Pratama"
                    value={senderName}
                    onChange={(e) => setSenderName(e.target.value)}
                  />
                </div>
                <div className="bobo-field">
                  <label>Nomor Rekening Pengirim (8–16 digit)</label>
                  <input
                    type="text"
                    className="bobo-input"
                    placeholder="Contoh: 1234567890"
                    value={senderAccount}
                    onChange={(e) => setSenderAccount(e.target.value)}
                  />
                </div>
                <div className="bobo-field">
                  <label>Kode Referensi / Bukti Transfer (min. 6 karakter)</label>
                  <input
                    type="text"
                    className="bobo-input"
                    placeholder="Contoh: TRF-20261117"
                    value={referenceCode}
                    onChange={(e) => setReferenceCode(e.target.value)}
                  />
                </div>
              </div>
            )}

            {paymentType === 'QRIS' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: 12 }}>
                  <QrisSvg seed={`${merchantQrId}-${target.bookingId}-${target.totalPrice}`} />
                  <div style={{ fontSize: 12.5, color: '#475569' }}>
                    <div style={{ fontWeight: 800, color: '#0f2926', marginBottom: 4 }}>QRIS YukJalan RentPod</div>
                    <div>Merchant ID: <strong>{merchantQrId}</strong></div>
                    <div>Scan QR di samping via m-banking / e-wallet, lalu masukkan 12 digit nomor RRN pada struk pembayaran.</div>
                  </div>
                </div>

                <div className="bobo-field">
                  <label>Nomor Referensi / RRN QRIS (tepat 12 digit angka)</label>
                  <input
                    type="text"
                    className="bobo-input"
                    placeholder="Contoh: 261117000123"
                    value={qrisRefCode}
                    onChange={(e) => setQrisRefCode(e.target.value)}
                  />
                </div>
              </div>
            )}

            {paymentType === 'EWALLET' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: 10 }}>
                  <div className="bobo-field">
                    <label>Provider</label>
                    <select
                      className="bobo-select"
                      value={walletProvider}
                      onChange={(e) => setWalletProvider(e.target.value)}
                    >
                      {ALLOWED_WALLETS.map((w) => (
                        <option key={w} value={w}>{w}</option>
                      ))}
                    </select>
                  </div>
                  <div className="bobo-field">
                    <label>Nomor HP Terdaftar (08...)</label>
                    <input
                      type="tel"
                      className="bobo-input"
                      placeholder="Contoh: 081234567890"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                    />
                  </div>
                </div>

                <div className="bobo-field">
                  <label>Kode OTP / PIN Verifikasi (6 digit angka)</label>
                  <input
                    type="password"
                    className="bobo-input"
                    placeholder="Masukkan 6 digit OTP/PIN (cth: 123456)"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                  />
                </div>
              </div>
            )}

            <div className="bobo-field">
              <label>Nominal Pembayaran (Rp) — harus sesuai total tagihan</label>
              <input
                type="number"
                className="bobo-input"
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
              />
            </div>

            {errorMsg && (
              <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '10px 14px', borderRadius: 10, fontSize: 13, fontWeight: 600 }}>
                ❌ {errorMsg}
              </div>
            )}

            <button type="submit" className="bobo-btn-primary" disabled={loading}>
              {loading ? 'Memverifikasi Pembayaran...' : 'Verifikasi & Konfirmasi Pembayaran'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
