export type VehicleKind = 'CAR' | 'MOTORCYCLE';

/**
 * Kategori turunan sesuai tabel subclass pada YukJalan_SQL.sql
 * (city_cars, family_cars, luxury_cars, electric_cars,
 *  scooter_motorcycles, sport_motorcycles, adventure_motorcycles, electric_motorcycles)
 */
export type VehicleCategory =
  | 'CITY_CAR'
  | 'FAMILY_CAR'
  | 'LUXURY_CAR'
  | 'ELECTRIC_CAR'
  | 'SCOOTER'
  | 'SPORT_MOTOR'
  | 'ADVENTURE_MOTOR'
  | 'ELECTRIC_MOTOR'
  | 'CAR'
  | 'MOTORCYCLE';

export const CATEGORY_LABEL: Record<VehicleCategory, string> = {
  CITY_CAR: 'City Car',
  FAMILY_CAR: 'Family Car',
  LUXURY_CAR: 'Luxury Car',
  ELECTRIC_CAR: 'Electric Car',
  SCOOTER: 'Skuter',
  SPORT_MOTOR: 'Motor Sport',
  ADVENTURE_MOTOR: 'Motor Adventure',
  ELECTRIC_MOTOR: 'Motor Listrik',
  CAR: 'Mobil',
  MOTORCYCLE: 'Motor'
};

export class Car {
  constructor(
    public readonly id: string,
    public brand: string,
    public model: string,
    public plateNumber: string,
    public category: VehicleCategory | string,
    public seats: number,
    public transmission: string,
    public pricePerDay: number,
    public status: 'AVAILABLE' | 'RENTED' | 'MAINTENANCE' = 'AVAILABLE',
    public imageUrl: string = 'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?w=600',
    public latitude: number = -7.2575,
    public longitude: number = 112.7521,
    public vehicleType: VehicleKind = 'CAR',
    public categoryLabel: string = 'Mobil',
    public specs: string[] = [],
    public speedKmh: number = 0
  ) {}

  public get fullName(): string {
    return `${this.brand} ${this.model}`;
  }

  public calculateBaseCost(days: number): number {
    if (days <= 0) throw new Error('Durasi sewa minimal 1 hari');
    return this.pricePerDay * days;
  }
}
