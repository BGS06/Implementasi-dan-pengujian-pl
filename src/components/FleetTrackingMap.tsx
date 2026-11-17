'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import type * as Leaflet from 'leaflet';

/* ======================= Tipe data ======================= */
interface Destination {
  name: string;
  latitude: number;
  longitude: number;
}

interface FleetTrip {
  vehicleId: string;
  name: string;
  plateNumber: string;
  vehicleType: 'CAR' | 'MOTORCYCLE';
  categoryLabel: string;
  latitude: number;
  longitude: number;
  speedKmh: number;
  bookingId: string | null;
  customerName: string | null;
  startDate: string | null;
  endDate: string | null;
  destination: Destination;
}

interface ParkedVehicle {
  vehicleId: string;
  name: string;
  plateNumber: string;
  status: string;
  latitude: number;
  longitude: number;
  vehicleType: string;
}

type LatLng = [number, number];

interface SimState {
  trip: FleetTrip;
  route: LatLng[];
  cum: number[]; // jarak kumulatif (meter) tiap titik rute
  total: number; // panjang rute (meter)
  progress: number; // meter yang sudah ditempuh pada rute
  speed: number; // km/jam saat ini
  targetSpeed: number;
  heading: number; // derajat dari utara
  position: LatLng;
  arrived: boolean;
  routeSource: 'Jalan (OSRM)' | 'Garis lurus';
  lastUpdate: Date;
  layers: {
    marker: Leaflet.Marker;
    remaining: Leaflet.Polyline;
    traveled: Leaflet.Polyline;
    dest: Leaflet.Marker;
  } | null;
}

/* ======================= Util geo ======================= */
const R = 6371000;
const toRad = (d: number) => (d * Math.PI) / 180;
const toDeg = (r: number) => (r * 180) / Math.PI;

function haversine(a: LatLng, b: LatLng): number {
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function bearing(a: LatLng, b: LatLng): number {
  const y = Math.sin(toRad(b[1] - a[1])) * Math.cos(toRad(b[0]));
  const x =
    Math.cos(toRad(a[0])) * Math.sin(toRad(b[0])) -
    Math.sin(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.cos(toRad(b[1] - a[1]));
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

const COMPASS = ['Utara', 'Timur Laut', 'Timur', 'Tenggara', 'Selatan', 'Barat Daya', 'Barat', 'Barat Laut'];
const compass = (deg: number) => COMPASS[Math.round(deg / 45) % 8];

function cumulative(route: LatLng[]): number[] {
  const out = [0];
  for (let i = 1; i < route.length; i++) out.push(out[i - 1] + haversine(route[i - 1], route[i]));
  return out;
}

/** Posisi & heading pada jarak tertentu di sepanjang rute. */
function pointAt(route: LatLng[], cum: number[], dist: number): { pos: LatLng; idx: number; heading: number } {
  if (dist <= 0) return { pos: route[0], idx: 0, heading: route.length > 1 ? bearing(route[0], route[1]) : 0 };
  const last = route.length - 1;
  if (dist >= cum[last]) return { pos: route[last], idx: last, heading: last > 0 ? bearing(route[last - 1], route[last]) : 0 };
  let i = 1;
  while (i < cum.length && cum[i] < dist) i++;
  const segLen = cum[i] - cum[i - 1] || 1;
  const t = (dist - cum[i - 1]) / segLen;
  const a = route[i - 1];
  const b = route[i];
  return { pos: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], idx: i, heading: bearing(a, b) };
}

/** Rute jalan dari OSRM (fallback garis lurus bila gagal). */
async function fetchRoute(from: LatLng, to: LatLng): Promise<{ route: LatLng[]; source: SimState['routeSource'] }> {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 7000);
    const url = `https://router.project-osrm.org/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson`;
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(timer);
    const json = await res.json();
    const coords: [number, number][] | undefined = json?.routes?.[0]?.geometry?.coordinates;
    if (coords && coords.length > 1) {
      const route = coords.map(([lng, lat]) => [lat, lng] as LatLng);
      route[0] = from; // mulai tepat dari posisi GPS
      return { route, source: 'Jalan (OSRM)' };
    }
  } catch {
    /* fallback di bawah */
  }
  const steps = 40;
  const route: LatLng[] = [];
  for (let i = 0; i <= steps; i++) {
    route.push([from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps]);
  }
  return { route, source: 'Garis lurus' };
}

