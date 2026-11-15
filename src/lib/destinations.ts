/** Daftar tujuan populer (area Surabaya & sekitarnya) untuk simulasi perjalanan armada. */
export interface Destination {
  name: string;
  latitude: number;
  longitude: number;
}

export const DESTINATIONS: Destination[] = [
  { name: 'Bandara Juanda', latitude: -7.3798, longitude: 112.7869 },
  { name: 'Tunjungan Plaza', latitude: -7.2623, longitude: 112.7381 },
  { name: 'Pakuwon Mall', latitude: -7.2893, longitude: 112.6762 },
  { name: 'Jembatan Suramadu', latitude: -7.1866, longitude: 112.7795 },
  { name: 'Stasiun Gubeng', latitude: -7.2654, longitude: 112.7522 },
  { name: 'Kebun Binatang Surabaya', latitude: -7.2956, longitude: 112.7369 },
  { name: 'ITS Sukolilo', latitude: -7.2819, longitude: 112.7949 },
  { name: 'Galaxy Mall', latitude: -7.2752, longitude: 112.7816 },
  { name: 'Pantai Kenjeran', latitude: -7.2386, longitude: 112.7966 },
  { name: 'Terminal Purabaya (Bungurasih)', latitude: -7.3511, longitude: 112.7243 },
  { name: 'Sidoarjo Kota', latitude: -7.4478, longitude: 112.7183 },
  { name: 'Gresik Kota', latitude: -7.1569, longitude: 112.6555 }
];

/** Tujuan deterministik bila booking belum memiliki data tujuan. */
export function fallbackDestination(seed: string): Destination {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return DESTINATIONS[h % DESTINATIONS.length];
}

export function findDestination(name?: string | null): Destination | null {
  if (!name) return null;
  return DESTINATIONS.find((d) => d.name === name) ?? null;
}
