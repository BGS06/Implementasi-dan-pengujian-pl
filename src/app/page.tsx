'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import AICarAdvisorChat from '@/components/AICarAdvisorChat';
import LiveGpsTrackerMap from '@/components/LiveGpsTrackerMap';
import PaymentVerificationModal, { VerifiableBooking, VerifiedPaymentResult } from '@/components/PaymentVerificationModal';
import { DESTINATIONS } from '@/lib/destinations';
import { ALLOWED_BANKS, ALLOWED_WALLETS, validateBookingInput } from '@/lib/validation';
import { PaymentReceipt, PaymentType } from '@/domain/interfaces';
import { SessionUser } from '@/components/Navbar';

interface CarItem {
  id: string;
  brand: string;
  model: string;
  plateNumber: string;
  category: string;
  categoryLabel: string;
  vehicleType: 'CAR' | 'MOTORCYCLE';
  seats: number;
  transmission: string;
  pricePerDay: number;
  status: 'AVAILABLE' | 'RENTED' | 'MAINTENANCE';
  imageUrl: string;
  specs: string[];
}

const FILTERS: { key: string; label: string }[] = [
  { key: 'ALL', label: 'Semua Unit' },
  { key: 'CAR', label: '🚗 Mobil' },
  { key: 'MOTORCYCLE', label: '🏍️ Motor' },
  { key: 'CITY_CAR', label: 'City Car' },
  { key: 'FAMILY_CAR', label: 'Family Car' },
  { key: 'LUXURY_CAR', label: 'Luxury Car' },
  { key: 'ELECTRIC_CAR', label: 'Electric Car' },
  { key: 'SCOOTER', label: 'Skuter' },
  { key: 'SPORT_MOTOR', label: 'Motor Sport' },
  { key: 'ADVENTURE_MOTOR', label: 'Motor Adventure' },
  { key: 'ELECTRIC_MOTOR', label: 'Motor Listrik' }
];

const STATUS_BADGE: Record<CarItem['status'], { text: string; cls: string }> = {
  AVAILABLE: { text: '● Tersedia', cls: '' },
  RENTED: { text: '● Sedang Disewa', cls: 'rented' },
  MAINTENANCE: { text: '● Perawatan', cls: 'maintenance' }
};

const todayPlus = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};