/* ======================= Konstanta simulasi ======================= */
const TICK_MS = 1000;
const SIM_FACTOR = 8; // 1 detik nyata = 8 detik perjalanan (agar pergerakan terlihat)
const PERSIST_EVERY = 5; // simpan telemetri ke Supabase tiap 5 tick
const REFRESH_MS = 15000;
const SURABAYA: LatLng = [-7.2756, 112.7426];

const COLORS = ['#00a896', '#2563eb', '#f97316', '#9333ea', '#e11d48', '#0891b2', '#65a30d', '#ca8a04'];

function speedRange(type: FleetTrip['vehicleType']): [number, number] {
  return type === 'MOTORCYCLE' ? [25, 65] : [30, 80];
}

function formatDistance(m: number) {
  return m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`;
}

function formatEta(meters: number, kmh: number) {
  if (meters <= 5) return 'Tiba';
  const v = Math.max(kmh, 20);
  const minutes = Math.round((meters / 1000 / v) * 60);
  if (minutes < 1) return '< 1 menit';
  if (minutes < 60) return `${minutes} menit`;
  return `${Math.floor(minutes / 60)} j ${minutes % 60} m`;
}

/* ======================= Komponen ======================= */
export default function FleetTrackingMap() {
  const mapEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Leaflet.Map | null>(null);
  const LRef = useRef<typeof Leaflet | null>(null);
  const sims = useRef<Map<string, SimState>>(new Map());
  const parkedLayer = useRef<Leaflet.LayerGroup | null>(null);
  const colorIdx = useRef<Map<string, string>>(new Map());
  const tickCount = useRef(0);
  const fittedOnce = useRef(false);

  const [, setTick] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showParked, setShowParked] = useState(true);
  const [parked, setParked] = useState<ParkedVehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const selectedRef = useRef<string | null>(null);
  selectedRef.current = selectedId;

  const colorFor = (id: string) => {
    if (!colorIdx.current.has(id)) colorIdx.current.set(id, COLORS[colorIdx.current.size % COLORS.length]);
    return colorIdx.current.get(id)!;
  };

  /* ---------- Gaya garis rute (rute terpilih ditebalkan) ---------- */
  const restyle = useCallback(() => {
    sims.current.forEach((s, id) => {
      if (!s.layers) return;
      const sel = selectedRef.current === id;
      const dim = selectedRef.current !== null && !sel;
      s.layers.remaining.setStyle({ weight: sel ? 7 : 4, opacity: dim ? 0.35 : 0.9 });
      s.layers.traveled.setStyle({ opacity: dim ? 0.2 : 0.6 });
      const el = s.layers.marker.getElement();
      if (el) el.classList.toggle('fleet-marker-selected', sel);
      if (sel) s.layers.remaining.bringToFront();
    });
  }, []);

  /* ---------- Buat layer Leaflet untuk satu perjalanan ---------- */
  const createLayers = (s: SimState) => {
    const L = LRef.current;
    const map = mapRef.current;
    if (!L || !map) return;
    const color = colorFor(s.trip.vehicleId);
    const emoji = s.trip.vehicleType === 'MOTORCYCLE' ? '🏍️' : '🚗';

    const icon = L.divIcon({
      className: 'fleet-marker-wrap',
      html: `<div class="fleet-marker" style="--c:${color}">
               <div class="fleet-arrow" style="transform:rotate(${s.heading}deg)"><span></span></div>
               <div class="fleet-emoji">${emoji}</div>
             </div>`,
      iconSize: [44, 44],
      iconAnchor: [22, 22]
    });
    const marker = L.marker(s.position, { icon, zIndexOffset: 1000 })
      .addTo(map)
      .bindTooltip(`${s.trip.name} • ${s.trip.plateNumber}`, { direction: 'top', offset: [0, -20] })
      .on('click', () => setSelectedId(s.trip.vehicleId));

    const idx = pointAt(s.route, s.cum, s.progress).idx;
    const remaining = L.polyline([s.position, ...s.route.slice(idx)], { color, weight: 4, opacity: 0.9 })
      .addTo(map)
      .on('click', () => setSelectedId(s.trip.vehicleId));
    const traveled = L.polyline([...s.route.slice(0, idx), s.position], {
      color: '#64748b',
      weight: 3,
      opacity: 0.6,
      dashArray: '6 8'
    }).addTo(map);

    const destIcon = L.divIcon({
      className: 'fleet-dest-wrap',
      html: `<div class="fleet-dest" style="--c:${color}">🏁</div>`,
      iconSize: [30, 30],
      iconAnchor: [8, 28]
    });
    const dest = L.marker([s.trip.destination.latitude, s.trip.destination.longitude], { icon: destIcon })
      .addTo(map)
      .bindTooltip(`Tujuan ${s.trip.name}: ${s.trip.destination.name}`, { direction: 'top', offset: [6, -24] })
      .on('click', () => setSelectedId(s.trip.vehicleId));

    s.layers = { marker, remaining, traveled, dest };
  };

  const removeLayers = (s: SimState) => {
    if (!s.layers) return;
    s.layers.marker.remove();
    s.layers.remaining.remove();
    s.layers.traveled.remove();
    s.layers.dest.remove();
    s.layers = null;
  };

  /* ---------- Ambil daftar armada dari API ---------- */
  const loadFleet = useCallback(async () => {
    try {
      const res = await fetch('/api/fleet', { cache: 'no-store' });
      const json = await res.json();
      const trips: FleetTrip[] = json?.data?.trips ?? [];
      setParked(json?.data?.parked ?? []);
      setError('');

      const incoming = new Set(trips.map((t) => t.vehicleId));
      // Hapus armada yang sudah tidak disewa
      sims.current.forEach((s, id) => {
        if (!incoming.has(id)) {
          removeLayers(s);
          sims.current.delete(id);
        }
      });

      // Tambah armada baru yang sedang berjalan
      await Promise.all(
        trips
          .filter((t) => !sims.current.has(t.vehicleId))
          .map(async (trip) => {
            const from: LatLng = [trip.latitude, trip.longitude];
            const to: LatLng = [trip.destination.latitude, trip.destination.longitude];
            const { route, source } = await fetchRoute(from, to);
            const cum = cumulative(route);
            const [min, max] = speedRange(trip.vehicleType);
            const initialSpeed = trip.speedKmh > 0 ? trip.speedKmh : min + Math.random() * (max - min) * 0.5;
            const s: SimState = {
              trip,
              route,
              cum,
              total: cum[cum.length - 1],
              progress: 0,
              speed: initialSpeed,
              targetSpeed: min + Math.random() * (max - min),
              heading: route.length > 1 ? bearing(route[0], route[1]) : 0,
              position: from,
              arrived: haversine(from, to) < 30,
              routeSource: source,
              lastUpdate: new Date(),
              layers: null
            };
            if (s.arrived) s.speed = 0;
            sims.current.set(trip.vehicleId, s);
            createLayers(s);
          })
      );

      // Perbarui data booking (pelanggan, tanggal) tanpa mereset posisi
      trips.forEach((t) => {
        const s = sims.current.get(t.vehicleId);
        if (s) s.trip = { ...s.trip, customerName: t.customerName, startDate: t.startDate, endDate: t.endDate, bookingId: t.bookingId };
      });

      if (!fittedOnce.current && mapRef.current && LRef.current) {
        const pts: LatLng[] = [];
        sims.current.forEach((s) => {
          pts.push(s.position, [s.trip.destination.latitude, s.trip.destination.longitude]);
        });
        if (pts.length) {
          mapRef.current.fitBounds(LRef.current.latLngBounds(pts), { padding: [40, 40], maxZoom: 14 });
          fittedOnce.current = true;
        }
      }
      restyle();
      setTick((t) => t + 1);
    } catch {
      setError('Gagal memuat data armada dari server.');
    } finally {
      setLoading(false);
    }
  }, [restyle]);

  /* ---------- Simulasi pergerakan per tick ---------- */
  const step = useCallback(() => {
    tickCount.current += 1;
    const persist: { vehicleId: string; latitude: number; longitude: number; speedKmh: number }[] = [];

    sims.current.forEach((s) => {
      if (s.arrived) {
        s.speed = 0;
      } else {
        const [min, max] = speedRange(s.trip.vehicleType);
        if (tickCount.current % 8 === 0 || Math.random() < 0.05) {
          s.targetSpeed = min + Math.random() * (max - min);
        }
        const remaining = s.total - s.progress;
        const target = remaining < 400 ? Math.max(10, (remaining / 400) * s.targetSpeed) : s.targetSpeed;
        s.speed += (target - s.speed) * 0.2 + (Math.random() - 0.5) * 2;
        s.speed = Math.max(5, Math.min(max + 5, s.speed));

        const meters = (s.speed / 3.6) * (TICK_MS / 1000) * SIM_FACTOR;
        s.progress = Math.min(s.total, s.progress + meters);
        const p = pointAt(s.route, s.cum, s.progress);
        s.position = p.pos;
        s.heading = p.heading;
        if (s.progress >= s.total - 1) {
          s.arrived = true;
          s.speed = 0;
        }
        s.lastUpdate = new Date();

        if (s.layers) {
          s.layers.marker.setLatLng(s.position);
          const arrow = s.layers.marker.getElement()?.querySelector('.fleet-arrow') as HTMLElement | null;
          if (arrow) arrow.style.transform = `rotate(${s.heading}deg)`;
          s.layers.remaining.setLatLngs([s.position, ...s.route.slice(p.idx)]);
          s.layers.traveled.setLatLngs([...s.route.slice(0, p.idx), s.position]);
        }
      }
      persist.push({
        vehicleId: s.trip.vehicleId,
        latitude: s.position[0],
        longitude: s.position[1],
        speedKmh: Number(s.speed.toFixed(1))
      });
    });

    if (tickCount.current % PERSIST_EVERY === 0 && persist.length) {
      fetch('/api/fleet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(persist)
      }).catch(() => undefined);
    }

    // Kamera mengikuti armada terpilih
    const sel = selectedRef.current ? sims.current.get(selectedRef.current) : null;
    if (sel && mapRef.current && !sel.arrived) {
      const map = mapRef.current;
      if (!map.getBounds().pad(-0.2).contains(sel.position)) map.panTo(sel.position, { animate: true });
    }
    setTick((t) => t + 1);
  }, []);

  /* ---------- Inisialisasi peta ---------- */
  useEffect(() => {
    let cancelled = false;
    let tickTimer: ReturnType<typeof setInterval> | undefined;
    let refreshTimer: ReturnType<typeof setInterval> | undefined;

    (async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !mapEl.current) return;
      LRef.current = L;

      const map = L.map(mapEl.current, { zoomControl: true, scrollWheelZoom: true }).setView(SURABAYA, 12);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors'
      }).addTo(map);
      L.control.scale({ imperial: false }).addTo(map);
      parkedLayer.current = L.layerGroup().addTo(map);
      map.on('click', () => setSelectedId(null));
      mapRef.current = map;

      await loadFleet();
      if (cancelled) return;
      tickTimer = setInterval(step, TICK_MS);
      refreshTimer = setInterval(loadFleet, REFRESH_MS);
    })();

    return () => {
      cancelled = true;
      if (tickTimer) clearInterval(tickTimer);
      if (refreshTimer) clearInterval(refreshTimer);
      sims.current.forEach((s) => removeLayers(s));
      sims.current.clear();
      mapRef.current?.remove();
      mapRef.current = null;
      fittedOnce.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------- Marker armada parkir ---------- */
  useEffect(() => {
    const L = LRef.current;
    const layer = parkedLayer.current;
    if (!L || !layer) return;
    layer.clearLayers();
    if (!showParked) return;
    parked.forEach((p) => {
      L.circleMarker([p.latitude, p.longitude], {
        radius: 5,
        color: p.status === 'MAINTENANCE' ? '#dc2626' : '#475569',
        weight: 1.5,
        fillColor: p.status === 'MAINTENANCE' ? '#fecaca' : '#cbd5e1',
        fillOpacity: 0.9
      })
        .bindTooltip(`${p.name} (${p.plateNumber}) • ${p.status === 'MAINTENANCE' ? 'Perawatan' : 'Parkir / Tersedia'}`)
        .addTo(layer);
    });
  }, [parked, showParked, loading]);

  useEffect(() => {
    restyle();
    const s = selectedId ? sims.current.get(selectedId) : null;
    if (s && mapRef.current) mapRef.current.flyTo(s.position, Math.max(mapRef.current.getZoom(), 14), { duration: 0.8 });
  }, [selectedId, restyle]);

  const list = Array.from(sims.current.values());
  const selected = selectedId ? sims.current.get(selectedId) ?? null : null;

  const fitAll = () => {
    const L = LRef.current;
    if (!L || !mapRef.current) return;
    const pts: LatLng[] = [];
    sims.current.forEach((s) => pts.push(s.position, [s.trip.destination.latitude, s.trip.destination.longitude]));
    if (pts.length) mapRef.current.fitBounds(L.latLngBounds(pts), { padding: [40, 40], maxZoom: 14 });
    setSelectedId(null);
  };

  const restartTrip = async (vehicleId: string) => {
    const s = sims.current.get(vehicleId);
    if (!s) return;
    const origin: LatLng = [-7.2575, 112.7521];
    const to: LatLng = [s.trip.destination.latitude, s.trip.destination.longitude];
    const { route, source } = await fetchRoute(origin, to);
    const cum = cumulative(route);
    const [min, max] = speedRange(s.trip.vehicleType);

    s.route = route;
    s.cum = cum;
    s.total = cum[cum.length - 1];
    s.progress = 0;
    s.position = origin;
    s.arrived = false;
    s.speed = min + Math.random() * (max - min) * 0.5;
    s.targetSpeed = min + Math.random() * (max - min);
    s.heading = route.length > 1 ? bearing(route[0], route[1]) : 0;
    s.routeSource = source;
    s.lastUpdate = new Date();

    removeLayers(s);
    createLayers(s);
    restyle();
    if (mapRef.current && LRef.current) {
      mapRef.current.fitBounds(LRef.current.latLngBounds([origin, to]), { padding: [40, 40], maxZoom: 14 });
    }
    fetch('/api/fleet', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vehicleId, latitude: origin[0], longitude: origin[1], speedKmh: Math.round(s.speed) })
    }).catch(() => undefined);
    setTick((t) => t + 1);
  };

  return (
    <div className="bobo-panel">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>🗺️ Peta Pelacakan Armada Tersewa</h3>
          <span style={{ fontSize: 12.5, color: '#64748b' }}>
            Klik armada yang sedang berjalan untuk melihat kecepatan, arah, tujuan &amp; garis rute. Scroll / tombol +/− untuk zoom.
          </span>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <label style={{ fontSize: 13, color: '#334155', display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
            <input type="checkbox" checked={showParked} onChange={(e) => setShowParked(e.target.checked)} />
            Tampilkan armada parkir
          </label>
          <button type="button" className="bobo-pill" onClick={fitAll}>
            ⤢ Lihat semua
          </button>
          <span style={{ fontSize: 12, fontWeight: 700, background: '#dcfce7', color: '#15803d', padding: '6px 12px', borderRadius: 999 }}>
            ● {list.length} armada berjalan
          </span>
        </div>
      </div>

      <div className="fleet-layout">
        <div className="fleet-map-wrap">
          <div ref={mapEl} className="fleet-map" />
          {loading && <div className="fleet-map-overlay">Memuat peta &amp; rute armada…</div>}
          {!loading && list.length === 0 && (
            <div className="fleet-map-overlay" style={{ background: 'rgba(255,255,255,0.85)' }}>
              Belum ada armada yang sedang disewa. Ubah status armada menjadi <b>&nbsp;RENTED&nbsp;</b> atau buat booking baru.
            </div>
          )}
          <div className="fleet-legend">
            <div><span className="lg-line" /> Rute menuju tujuan</div>
            <div><span className="lg-dash" /> Jalur yang sudah dilalui</div>
            <div>🏁 Titik tujuan</div>
            <div><span className="lg-dot" /> Armada parkir</div>
            <div style={{ color: '#94a3b8' }}>Simulasi telemetri {SIM_FACTOR}× lebih cepat</div>
          </div>
        </div>

        <aside className="fleet-side">
          {selected ? (
            <VehicleDetail
              s={selected}
              color={colorFor(selected.trip.vehicleId)}
              onClose={() => setSelectedId(null)}
              onRestart={() => restartTrip(selected.trip.vehicleId)}
            />
          ) : (
            <div style={{ fontSize: 13, color: '#64748b', padding: '4px 2px 10px' }}>
              Pilih armada pada peta atau daftar di bawah untuk melihat detail perjalanan.
            </div>
          )}

          <div style={{ fontSize: 12, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', margin: '10px 0 4px' }}>
            Armada sedang berjalan ({list.length})
          </div>
          <div style={{ fontSize: 11.5, color: '#64748b', marginBottom: 8 }}>
            Menampilkan unit berstatus <b>RENTED</b> atau booking aktif hari ini. Ubah status unit ke <b>RENTED</b> di bawah atau buat booking baru untuk memantau unit lain.
          </div>
          {error && <div style={{ color: '#b91c1c', fontSize: 13 }}>{error}</div>}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {list.map((s) => {
              const remaining = Math.max(0, s.total - s.progress);
              const active = selectedId === s.trip.vehicleId;
              return (
                <button
                  key={s.trip.vehicleId}
                  type="button"
                  onClick={() => setSelectedId(active ? null : s.trip.vehicleId)}
                  className={`fleet-item ${active ? 'active' : ''}`}
                  style={{ borderLeftColor: colorFor(s.trip.vehicleId) }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <strong style={{ fontSize: 13.5 }}>
                      {s.trip.vehicleType === 'MOTORCYCLE' ? '🏍️' : '🚗'} {s.trip.name}
                    </strong>
                    <span style={{ fontSize: 12, fontWeight: 800, color: s.arrived ? '#64748b' : '#007f71' }}>
                      {s.arrived ? 'Tiba' : `${Math.round(s.speed)} km/j`}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                    → {s.trip.destination.name} • {formatDistance(remaining)}
                  </div>
                </button>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}

/* ======================= Panel detail kendaraan ======================= */
function VehicleDetail({
  s,
  color,
  onClose,
  onRestart
}: {
  s: SimState;
  color: string;
  onClose: () => void;
  onRestart: () => void;
}) {
  const remaining = Math.max(0, s.total - s.progress);
  const pct = s.total > 0 ? Math.round((s.progress / s.total) * 100) : 100;
  const rows: [string, React.ReactNode][] = [
    ['Plat nomor', s.trip.plateNumber],
    ['Kategori', s.trip.categoryLabel],
    ['Penyewa', s.trip.customerName ?? '—'],
    ['Booking', s.trip.bookingId ? `${s.trip.bookingId} (${s.trip.startDate} s/d ${s.trip.endDate})` : '—'],
    ['Arah', s.arrived ? '—' : `${compass(s.heading)} (${Math.round(s.heading)}°)`],
    ['Tujuan', s.trip.destination.name],
    ['Sisa jarak', formatDistance(remaining)],
    ['Estimasi tiba', s.arrived ? 'Sudah tiba' : formatEta(remaining, s.speed)],
    ['Total rute', `${formatDistance(s.total)} • ${s.routeSource}`],
    ['Koordinat', `${s.position[0].toFixed(5)}, ${s.position[1].toFixed(5)}`],
    ['Update', s.lastUpdate.toLocaleTimeString('id-ID')]
  ];

  return (
    <div className="fleet-detail" style={{ borderTopColor: color }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 800, color, textTransform: 'uppercase' }}>
            {s.arrived ? '■ Tiba di tujuan' : '● Sedang berjalan'}
          </div>
          <div style={{ fontSize: 17, fontWeight: 800, color: '#0f2926' }}>{s.trip.name}</div>
        </div>
        <button type="button" onClick={onClose} className="fleet-close" aria-label="Tutup">
          ×
        </button>
      </div>

      <div className="fleet-speed">
        <div>
          <div className="fleet-speed-value">{Math.round(s.speed)}</div>
          <div style={{ fontSize: 12, color: '#64748b', fontWeight: 700 }}>km/jam</div>
        </div>
        <div className="fleet-compass" title={compass(s.heading)}>
          <div className="fleet-compass-needle" style={{ transform: `rotate(${s.heading}deg)` }} />
          <span style={{ top: 2, left: '50%', transform: 'translateX(-50%)' }}>U</span>
        </div>
      </div>

      <div className="fleet-progress">
        <div style={{ width: `${pct}%`, background: color }} />
      </div>
      <div style={{ fontSize: 11.5, color: '#64748b', marginBottom: 8 }}>{pct}% perjalanan menuju tujuan</div>

      <table className="fleet-table">
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k}>
              <td>{k}</td>
              <td>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {s.arrived && (
        <button
          type="button"
          onClick={onRestart}
          className="bobo-pill"
          style={{ width: '100%', marginTop: 10, textAlign: 'center' }}
        >
          ↻ Ulangi Simulasi Rute
        </button>
      )}
    </div>
  );
}
