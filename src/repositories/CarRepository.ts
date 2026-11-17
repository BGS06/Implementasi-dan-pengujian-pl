import { Car, CATEGORY_LABEL, VehicleCategory, VehicleKind } from '@/domain/models/Car';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';

/** Foto representatif per kategori (fallback ditangani di UI bila gagal dimuat). */
export const CATEGORY_IMAGE: Record<string, string> = {
  CITY_CAR: 'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?w=800&q=70',
  FAMILY_CAR: 'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?w=800&q=70',
  LUXURY_CAR: 'https://images.unsplash.com/photo-1555215695-3004980ad54e?w=800&q=70',
  ELECTRIC_CAR: 'https://images.unsplash.com/photo-1560958089-b8a1929cea89?w=800&q=70',
  SCOOTER: 'https://images.unsplash.com/photo-1558981403-c5f9899a28bc?w=800&q=70',
  SPORT_MOTOR: 'https://images.unsplash.com/photo-1568772585407-9361f9bf3a87?w=800&q=70',
  ADVENTURE_MOTOR: 'https://images.unsplash.com/photo-1558981806-ec527fa84c39?w=800&q=70',
  ELECTRIC_MOTOR: 'https://images.unsplash.com/photo-1591637333184-19aa84b3e01f?w=800&q=70',
  CAR: 'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?w=800&q=70',
  MOTORCYCLE: 'https://images.unsplash.com/photo-1558981806-ec527fa84c39?w=800&q=70'
};

const VEHICLE_SELECT = `
  id, brand, model, license_plate, base_rate_per_day, status,
  gps_coordinates(latitude, longitude, speed_kmh, updated_at),
  cars(
    seat_capacity,
    city_cars(vehicle_id),
    family_cars(has_third_row_seat, luggage_liters),
    luxury_cars(chauffeur_included, security_deposit),
    electric_cars(battery_capacity_kwh, range_km)
  ),
  motorcycles(
    engine_capacity_cc, transmission, helmet_included,
    scooter_motorcycles(underseat_storage_liters),
    sport_motorcycles(sport_category),
    adventure_motorcycles(ground_clearance_mm, fuel_capacity_liters),
    electric_motorcycles(battery_capacity_kwh, range_km)
  )
`;

