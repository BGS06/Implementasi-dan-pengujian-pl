'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import AICarAdvisorChat from '@/components/AICarAdvisorChat';
import LiveGpsTrackerMap from '@/components/LiveGpsTrackerMap';
import { DESTINATIONS } from '@/lib/destinations';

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
  const [cars, setCars] = useState<CarItem[]>([]);
  const [loadingCars, setLoadingCars] = useState(true);
  const [activeCategory, setActiveCategory] = useState<string>('ALL');
  const [selectedCarId, setSelectedCarId] = useState<string>('');
  const [startDate, setStartDate] = useState<string>(todayPlus(0));
  const [endDate, setEndDate] = useState<string>(todayPlus(2));
  const [destinationName, setDestinationName] = useState<string>(DESTINATIONS[0].name);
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
    loadCars();
  }, []);

  // Bila dibuka lewat /#katalog, scroll ke katalog setelah data dimuat
  useEffect(() => {
    if (!loadingCars && window.location.hash === '#katalog') {
      document.getElementById('katalog')?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [loadingCars]);

  const filteredCars = useMemo(() => {
    if (activeCategory === 'ALL') return cars;
    if (activeCategory === 'CAR' || activeCategory === 'MOTORCYCLE') {
      return cars.filter((c) => c.vehicleType === activeCategory);
    }
    return cars.filter((c) => c.category === activeCategory);
  }, [cars, activeCategory]);

  const availableCars = cars.filter((c) => c.status === 'AVAILABLE');

  const handleBooking = async (e: React.FormEvent) => {
    e.preventDefault();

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
    if (!selectedCarId) {
      setNotification({ type: 'err', text: 'Pilih unit kendaraan terlebih dahulu.' });
      return;
    }

    setNotification({ type: 'info', text: 'Memproses reservasi armada...' });
    const res = await fetch('/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: user.id, carId: selectedCarId, startDate, endDate, destinationName })
    });
    const data = await res.json();
    if (res.ok) {
      const d = data.data;
      setNotification({
        type: 'ok',
        text: `✅ Reservasi berhasil! Kode: ${d.id} • ${d.carName} • ${d.totalDays} hari • Total: Rp ${d.totalPrice.toLocaleString('id-ID')}${d.membershipTier === 'VIP' ? ' (diskon VIP 10%)' : ''}`
      });
      setSelectedCarId('');
      loadCars();
    } else {
      setNotification({ type: 'err', text: `❌ Gagal: ${data.error}` });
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
        <form onSubmit={handleBooking}>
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
              <input type="date" className="bobo-input" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>

            <button type="submit" className="bobo-btn-primary">
              Pesan Sekarang
            </button>
          </div>

          {notification && (
            <div style={{ marginTop: 16, padding: '12px 16px', borderRadius: 12, fontWeight: 600, fontSize: 14, ...notifStyle }}>
              {notification.text}
            </div>
          )}
        </form>
      </section>

      {/* Katalog Armada */}
      <section id="katalog">
        <div className="bobo-section-header">
          <div>
            <span style={{ color: '#00a896', fontWeight: 700, fontSize: 13, textTransform: 'uppercase' }}>
              Katalog Armada • {cars.length} Unit
            </span>
            <h2 style={{ margin: '4px 0 0', fontSize: 26, fontWeight: 800 }}>Pilih Kendaraan Sesuai Gaya Perjalananmu</h2>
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
              Tidak ada armada pada kategori ini. Pastikan tabel <code>vehicles</code> di Supabase sudah terisi
              (jalankan YukJalan_SQL.sql).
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
