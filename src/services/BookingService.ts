import { BookingRepository, BookingRow } from '@/repositories/BookingRepository';
import { CarRepository } from '@/repositories/CarRepository';
import { UserRepository } from '@/repositories/UserRepository';
import { BookingStatus } from '@/domain/interfaces';
import { findDestination } from '@/lib/destinations';

export class BookingService {
  private bookingRepo = new BookingRepository();
  private carRepo = new CarRepository();
  private userRepo = new UserRepository();

  async getAllBookings(customerId?: string): Promise<BookingRow[]> {
    return this.bookingRepo.findAll(customerId);
  }

  async createBooking(params: {
    userId: string;
    carId: string;
    startDate: string;
    endDate: string;
    destinationName?: string;
  }) {
    const car = await this.carRepo.findById(params.carId);
    if (!car) throw new Error('Kendaraan tidak ditemukan');
    if (car.status !== 'AVAILABLE') throw new Error('Kendaraan sedang tidak tersedia');

    const user = await this.userRepo.findById(params.userId);
    if (!user) throw new Error('User tidak ditemukan. Silakan login ulang.');
    if (user.role !== 'CUSTOMER') throw new Error('Hanya akun penyewa yang dapat melakukan booking');

    if (new Date(params.endDate) < new Date(params.startDate)) {
      throw new Error('Tanggal selesai harus setelah tanggal mulai');
    }

    const days = Math.max(
      1,
      Math.ceil((new Date(params.endDate).getTime() - new Date(params.startDate).getTime()) / 86400000)
    );
    const baseCost = car.calculateBaseCost(days);
    const totalPrice = user.membershipTier === 'VIP' ? Math.round(baseCost * 0.9) : baseCost;

    const { id } = await this.bookingRepo.create({
      ...params,
      destination: findDestination(params.destinationName)
    });

    // Kendaraan yang sudah disewa ditandai RENTED agar muncul di peta admin
    await this.carRepo.updateStatus(car.id, 'RENTED');

    return { id, carName: car.fullName, totalDays: days, totalPrice, membershipTier: user.membershipTier };
  }

  async updateStatus(id: string, status: BookingStatus) {
    const updated = await this.bookingRepo.updateStatus(id, status);
    if (updated?.vehicle_id) {
      if (status === 'COMPLETED' || status === 'CANCELLED') {
        await this.carRepo.updateStatus(updated.vehicle_id, 'AVAILABLE');
      } else if (status === 'CONFIRMED') {
        await this.carRepo.updateStatus(updated.vehicle_id, 'RENTED');
      }
    }
    return updated;
  }
}