/** PostgREST mengembalikan relasi 1:1 sebagai objek, kadang sebagai array. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function one(rel: any): any {
  if (Array.isArray(rel)) return rel[0] ?? null;
  return rel ?? null;
}

const rupiah = (n: number) => `Rp ${Number(n).toLocaleString('id-ID')}`;

/** Fallback klasifikasi bila tabel subclass tidak dapat dibaca (mis. karena RLS). */
function inferFromSeedId(id: string): { vehicleType: VehicleKind; category: VehicleCategory; seats: number; transmission: string } | null {
  const num = parseInt(id.slice(1), 10);
  if (id.startsWith('M')) {
    let category: VehicleCategory = 'MOTORCYCLE';
    let transmission = 'Manual';
    if (num >= 1 && num <= 5) {
      category = 'SCOOTER';
      transmission = 'Automatic';
    } else if (num >= 6 && num <= 10) {
      category = 'SPORT_MOTOR';
    } else if (num >= 11 && num <= 15) {
      category = 'ADVENTURE_MOTOR';
    } else if (num >= 16 && num <= 20) {
      category = 'ELECTRIC_MOTOR';
      transmission = 'Automatic';
    }
    return { vehicleType: 'MOTORCYCLE', category, seats: 2, transmission };
  }
  if (id.startsWith('C')) {
    let category: VehicleCategory = 'CAR';
    let seats = 5;
    if (num >= 1 && num <= 5) category = 'CITY_CAR';
    else if (num >= 6 && num <= 10) {
      category = 'FAMILY_CAR';
      seats = 7;
    } else if (num >= 11 && num <= 15) category = 'LUXURY_CAR';
    else if (num >= 16 && num <= 20) category = 'ELECTRIC_CAR';
    return { vehicleType: 'CAR', category, seats, transmission: 'Automatic' };
  }
  return null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapRowToCar(row: any): Car {
  const gps = one(row.gps_coordinates);
  const car = one(row.cars);
  const moto = one(row.motorcycles);

  let vehicleType: VehicleKind = 'CAR';
  let category: VehicleCategory = 'CAR';
  let seats = 4;
  let transmission = 'Automatic';
  const specs: string[] = [];

  if (car) {
    vehicleType = 'CAR';
    seats = Number(car.seat_capacity) || 4;
    const family = one(car.family_cars);
    const luxury = one(car.luxury_cars);
    const electric = one(car.electric_cars);
    if (one(car.city_cars)) {
      category = 'CITY_CAR';
      specs.push('Lincah di kota');
    } else if (family) {
      category = 'FAMILY_CAR';
      if (family.has_third_row_seat) specs.push('Baris ke-3');
      specs.push(`Bagasi ${family.luggage_liters} L`);
    } else if (luxury) {
      category = 'LUXURY_CAR';
      specs.push(luxury.chauffeur_included ? 'Termasuk sopir' : 'Lepas kunci');
      specs.push(`Deposit ${rupiah(luxury.security_deposit)}`);
    } else if (electric) {
      category = 'ELECTRIC_CAR';
      specs.push(`Baterai ${Number(electric.battery_capacity_kwh)} kWh`);
      specs.push(`Jarak ${electric.range_km} km`);
    }
  } else if (moto) {
    vehicleType = 'MOTORCYCLE';
    category = 'MOTORCYCLE';
    seats = 2;
    transmission = moto.transmission === 'MANUAL' ? 'Manual' : 'Automatic';
    if (Number(moto.engine_capacity_cc) > 0) specs.push(`${moto.engine_capacity_cc} cc`);
    if (moto.helmet_included) specs.push('Helm disediakan');
    const scooter = one(moto.scooter_motorcycles);
    const sport = one(moto.sport_motorcycles);
    const adv = one(moto.adventure_motorcycles);
    const elec = one(moto.electric_motorcycles);
    if (scooter) {
      category = 'SCOOTER';
      specs.push(`Bagasi ${Number(scooter.underseat_storage_liters)} L`);
    } else if (sport) {
      category = 'SPORT_MOTOR';
      specs.push(sport.sport_category);
    } else if (adv) {
      category = 'ADVENTURE_MOTOR';
      specs.push(`Ground clearance ${adv.ground_clearance_mm} mm`);
    } else if (elec) {
      category = 'ELECTRIC_MOTOR';
      specs.push(`Baterai ${Number(elec.battery_capacity_kwh)} kWh`);
      specs.push(`Jarak ${elec.range_km} km`);
    }
  }

  // Jika relasi subclass tidak terbaca, inferensikan dari prefix ID & jumlah kursi
  if (category === 'CAR' || category === 'MOTORCYCLE') {
    const inferred = inferFromSeedId(row.id);
    if (inferred) {
      vehicleType = inferred.vehicleType;
      category = inferred.category;
      if (!car && !moto) {
        seats = inferred.seats;
        transmission = inferred.transmission;
      }
      if (category === 'CAR' && seats >= 7) category = 'FAMILY_CAR';
    }
  }

  return new Car(
    row.id,
    row.brand,
    row.model,
    row.license_plate,
    category,
    seats,
    transmission,
    Number(row.base_rate_per_day),
    row.status,
    CATEGORY_IMAGE[category],
    gps ? Number(gps.latitude) : -7.2575,
    gps ? Number(gps.longitude) : 112.7521,
    vehicleType,
    CATEGORY_LABEL[category],
    specs,
    gps ? Number(gps.speed_kmh) : 0
  );
}

export class CarRepository {
  async findAll(): Promise<Car[]> {
    if (!isSupabaseConfigured()) {
      console.warn('[CarRepository] Supabase belum dikonfigurasi (cek .env).');
      return [];
    }

    const { data, error } = await supabase
      .from('vehicles')
      .select(VEHICLE_SELECT)
      .order('id', { ascending: true });

    if (error) {
      console.error('[CarRepository] Gagal mengambil armada:', error.message);
      return [];
    }
    return (data ?? []).map(mapRowToCar);
  }

  async findById(id: string): Promise<Car | null> {
    if (!isSupabaseConfigured()) return null;
    const { data, error } = await supabase.from('vehicles').select(VEHICLE_SELECT).eq('id', id).maybeSingle();
    if (error || !data) return null;
    return mapRowToCar(data);
  }

  private async nextId(prefix: 'C' | 'M'): Promise<string> {
    const { data } = await supabase.from('vehicles').select('id').like('id', `${prefix}%`);
    const max = (data ?? []).reduce((acc, r) => {
      const n = parseInt(String(r.id).slice(1), 10);
      return Number.isFinite(n) && n > acc ? n : acc;
    }, 0);
    return `${prefix}${String(max + 1).padStart(3, '0')}`;
  }

  async create(input: {
    brand: string;
    model: string;
    plateNumber: string;
    category: VehicleCategory;
    seats?: number;
    pricePerDay: number;
  }): Promise<Car | null> {
    if (!isSupabaseConfigured()) throw new Error('Supabase belum dikonfigurasi');

    const isMoto = ['SCOOTER', 'SPORT_MOTOR', 'ADVENTURE_MOTOR', 'ELECTRIC_MOTOR'].includes(input.category);
    const id = await this.nextId(isMoto ? 'M' : 'C');

    const check = (res: { error: { message: string } | null }) => {
      if (res.error) throw new Error(res.error.message);
    };

    check(
      await supabase.from('vehicles').insert({
        id,
        brand: input.brand,
        model: input.model,
        license_plate: input.plateNumber,
        base_rate_per_day: input.pricePerDay,
        status: 'AVAILABLE'
      })
    );

    if (isMoto) {
      const isElectric = input.category === 'ELECTRIC_MOTOR';
      check(
        await supabase.from('motorcycles').insert({
          vehicle_id: id,
          engine_capacity_cc: isElectric ? 0 : 150,
          transmission: input.category === 'SCOOTER' || isElectric ? 'AUTOMATIC' : 'MANUAL',
          helmet_included: true
        })
      );
      const sub: Record<string, [string, Record<string, unknown>]> = {
        SCOOTER: ['scooter_motorcycles', { underseat_storage_liters: 15 }],
        SPORT_MOTOR: ['sport_motorcycles', { sport_category: 'Sport' }],
        ADVENTURE_MOTOR: ['adventure_motorcycles', { ground_clearance_mm: 180, fuel_capacity_liters: 12 }],
        ELECTRIC_MOTOR: ['electric_motorcycles', { battery_capacity_kwh: 3, range_km: 100 }]
      };
      const [table, extra] = sub[input.category];
      check(await supabase.from(table).insert({ vehicle_id: id, ...extra }));
    } else {
      check(await supabase.from('cars').insert({ vehicle_id: id, seat_capacity: input.seats || 5 }));
      const sub: Record<string, [string, Record<string, unknown>]> = {
        CITY_CAR: ['city_cars', {}],
        FAMILY_CAR: ['family_cars', { has_third_row_seat: (input.seats || 5) >= 7, luggage_liters: 400 }],
        LUXURY_CAR: ['luxury_cars', { chauffeur_included: true, security_deposit: 3000000 }],
        ELECTRIC_CAR: ['electric_cars', { battery_capacity_kwh: 50, range_km: 400 }]
      };
      const entry = sub[input.category] ?? sub.CITY_CAR;
      check(await supabase.from(entry[0]).insert({ vehicle_id: id, ...entry[1] }));
    }

    check(
      await supabase.from('gps_coordinates').insert({
        vehicle_id: id,
        latitude: -7.2575,
        longitude: 112.7521,
        speed_kmh: 0,
        updated_at: new Date().toISOString()
      })
    );

    return this.findById(id);
  }

  async updateStatus(id: string, status: string) {
    const { error } = await supabase.from('vehicles').update({ status }).eq('id', id);
    if (error) throw new Error(error.message);
    return { id, status };
  }

  async updateGps(vehicleId: string, latitude: number, longitude: number, speedKmh: number) {
    const { error } = await supabase
      .from('gps_coordinates')
      .update({
        latitude: Number(latitude.toFixed(7)),
        longitude: Number(longitude.toFixed(7)),
        speed_kmh: Number(Math.max(0, speedKmh).toFixed(2)),
        updated_at: new Date().toISOString()
      })
      .eq('vehicle_id', vehicleId);
    if (error) throw new Error(error.message);
  }
}
