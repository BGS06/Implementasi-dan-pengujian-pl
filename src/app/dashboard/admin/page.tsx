'use client';

import React, { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { SessionUser } from '@/components/Navbar';

const FleetTrackingMap = dynamic(() => import('@/components/FleetTrackingMap'), {
  ssr: false,
  loading: () => <div className="bobo-panel">Memuat peta armada…</div>
});

interface CarItem {
  id: string;
  brand: string;
  model: string;
  plateNumber: string;
  category: string;
  categoryLabel: string;
  vehicleType: 'CAR' | 'MOTORCYCLE';
  seats: number;
  pricePerDay: number;
  status: 'AVAILABLE' | 'RENTED' | 'MAINTENANCE';
  imageUrl: string;
}

interface BookingPayment {
  paymentId: string;
  transactionId: string;
  status: 'PENDING' | 'PAID' | 'FAILED';
  label: string;
  reference: string;
}

interface BookingItem {
  id: string;
  userId: string;
  customerName: string;
  carName: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  totalPrice: number;
  destinationName: string | null;
  status: 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';
  payment: BookingPayment | null;
}

interface CustomerItem {
  id: string;
  name: string;
  email: string;
  driverLicenseNumber: string;
  membershipTier: 'REGULAR' | 'VIP';
  loyaltyPoints: number;
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const [adminUser, setAdminUser] = useState<SessionUser | null>(null);
  const [cars, setCars] = useState<CarItem[]>([]);
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [customers, setCustomers] = useState<CustomerItem[]>([]);

  // Filter daftar pesanan & armada
  const [bookingSearch, setBookingSearch] = useState('');
  const [bookingStatusFilter, setBookingStatusFilter] = useState('ALL');
  const [carSearch, setCarSearch] = useState('');
  const [carStatusFilter, setCarStatusFilter] = useState('ALL');

  // Form tambah unit baru
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [plateNumber, setPlateNumber] = useState('');
  const [category, setCategory] = useState('FAMILY_CAR');
  const [seats, setSeats] = useState(7);
  const [pricePerDay, setPricePerDay] = useState(650000);
  const [actionMsg, setActionMsg] = useState('');

  const loadData = async () => {
    const [carRes, bookRes, custRes] = await Promise.all([
      fetch('/api/cars', { cache: 'no-store' }),
      fetch('/api/bookings', { cache: 'no-store' }),
      fetch('/api/customers', { cache: 'no-store' })
    ]);
    const carJson = await carRes.json();
    const bookJson = await bookRes.json();
    const custJson = await custRes.json();
    if (carJson.data) setCars(carJson.data);
    if (bookJson.data) setBookings(bookJson.data);
    if (custJson.data) setCustomers(custJson.data);
  };

  useEffect(() => {
    const raw = localStorage.getItem('yukjalan_user');
    if (!raw) {
      router.push('/login');
      return;
    }
    const parsed: SessionUser = JSON.parse(raw);
    if (parsed.role !== 'ADMIN') {
      router.push('/dashboard/customer');
      return;
    }
    setAdminUser(parsed);
    loadData();
  }, [router]);

  const callApi = async (url: string, method: string, body: unknown, okMsg: string) => {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const json = await res.json().catch(() => ({}));
    setActionMsg(res.ok ? `✅ ${okMsg}` : `❌ ${json.error || 'Terjadi kesalahan'}`);
    loadData();
    return res.ok;
  };

  const handleUpdateBooking = (id: string, status: BookingItem['status']) =>
    callApi('/api/bookings', 'PATCH', { id, status }, `Status booking ${id} diubah menjadi ${status}`);

  const handleMarkPaid = (paymentId: string) =>
    callApi('/api/payments', 'PATCH', { paymentId, status: 'PAID' }, `Pembayaran ${paymentId} ditandai LUNAS (PAID)`);

  const handleUpdateCarStatus = (id: string, status: CarItem['status']) =>
    callApi('/api/cars', 'PATCH', { id, status }, `Status armada ${id} diubah menjadi ${status}`);

  const handleToggleMembership = (c: CustomerItem) => {
    const targetTier = c.membershipTier === 'VIP' ? 'REGULAR' : 'VIP';
    return callApi(
      '/api/customers',
      'PATCH',
      { userId: c.id, targetTier },
      `Membership ${c.name} diubah menjadi ${targetTier}`
    );
  };

  const handleAddCar = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await callApi(
      '/api/cars',
      'POST',
      { brand, model, plateNumber, category, seats, pricePerDay },
      `${brand} ${model} berhasil ditambahkan`
    );
    if (ok) {
      setBrand('');
      setModel('');
      setPlateNumber('');
    }
  };

  const filteredBookings = useMemo(() => {
    const q = bookingSearch.trim().toLowerCase();
    return bookings.filter((b) => {
      if (bookingStatusFilter !== 'ALL' && b.status !== bookingStatusFilter) return false;
      if (!q) return true;
      return `${b.id} ${b.carName} ${b.customerName} ${b.userId}`.toLowerCase().includes(q);
    });
  }, [bookings, bookingSearch, bookingStatusFilter]);

  const filteredCars = useMemo(() => {
    const q = carSearch.trim().toLowerCase();
    return cars.filter((c) => {
      if (carStatusFilter !== 'ALL' && c.status !== carStatusFilter) return false;
      if (!q) return true;
      return `${c.id} ${c.brand} ${c.model} ${c.plateNumber} ${c.categoryLabel}`.toLowerCase().includes(q);
    });
  }, [cars, carSearch, carStatusFilter]);

  const totalRevenue = bookings
    .filter((b) => b.status !== 'CANCELLED')
    .reduce((acc, cur) => acc + cur.totalPrice, 0);

  if (!adminUser) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
      {/* Banner Header Admin */}
      <div
        style={{
          background: 'linear-gradient(125deg, #0f2926 0%, #115e59 100%)',
          color: '#fff',
          padding: 28,
          borderRadius: 24,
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
              display: 'inline-flex',
              alignItems: 'center',
              background: '#00a896',
              color: '#ffffff',
              padding: '6px 16px',
              borderRadius: 999,
              fontSize: 13,
              fontWeight: 800,
              letterSpacing: '0.5px',
              textTransform: 'uppercase'
            }}
          >
            🛠️ Panel Kontrol Admin Host
          </span>
          <h2 style={{ margin: '14px 0 4px', fontSize: 28 }}>Selamat Bertugas, {adminUser.name}</h2>
          <p style={{ margin: 0, color: '#ccfbf1', fontSize: 14 }}>
            Kelola ketersediaan unit kendaraan, verifikasi pesanan &amp; pembayaran, membership pelanggan, dan pantau telemetri GPS.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <div style={{ background: 'rgba(255,255,255,0.12)', padding: '14px 20px', borderRadius: 16 }}>
            <div style={{ fontSize: 12, color: '#99f6e4' }}>Total Pendapatan Aktif</div>
            <div style={{ fontSize: 22, fontWeight: 800 }}>Rp {totalRevenue.toLocaleString('id-ID')}</div>
          </div>
          <div style={{ background: 'rgba(255,255,255,0.12)', padding: '14px 20px', borderRadius: 16 }}>
            <div style={{ fontSize: 12, color: '#99f6e4' }}>Armada / Order / Pelanggan</div>
            <div style={{ fontSize: 22, fontWeight: 800 }}>
              {cars.length} Unit • {bookings.length} Order • {customers.length} User
            </div>
          </div>
        </div>
      </div>

      {actionMsg && (
        <div
          style={{
            padding: '12px 16px',
            borderRadius: 12,
            background: actionMsg.startsWith('❌') ? '#fee2e2' : '#e6f6f4',
            color: actionMsg.startsWith('❌') ? '#b91c1c' : '#007f71',
            fontWeight: 700,
            fontSize: 14
          }}
        >
          {actionMsg}
        </div>
      )}

      {/* Peta Interaktif Pelacakan Armada */}
      <FleetTrackingMap />

      {/* Manajemen Pesanan Penyewa */}
      <div className="bobo-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
          <h3 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>
            📋 Koordinasi &amp; Verifikasi Pesanan Penyewa ({filteredBookings.length})
          </h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input
              type="search"
              className="bobo-input"
              style={{ width: 200, padding: '8px 12px', fontSize: 13 }}
              placeholder="Cari ID / nama / unit..."
              value={bookingSearch}
              onChange={(e) => setBookingSearch(e.target.value)}
            />
            <select
              className="bobo-select"
              style={{ width: 'auto', padding: '8px 12px', fontSize: 13 }}
              value={bookingStatusFilter}
              onChange={(e) => setBookingStatusFilter(e.target.value)}
            >
              <option value="ALL">Semua Status</option>
              <option value="PENDING">PENDING</option>
              <option value="CONFIRMED">CONFIRMED</option>
              <option value="COMPLETED">COMPLETED</option>
              <option value="CANCELLED">CANCELLED</option>
            </select>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxHeight: 400, overflowY: 'auto' }}>
          {filteredBookings.map((b) => (
            <div
              key={b.id}
              style={{
                padding: 16,
                borderRadius: 14,
                border: '1px solid #e2e8f0',
                background: '#f8fafc',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 12
              }}
            >
              <div>
                <div style={{ fontWeight: 800, fontSize: 16, color: '#0f2926' }}>
                  {b.carName} <span style={{ fontSize: 12, color: '#64748b' }}>({b.id})</span>
                </div>
                <div style={{ fontSize: 13, color: '#475569', marginTop: 4 }}>
                  Penyewa: <strong>{b.customerName}</strong> ({b.userId}) • Jadwal: {b.startDate} s/d {b.endDate} ({b.totalDays} hari)
                  {b.destinationName ? ` • Tujuan: ${b.destinationName}` : ''}
                </div>
                {b.payment && (
                  <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
                    Pembayaran: <strong>{b.payment.label}</strong> ({b.payment.transactionId}) • Status:{' '}
                    <strong style={{ color: b.payment.status === 'PAID' ? '#15803d' : b.payment.status === 'FAILED' ? '#b91c1c' : '#b45309' }}>
                      {b.payment.status}
                    </strong>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                {b.payment?.status === 'PENDING' && (
                  <button
                    type="button"
                    onClick={() => handleMarkPaid(b.payment!.paymentId)}
                    className="bobo-pill active"
                    style={{ padding: '7px 12px', fontSize: 12 }}
                  >
                    ✓ Tandai Lunas
                  </button>
                )}
                <strong style={{ color: '#007f71', fontSize: 16 }}>
                  Rp {b.totalPrice.toLocaleString('id-ID')}
                </strong>
                <select
                  value={b.status}
                  onChange={(e) => handleUpdateBooking(b.id, e.target.value as BookingItem['status'])}
                  className="bobo-select"
                  style={{ width: 'auto', padding: '8px 14px', fontSize: 13 }}
                >
                  <option value="PENDING">PENDING</option>
                  <option value="CONFIRMED">CONFIRMED</option>
                  <option value="COMPLETED">COMPLETED</option>
                  <option value="CANCELLED">CANCELLED</option>
                </select>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Manajemen Armada & Form Tambah Unit */}
      <div className="bobo-split-grid">
        <div className="bobo-panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
            <h3 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>
              🚗 Status Operasional Armada ({filteredCars.length})
            </h3>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <input
                type="search"
                className="bobo-input"
                style={{ width: 145, padding: '7px 10px', fontSize: 12.5 }}
                placeholder="Cari unit/plat..."
                value={carSearch}
                onChange={(e) => setCarSearch(e.target.value)}
              />
              <select
                className="bobo-select"
                style={{ width: 'auto', padding: '7px 10px', fontSize: 12.5 }}
                value={carStatusFilter}
                onChange={(e) => setCarStatusFilter(e.target.value)}
              >
                <option value="ALL">Semua</option>
                <option value="AVAILABLE">AVAILABLE</option>
                <option value="RENTED">RENTED</option>
                <option value="MAINTENANCE">MAINTENANCE</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxHeight: 420, overflowY: 'auto' }}>
            {filteredCars.map((c) => (
              <div
                key={c.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: 12,
                  borderRadius: 12,
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  gap: 10
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <img
                    src={c.imageUrl}
                    alt={c.model}
                    style={{ width: 64, height: 44, objectFit: 'cover', borderRadius: 8 }}
                  />
                  <div>
                    <div style={{ fontWeight: 800, fontSize: 14 }}>
                      {c.id} • {c.brand} {c.model}
                    </div>
                    <div style={{ fontSize: 12, color: '#64748b' }}>
                      {c.categoryLabel} • {c.plateNumber} • Rp {c.pricePerDay.toLocaleString('id-ID')}/hari
                    </div>
                  </div>
                </div>

                <select
                  value={c.status}
                  onChange={(e) => handleUpdateCarStatus(c.id, e.target.value as CarItem['status'])}
                  className="bobo-select"
                  style={{ width: 'auto', padding: '7px 12px', fontSize: 12 }}
                >
                  <option value="AVAILABLE">AVAILABLE</option>
                  <option value="RENTED">RENTED</option>
                  <option value="MAINTENANCE">MAINTENANCE</option>
                </select>
              </div>
            ))}
          </div>
        </div>

        <div className="bobo-panel">
          <h3 style={{ marginTop: 0, fontSize: 19, fontWeight: 800 }}>➕ Tambah Unit Kendaraan Baru</h3>
          <form onSubmit={handleAddCar} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <input
                className="bobo-input"
                placeholder="Merek (cth: Toyota)"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                required
              />
              <input
                className="bobo-input"
                placeholder="Model (cth: Raize GR)"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                required
              />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
              <input
                className="bobo-input"
                placeholder="Plat Nomor (L-1234-YJ)"
                value={plateNumber}
                onChange={(e) => setPlateNumber(e.target.value)}
                required
              />
              <select
                className="bobo-select"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="CITY_CAR">City Car</option>
                <option value="FAMILY_CAR">Family Car</option>
                <option value="LUXURY_CAR">Luxury Car</option>
                <option value="ELECTRIC_CAR">Electric Car</option>
                <option value="SCOOTER">Skuter</option>
                <option value="SPORT_MOTOR">Motor Sport</option>
                <option value="ADVENTURE_MOTOR">Motor Adventure</option>
                <option value="ELECTRIC_MOTOR">Motor Listrik</option>
              </select>
              <input
                type="number"
                className="bobo-input"
                placeholder="Kursi"
                value={seats}
                min={1}
                onChange={(e) => setSeats(Number(e.target.value))}
                required
              />
            </div>
            <input
              type="number"
              className="bobo-input"
              placeholder="Harga Sewa per Hari (Rp)"
              value={pricePerDay}
              min={10000}
              onChange={(e) => setPricePerDay(Number(e.target.value))}
              required
            />
            <button type="submit" className="bobo-btn-primary">
              Simpan Armada Baru
            </button>
          </form>
        </div>
      </div>

      {/* Manajemen Pelanggan & Membership */}
      <div className="bobo-panel">
        <h3 style={{ marginTop: 0, fontSize: 19, fontWeight: 800 }}>
          👥 Manajemen Pelanggan &amp; Membership ({customers.length})
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 12 }}>
          {customers.map((c) => (
            <div
              key={c.id}
              style={{
                padding: 14,
                borderRadius: 14,
                border: '1px solid #e2e8f0',
                background: '#f8fafc',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 10
              }}
            >
              <div>
                <div style={{ fontWeight: 800, fontSize: 14.5, color: '#0f2926' }}>
                  {c.name} <span style={{ fontSize: 12, color: '#64748b' }}>({c.id})</span>
                </div>
                <div style={{ fontSize: 12, color: '#475569' }}>{c.email}</div>
                <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                  SIM: {c.driverLicenseNumber} • <strong>{c.loyaltyPoints} poin</strong>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleToggleMembership(c)}
                className={`bobo-pill ${c.membershipTier === 'VIP' ? 'active' : ''}`}
                style={{ padding: '6px 12px', fontSize: 12 }}
                title="Klik untuk mengubah tier membership"
              >
                {c.membershipTier === 'VIP' ? '★ VIP (10%)' : 'REGULAR'}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