function VehicleImage({ car }: { car: CarItem }) {
  const [failed, setFailed] = useState(false);
  if (failed || !car.imageUrl) {
    return (
      <div className="bobo-car-img-fallback">
        <span>{car.vehicleType === 'MOTORCYCLE' ? '🏍️' : '🚗'}</span>
        <span>
          {car.brand} {car.model}
        </span>
      </div>
    );
  }
  return (
    <img
      src={car.imageUrl}
      alt={`${car.brand} ${car.model}`}
      className="bobo-car-img"
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

export default function HomePage() {
  const [sessionUser, setSessionUser] = useState<SessionUser | null>(null);
  const [cars, setCars] = useState<CarItem[]>([]);
  const [loadingCars, setLoadingCars] = useState(true);

  // Filter katalog
  const [activeCategory, setActiveCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [onlyAvailable, setOnlyAvailable] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<'DEFAULT' | 'CHEAPEST' | 'EXPENSIVE'>('DEFAULT');

  // Form booking & pembayaran
  const [selectedCarId, setSelectedCarId] = useState<string>('');
  const [startDate, setStartDate] = useState<string>(todayPlus(0));
  const [endDate, setEndDate] = useState<string>(todayPlus(2));
  const [destinationName, setDestinationName] = useState<string>(DESTINATIONS[0].name);
  const [paymentType, setPaymentType] = useState<PaymentType>('QRIS');
  const [bankCode, setBankCode] = useState<string>('BCA');
  const [walletProvider, setWalletProvider] = useState<string>('GoPay');
  const [phoneNumber, setPhoneNumber] = useState<string>('081200000000');

  const [lastBooking, setLastBooking] = useState<VerifiableBooking | null>(null);
  const [lastReceipt, setLastReceipt] = useState<PaymentReceipt | null>(null);
  const [showVerifyModal, setShowVerifyModal] = useState(false);
  const [notification, setNotification] = useState<{ type: 'info' | 'ok' | 'err'; text: React.ReactNode } | null>(null);

  const loadCars = async () => {
    try {
      const res = await fetch('/api/cars', { cache: 'no-store' });
      const json = await res.json();
      const data: CarItem[] = json.data ?? [];
      setCars(data);
      setSelectedCarId((prev) => prev || data.find((c) => c.status === 'AVAILABLE')?.id || '');
    } finally {
      setLoadingCars(false);
    }
  };

  useEffect(() => {
    const raw = localStorage.getItem('yukjalan_user');
    if (raw) {
      try {
        setSessionUser(JSON.parse(raw));
      } catch {
        setSessionUser(null);
      }
    }
    loadCars();
  }, []);

  // Bila dibuka lewat /#katalog, scroll ke katalog setelah data dimuat
  useEffect(() => {
    if (!loadingCars && window.location.hash === '#katalog') {
      document.getElementById('katalog')?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [loadingCars]);

  const filteredCars = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = cars.filter((c) => {
      if (activeCategory === 'CAR' || activeCategory === 'MOTORCYCLE') {
        if (c.vehicleType !== activeCategory) return false;
      } else if (activeCategory !== 'ALL' && c.category !== activeCategory) {
        return false;
      }
      if (onlyAvailable && c.status !== 'AVAILABLE') return false;
      if (q) {
        const hay = `${c.id} ${c.brand} ${c.model} ${c.plateNumber} ${c.categoryLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'CHEAPEST') return [...list].sort((a, b) => a.pricePerDay - b.pricePerDay);
    if (sortBy === 'EXPENSIVE') return [...list].sort((a, b) => b.pricePerDay - a.pricePerDay);
    return list;
  }, [cars, activeCategory, onlyAvailable, searchQuery, sortBy]);

  const availableCars = cars.filter((c) => c.status === 'AVAILABLE');
  const selectedCar = cars.find((c) => c.id === selectedCarId) ?? null;

  // Estimasi harga & poin real-time
  const pricePreview = useMemo(() => {
    if (!selectedCar) return null;
    const diff = new Date(endDate).getTime() - new Date(startDate).getTime();
    const days = Math.max(1, Math.ceil(diff / 86400000));
    const base = selectedCar.pricePerDay * days;
    const isVip = sessionUser?.membershipTier === 'VIP';
    const discount = isVip ? Math.round(base * 0.1) : 0;
    const total = base - discount;
    const points = days * (isVip ? 20 : 10);
    return { days, base, discount, total, isVip, points };
  }, [selectedCar, startDate, endDate, sessionUser]);

  const handleBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setLastReceipt(null);
    setLastBooking(null);

    const raw = localStorage.getItem('yukjalan_user');
    const user = raw ? JSON.parse(raw) : null;
    if (!user) {
      setNotification({
        type: 'err',
        text: (
          <>
            Silakan <Link href="/login">masuk</Link> atau <Link href="/register">daftar</Link> terlebih dahulu untuk memesan.
          </>
        )
      });
      return;
    }

    const clientErr = validateBookingInput({
      carId: selectedCarId,
      destinationName,
      startDate,
      endDate,
      paymentType,
      bankCode,
      walletProvider,
      phoneNumber
    });
    if (clientErr) {
      setNotification({ type: 'err', text: `❌ ${clientErr}` });
      return;
    }

    setNotification({ type: 'info', text: 'Memproses reservasi armada & tagihan pembayaran...' });
    const res = await fetch('/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: user.id,
        carId: selectedCarId,
        startDate,
        endDate,
        destinationName,
        paymentType,
        bankCode,
        walletProvider,
        phoneNumber,
        instantPay: false
      })
    });
    const data = await res.json();
    if (res.ok) {
      const d = data.data;
      const receipt: PaymentReceipt = d.receipt;
      setLastReceipt(receipt);
      setLastBooking({
        bookingId: d.id,
        carName: d.carName,
        totalPrice: d.totalPrice,
        paymentId: receipt.paymentId,
        transactionId: receipt.transactionId,
        paymentType: receipt.paymentType
      });
      setShowVerifyModal(true);
      setNotification({
        type: 'ok',
        text: `✅ Reservasi ${d.id} berhasil! ${d.carName} (${d.totalDays} hari) • Total: Rp ${d.totalPrice.toLocaleString('id-ID')}${d.membershipTier === 'VIP' ? ' (Diskon VIP 10%)' : ''} • +${d.earnedPoints} poin loyalitas.${d.warning ? ` ⚠️ ${d.warning}` : ''}`
      });
      setSelectedCarId('');
      loadCars();
    } else {
      setNotification({ type: 'err', text: `❌ Gagal: ${data.error}` });
    }
  };

  const handlePaymentVerified = (result: VerifiedPaymentResult) => {
    if (lastReceipt) {
      setLastReceipt({
        ...lastReceipt,
        paymentId: result.paymentId,
        transactionId: result.transactionId,
        paymentType: result.paymentType,
        status: 'PAID',
        instructions: `Terverifikasi (${result.detail})`
      });
    }
  };

  const notifStyle =
    notification?.type === 'err'
      ? { background: '#fee2e2', color: '#b91c1c' }
      : { background: '#e6f6f4', color: '#007f71' };

  return (
    <div>
      {/* Hero Banner ala Bobobox */}
      <section className="bobo-hero">
        <div className="bobo-hero-tag">
          <span>🌲 Pengalaman Perjalanan Nyaman</span>
          <span>•</span>
          <span>VIP Member Diskon 10%</span>
        </div>
        <h1>Temukan Kebebasan Menjelajah Bersama YukJalan RentPod</h1>
        <p>
          Sewa mobil &amp; motor tanpa ribet dengan standar kenyamanan Bobobox. Dilengkapi rekomendasi pintar AI Car Advisor,
          akses nirkunci, dan pelacakan telemetri GPS secara real-time.
        </p>
      </section>

      {/* Floating Booking Widget */}
      <section className="bobo-booking-bar">
        <form onSubmit={handleBooking} noValidate>
          <div className="bobo-booking-grid">
            <div className="bobo-field">
              <label>Pilih Unit Kendaraan</label>
              <select className="bobo-select" value={selectedCarId} onChange={(e) => setSelectedCarId(e.target.value)}>
                <option value="">{loadingCars ? 'Memuat armada…' : `— Pilih dari ${availableCars.length} unit tersedia —`}</option>
                {availableCars.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.brand} {c.model} ({c.categoryLabel}) — Rp {c.pricePerDay.toLocaleString('id-ID')}/hari
                  </option>
                ))}
              </select>
            </div>

            <div className="bobo-field">
              <label>Tujuan Perjalanan</label>
              <select className="bobo-select" value={destinationName} onChange={(e) => setDestinationName(e.target.value)}>
                {DESTINATIONS.map((d) => (
                  <option key={d.name} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="bobo-field">
              <label>Tanggal Mulai Sewa</label>
              <input type="date" className="bobo-input" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>

            <div className="bobo-field">
              <label>Tanggal Selesai</label>
              <input type="date" className="bobo-input" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>

            <button type="submit" className="bobo-btn-primary">
              Pesan Sekarang
            </button>
          </div>

          {/* Baris Pembayaran & Estimasi Harga */}
          <div
            style={{
              marginTop: 14,
              paddingTop: 14,
              borderTop: '1px solid #e2e8f0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12
            }}
          >
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                Pembayaran:
              </span>
              <select
                className="bobo-select"
                style={{ width: 'auto', padding: '8px 12px', fontSize: 13 }}
                value={paymentType}
                onChange={(e) => setPaymentType(e.target.value as PaymentType)}
              >
                <option value="QRIS">QRIS</option>
                <option value="BANK_TRANSFER">Transfer Bank (VA)</option>
                <option value="EWALLET">E-Wallet</option>
              </select>

              {paymentType === 'BANK_TRANSFER' && (
                <select
                  className="bobo-select"
                  style={{ width: 'auto', padding: '8px 12px', fontSize: 13 }}
                  value={bankCode}
                  onChange={(e) => setBankCode(e.target.value)}
                >
                  {ALLOWED_BANKS.map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
              )}

              {paymentType === 'EWALLET' && (
                <>
                  <select
                    className="bobo-select"
                    style={{ width: 'auto', padding: '8px 12px', fontSize: 13 }}
                    value={walletProvider}
                    onChange={(e) => setWalletProvider(e.target.value)}
                  >
                    {ALLOWED_WALLETS.map((w) => (
                      <option key={w} value={w}>{w}</option>
                    ))}
                  </select>
                  <input
                    type="tel"
                    className="bobo-input"
                    style={{ width: 165, padding: '8px 12px', fontSize: 13 }}
                    placeholder="No. HP (08...)"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                  />
                </>
              )}
            </div>

            {pricePreview && (
              <div style={{ fontSize: 13.5, color: '#0f2926', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span>
                  Durasi: <strong>{pricePreview.days} hari</strong>
                </span>
                {pricePreview.discount > 0 && (
                  <span style={{ background: '#fef3c7', color: '#b45309', padding: '3px 9px', borderRadius: 999, fontSize: 12, fontWeight: 700 }}>
                    Diskon VIP -Rp {pricePreview.discount.toLocaleString('id-ID')}
                  </span>
                )}
                <span>
                  Estimasi:{' '}
                  <strong style={{ color: '#007f71', fontSize: 16 }}>
                    Rp {pricePreview.total.toLocaleString('id-ID')}
                  </strong>
                </span>
                <span style={{ fontSize: 12, color: '#64748b' }}>(+{pricePreview.points} poin)</span>
              </div>
            )}
          </div>

          {notification && (
            <div style={{ marginTop: 16, padding: '12px 16px', borderRadius: 12, fontWeight: 600, fontSize: 14, ...notifStyle }}>
              {notification.text}
            </div>
          )}

          {lastReceipt && (
            <div
              style={{
                marginTop: 12,
                padding: '12px 16px',
                borderRadius: 12,
                background: '#f8fafc',
                border: '1px solid #cbd5e1',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 10
              }}
            >
              <div style={{ fontSize: 13, color: '#0f2926' }}>
                <strong>Kode Transaksi: {lastReceipt.transactionId}</strong> • Status:{' '}
                <span style={{ fontWeight: 800, color: lastReceipt.status === 'PAID' ? '#15803d' : '#b45309' }}>
                  {lastReceipt.status}
                </span>
                <div style={{ color: '#475569', marginTop: 2 }}>{lastReceipt.instructions}</div>
              </div>
              {lastReceipt.status === 'PENDING' && lastBooking && (
                <button type="button" onClick={() => setShowVerifyModal(true)} className="bobo-pill active">
                  💳 Bayar &amp; Verifikasi Sekarang
                </button>
              )}
            </div>
          )}
        </form>
      </section>

      {showVerifyModal && lastBooking && (
        <PaymentVerificationModal
          target={lastBooking}
          onClose={() => setShowVerifyModal(false)}
          onVerified={handlePaymentVerified}
        />
      )}

      {/* Katalog Armada */}
      <section id="katalog">
        <div className="bobo-section-header">
          <div>
            <span style={{ color: '#00a896', fontWeight: 700, fontSize: 13, textTransform: 'uppercase' }}>
              Katalog Armada • Menampilkan {filteredCars.length} dari {cars.length} Unit
            </span>
            <h2 style={{ margin: '4px 0 0', fontSize: 26, fontWeight: 800 }}>Pilih Kendaraan Sesuai Gaya Perjalananmu</h2>
          </div>

          {/* Search, Status Filter & Sort */}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              type="search"
              className="bobo-input"
              style={{ width: 220, padding: '9px 14px', fontSize: 13 }}
              placeholder="🔍 Cari merek, model, plat..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <select
              className="bobo-select"
              style={{ width: 'auto', padding: '9px 14px', fontSize: 13 }}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'DEFAULT' | 'CHEAPEST' | 'EXPENSIVE')}
            >
              <option value="DEFAULT">Urutan Default</option>
              <option value="CHEAPEST">Harga Termurah</option>
              <option value="EXPENSIVE">Harga Termahal</option>
            </select>
            <label style={{ fontSize: 13, fontWeight: 600, color: '#334155', display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
              <input type="checkbox" checked={onlyAvailable} onChange={(e) => setOnlyAvailable(e.target.checked)} />
              Hanya tersedia
            </label>
          </div>
        </div>

        <div className="bobo-filter-pills" style={{ marginBottom: 24 }}>
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setActiveCategory(f.key)}
              className={`bobo-pill ${activeCategory === f.key ? 'active' : ''}`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="bobo-car-grid">
          {loadingCars && <div className="bobo-empty">Memuat katalog armada dari database…</div>}
          {!loadingCars && filteredCars.length === 0 && (
            <div className="bobo-empty">
              Tidak ada armada yang cocok dengan pencarian/filter saat ini.
            </div>
          )}
          {filteredCars.map((car) => {
            const isSelected = selectedCarId === car.id;
            const available = car.status === 'AVAILABLE';
            const badge = STATUS_BADGE[car.status] ?? STATUS_BADGE.AVAILABLE;
            return (
              <div key={car.id} className={`bobo-car-card ${isSelected ? 'selected' : ''}`}>
                <div className="bobo-car-img-wrap">
                  <VehicleImage car={car} />
                  <span className="bobo-badge-category">{car.categoryLabel}</span>
                  <span className={`bobo-badge-status ${badge.cls}`}>{badge.text}</span>
                </div>

                <div className="bobo-car-body">
                  <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>
                    {car.id} • Plat Nomor: {car.plateNumber}
                  </div>
                  <h3 style={{ margin: '4px 0 0', fontSize: 19, fontWeight: 800 }}>
                    {car.brand} {car.model}
                  </h3>

                  <div className="bobo-car-specs">
                    <span className="bobo-spec-item">💺 {car.seats} {car.vehicleType === 'MOTORCYCLE' ? 'Penumpang' : 'Kursi'}</span>
                    <span className="bobo-spec-item">⚙️ {car.transmission}</span>
                    {car.specs.map((s) => (
                      <span key={s} className="bobo-spec-item">
                        {s}
                      </span>
                    ))}
                    <span className="bobo-spec-item">📍 GPS Aktif</span>
                  </div>

                  <div style={{ marginTop: 'auto', paddingTop: 12, borderTop: '1px solid #f1f5f9' }}>
                    <div style={{ fontSize: 12, color: '#64748b' }}>Mulai dari</div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                      <div>
                        <span style={{ fontSize: 20, fontWeight: 800, color: '#007f71' }}>
                          Rp {car.pricePerDay.toLocaleString('id-ID')}
                        </span>
                        <span style={{ fontSize: 12, color: '#64748b' }}> /hari</span>
                      </div>

                      <button
                        type="button"
                        disabled={!available}
                        onClick={() => {
                          setSelectedCarId(car.id);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        style={{
                          padding: '9px 18px',
                          borderRadius: 999,
                          border: isSelected ? 'none' : '1.5px solid #00a896',
                          background: !available ? '#f1f5f9' : isSelected ? '#00a896' : '#ffffff',
                          color: !available ? '#94a3b8' : isSelected ? '#ffffff' : '#007f71',
                          borderColor: !available ? '#e2e8f0' : undefined,
                          fontWeight: 700,
                          fontSize: 13,
                          cursor: available ? 'pointer' : 'not-allowed'
                        }}
                      >
                        {!available ? 'Tidak tersedia' : isSelected ? '✓ Terpilih' : 'Pilih Unit'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Split Section: AI Car Advisor & Live GPS */}
      <div className="bobo-split-grid">
        <AICarAdvisorChat />
        <LiveGpsTrackerMap />
      </div>
    </div>
  );
}
