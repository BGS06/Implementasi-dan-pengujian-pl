'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { SessionUser } from '@/components/Navbar';
import PaymentVerificationModal, {
  VerifiableBooking,
  VerifiedPaymentResult
} from '@/components/PaymentVerificationModal';
import { PaymentType } from '@/domain/interfaces';

interface PaymentInfo {
  paymentId: string;
  transactionId: string;
  status: 'PENDING' | 'PAID' | 'FAILED';
  paymentType: PaymentType;
  label: string;
  reference: string;
}

interface BookingRecord {
  id: string;
  userId: string;
  carId: string;
  carName: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  totalPrice: number;
  status: string;
  destinationName: string | null;
  payment: PaymentInfo | null;
}

interface GpsReading {
  carId: string;
  latitude: number;
  longitude: number;
  speedKmh: number;
}

const VIP_POINT_COST = 200;

export default function CustomerDashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<(SessionUser & { loyaltyPoints?: number }) | null>(null);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [checkedInIds, setCheckedInIds] = useState<string[]>([]);
  const [gpsMap, setGpsMap] = useState<Record<string, GpsReading>>({});
  const [bannerMsg, setBannerMsg] = useState<string>('');
  const [verifyTarget, setVerifyTarget] = useState<VerifiableBooking | null>(null);

  const loadDashboard = useCallback(async (userId: string) => {
    const [profileRes, bookRes, gpsRes] = await Promise.all([
      fetch(`/api/customers?userId=${encodeURIComponent(userId)}`, { cache: 'no-store' }),
      fetch(`/api/bookings?userId=${encodeURIComponent(userId)}`, { cache: 'no-store' }),
      fetch('/api/gps', { cache: 'no-store' })
    ]);
    const profileJson = await profileRes.json();
    const bookJson = await bookRes.json();
    const gpsJson = await gpsRes.json();

    if (profileRes.ok && profileJson.data) {
      setUser(profileJson.data);
      localStorage.setItem('yukjalan_user', JSON.stringify(profileJson.data));
    }
    if (bookJson.data) setBookings(bookJson.data);
    if (gpsJson.data) {
      const m: Record<string, GpsReading> = {};
      for (const pt of gpsJson.data as GpsReading[]) m[pt.carId] = pt;
      setGpsMap(m);
    }
  }, []);

  useEffect(() => {
    const raw = localStorage.getItem('yukjalan_user');
    if (!raw) {
      router.push('/login');
      return;
    }
    const parsed: SessionUser = JSON.parse(raw);
    if (parsed.role === 'ADMIN') {
      router.push('/dashboard/admin');
      return;
    }
    setUser(parsed);

    const savedCheckIns = localStorage.getItem(`yukjalan_checkin_${parsed.id}`);
    if (savedCheckIns) {
      try {
        setCheckedInIds(JSON.parse(savedCheckIns));
      } catch {
        setCheckedInIds([]);
      }
    }
    loadDashboard(parsed.id);
  }, [router, loadDashboard]);

  const toggleCheckIn = (id: string) => {
    if (!user) return;
    setCheckedInIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      localStorage.setItem(`yukjalan_checkin_${user.id}`, JSON.stringify(next));
      return next;
    });
  };

  const openPaymentModal = (b: BookingRecord) => {
    setVerifyTarget({
      bookingId: b.id,
      carName: b.carName,
      totalPrice: b.totalPrice,
      paymentId: b.payment?.paymentId,
      transactionId: b.payment?.transactionId,
      paymentType: b.payment?.paymentType,
      label: b.payment?.label,
      reference: b.payment?.reference
    });
  };

  const handlePaymentVerified = (result: VerifiedPaymentResult) => {
    setBannerMsg(
      `✅ Pembayaran booking ${result.bookingId} terverifikasi LUNAS (${result.transactionId}).${result.warning ? ` ⚠️ ${result.warning}` : ''}`
    );
    if (user) loadDashboard(user.id);
  };

  const handleCancelBooking = async (id: string) => {
    if (!user) return;
    const res = await fetch('/api/bookings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status: 'CANCELLED' })
    });
    const json = await res.json();
    setBannerMsg(res.ok ? `✅ Booking ${id} dibatalkan.` : `❌ ${json.error}`);
    loadDashboard(user.id);
  };

  const handleUpgradeVip = async () => {
    if (!user) return;
    const res = await fetch('/api/customers', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: user.id, targetTier: 'VIP', redeemPoints: VIP_POINT_COST })
    });
    const json = await res.json();
    setBannerMsg(
      res.ok ? '🎉 Selamat! Akun Anda berhasil upgrade ke VIP Member (Diskon 10% selamanya).' : `❌ ${json.error}`
    );
    loadDashboard(user.id);
  };

  if (!user) return null;

  const points = user.loyaltyPoints ?? 0;

  return (
    <div>
      <div
        style={{
          background: 'linear-gradient(125deg, #0f2926 0%, #00a896 100%)',
          color: '#ffffff',
          padding: 28,
          borderRadius: 24,
          marginBottom: 24,
          boxShadow: '0 12px 32px rgba(0, 168, 150, 0.18)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 16
        }}
      >
        <div>
          <span
            style={{
              background: 'rgba(255,255,255,0.2)',
              padding: '5px 14px',
              borderRadius: 999,
              fontSize: 12,
              fontWeight: 700
            }}
          >
            ★ BOBO-PRIVILEGE {user.membershipTier} • {points} Poin Loyalitas
          </span>
          <h2 style={{ margin: '12px 0 6px', fontSize: 28 }}>Halo, {user.name} 👋</h2>
          <p style={{ margin: 0, color: '#e6f6f4', fontSize: 14 }}>
            Email: {user.email} •{' '}
            {user.membershipTier === 'VIP'
              ? 'Nikmati diskon otomatis 10% di setiap reservasi & kontrol penuh Digital Check-in.'
              : `Kumpulkan ${Math.max(0, VIP_POINT_COST - points)} poin lagi untuk upgrade gratis ke VIP (Diskon 10%).`}
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          {user.membershipTier !== 'VIP' && points >= VIP_POINT_COST && (
            <button
              type="button"
              onClick={handleUpgradeVip}
              style={{
                background: '#fef3c7',
                color: '#92400e',
                border: 'none',
                padding: '12px 20px',
                borderRadius: 999,
                fontWeight: 800,
                fontSize: 13.5,
                cursor: 'pointer'
              }}
            >
              ⭐ Tukar {VIP_POINT_COST} Poin → VIP
            </button>
          )}
          <Link
            href="/"
            style={{
              background: '#ffffff',
              color: '#007f71',
              padding: '12px 22px',
              borderRadius: 999,
              fontWeight: 800,
              fontSize: 14,
              textDecoration: 'none'
            }}
          >
            + Sewa Kendaraan Lagi
          </Link>
        </div>
      </div>

      {bannerMsg && (
        <div
          style={{
            marginBottom: 18,
            padding: '12px 16px',
            borderRadius: 12,
            background: bannerMsg.startsWith('❌') ? '#fee2e2' : '#e6f6f4',
            color: bannerMsg.startsWith('❌') ? '#b91c1c' : '#007f71',
            fontWeight: 700,
            fontSize: 14
          }}
        >
          {bannerMsg}
        </div>
      )}

      <h3 style={{ fontSize: 20, fontWeight: 800, marginBottom: 16 }}>
        Riwayat Reservasi &amp; Ruang Kontrol Digital Anda ({bookings.length})
      </h3>

      {bookings.length === 0 && (
        <div className="bobo-panel" style={{ textAlign: 'center', color: '#64748b' }}>
          Anda belum memiliki riwayat reservasi. Pilih kendaraan di <Link href="/#katalog">Katalog Armada</Link> untuk mulai memesan!
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {bookings.map((b) => {
          const isCheckedIn = checkedInIds.includes(b.id);
          const gps = gpsMap[b.carId];
          const canCancel = b.status === 'PENDING' || b.status === 'CONFIRMED';
          const needsPayment = b.status !== 'CANCELLED' && b.payment?.status !== 'PAID';
          return (
            <div
              key={b.id}
              className="bobo-panel"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 16
              }}
            >
              <div>
                <div style={{ fontWeight: 800, fontSize: 17, color: '#0f2926' }}>{b.carName}</div>
                <div style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>
                  ID Booking: <strong>{b.id}</strong> • {b.startDate} s/d {b.endDate} ({b.totalDays} hari)
                  {b.destinationName ? ` • Tujuan: ${b.destinationName}` : ''}
                </div>
                {b.payment ? (
                  <div style={{ fontSize: 12.5, color: '#475569', marginTop: 4 }}>
                    Pembayaran: <strong>{b.payment.label}</strong> ({b.payment.reference}) •{' '}
                    <span
                      style={{
                        fontWeight: 800,
                        color:
                          b.payment.status === 'PAID'
                            ? '#15803d'
                            : b.payment.status === 'FAILED'
                              ? '#b91c1c'
                              : '#b45309'
                      }}
                    >
                      {b.payment.status}
                    </span>
                  </div>
                ) : (
                  <div style={{ fontSize: 12.5, color: '#b45309', marginTop: 4, fontWeight: 600 }}>
                    Belum ada transaksi pembayaran terverifikasi
                  </div>
                )}
                {isCheckedIn && gps && (
                  <div style={{ fontSize: 12, color: '#007f71', marginTop: 6, fontWeight: 600 }}>
                    🔑 Kunci Digital Aktif • Lokasi GPS: {gps.latitude.toFixed(4)}, {gps.longitude.toFixed(4)} ({Math.round(gps.speedKmh)} km/jam)
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                {needsPayment && (
                  <button
                    type="button"
                    onClick={() => openPaymentModal(b)}
                    style={{
                      padding: '9px 15px',
                      borderRadius: 999,
                      border: 'none',
                      background: '#007f71',
                      color: '#ffffff',
                      fontWeight: 700,
                      fontSize: 12.5,
                      cursor: 'pointer'
                    }}
                  >
                    💳 Bayar &amp; Verifikasi
                  </button>
                )}

                {b.status !== 'CANCELLED' && (
                  <button
                    type="button"
                    onClick={() => toggleCheckIn(b.id)}
                    style={{
                      padding: '9px 16px',
                      borderRadius: 999,
                      border: '1.5px solid #00a896',
                      background: isCheckedIn ? '#00a896' : '#ffffff',
                      color: isCheckedIn ? '#ffffff' : '#007f71',
                      fontWeight: 700,
                      fontSize: 12.5,
                      cursor: 'pointer'
                    }}
                  >
                    {isCheckedIn ? '🔓 Smart Key & IoT Aktif' : '📲 Digital Check-in'}
                  </button>
                )}

                {canCancel && (
                  <button
                    type="button"
                    onClick={() => handleCancelBooking(b.id)}
                    style={{
                      padding: '8px 14px',
                      borderRadius: 999,
                      border: '1px solid #fecaca',
                      background: '#fff',
                      color: '#b91c1c',
                      fontWeight: 700,
                      fontSize: 12,
                      cursor: 'pointer'
                    }}
                  >
                    Batalkan
                  </button>
                )}

                <div style={{ textAlign: 'right', minWidth: 110 }}>
                  <div style={{ fontWeight: 800, fontSize: 18, color: '#007f71' }}>
                    Rp {b.totalPrice.toLocaleString('id-ID')}
                  </div>
                  <span
                    style={{
                      display: 'inline-block',
                      marginTop: 6,
                      fontSize: 11,
                      fontWeight: 700,
                      padding: '4px 12px',
                      borderRadius: 999,
                      background: b.status === 'CANCELLED' ? '#fee2e2' : '#dcfce7',
                      color: b.status === 'CANCELLED' ? '#b91c1c' : '#15803d'
                    }}
                  >
                    {b.status}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {verifyTarget && (
        <PaymentVerificationModal
          target={verifyTarget}
          onClose={() => setVerifyTarget(null)}
          onVerified={handlePaymentVerified}
        />
      )}
    </div>
  );
}
