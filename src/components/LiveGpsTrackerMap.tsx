'use client';

import React, { useEffect, useState } from 'react';

interface TripSummary {
  vehicleId: string;
  name: string;
  plateNumber: string;
  vehicleType: 'CAR' | 'MOTORCYCLE';
  speedKmh: number;
  destination: { name: string };
}

/** Ringkasan telemetri armada untuk halaman publik (data dari Supabase, refresh tiap 4 detik). */
export default function LiveGpsTrackerMap() {
  const [trips, setTrips] = useState<TripSummary[]>([]);
  const [parkedCount, setParkedCount] = useState(0);

  const fetchFleet = async () => {
    try {
      const res = await fetch('/api/fleet', { cache: 'no-store' });
      const json = await res.json();
      if (json.data) {
        setTrips(json.data.trips ?? []);
        setParkedCount((json.data.parked ?? []).length);
      }
    } catch {
      // abaikan error polling
    }
  };

  useEffect(() => {
    fetchFleet();
    const interval = setInterval(fetchFleet, 4000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="bobo-panel">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 18 }}>📍 Live Fleet GPS Telemetry</h3>
          <span style={{ fontSize: 12, color: '#64748b' }}>
            {trips.length} armada sedang berjalan • {parkedCount} siap disewa
          </span>
        </div>
        <span style={{ fontSize: 12, fontWeight: 700, background: '#dcfce7', color: '#15803d', padding: '6px 12px', borderRadius: 999 }}>
          ● Live 4s
        </span>
      </div>

      {trips.length === 0 && (
        <div style={{ fontSize: 13, color: '#64748b' }}>Belum ada armada yang sedang dalam perjalanan.</div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
        {trips.slice(0, 6).map((t) => (
          <div key={t.vehicleId} style={{ background: '#f5f8f7', padding: 14, borderRadius: 16, border: '1px solid #e2e8f0' }}>
            <div style={{ fontWeight: 800, color: '#007f71', marginBottom: 6 }}>
              {t.vehicleType === 'MOTORCYCLE' ? '🏍️' : '🚗'} {t.name}
            </div>
            <div style={{ fontSize: 12.5, color: '#475569' }}>{t.plateNumber}</div>
            <div style={{ fontSize: 12.5, color: '#475569' }}>→ {t.destination.name}</div>
            <div
              style={{
                display: 'inline-block',
                marginTop: 8,
                fontSize: 12,
                fontWeight: 700,
                color: '#0f2926',
                background: '#e6f6f4',
                padding: '3px 10px',
                borderRadius: 999
              }}
            >
              ⚡ {Math.round(t.speedKmh)} km/jam
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
