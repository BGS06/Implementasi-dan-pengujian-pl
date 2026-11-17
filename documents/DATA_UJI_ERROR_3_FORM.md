# Dokumen Data Uji "ERROR" (Negative Testing) — 3 Form Aplikasi YukJalan RentPod

Dokumen ini disusun untuk kebutuhan pengujian perangkat lunak (*negative test cases* / data uji **ERROR**) pada **3 Form utama** alur transaksi penyewa (setara aplikasi POS: **Registrasi Pelanggan → Pemesanan Unit → Pembayaran & Verifikasi**). Seluruh kasus uji di bawah telah diuji langsung terhadap validasi UI & endpoint API (`POST /api/auth/register`, `POST /api/bookings`, dan `POST /api/payments/verify`).

---

## Form 1: Form Pendaftaran Akun Penyewa (`/register`)
- **Lokasi UI**: `src/app/register/page.tsx`
- **Endpoint API**: `POST /api/auth/register` (`src/services/AuthService.ts`, `src/lib/validation.ts`)
- **Aturan Validasi**:
  - Nama Lengkap: minimal 3 huruf, hanya huruf/spasi/tanda baca nama (`'.-`).
  - Email / Nomor HP: format email valid (`nama@domain.ext`) atau nomor HP Indonesia (`08` + 8–12 digit, total 10–14 digit).
  - Password: minimal 6 karakter, wajib kombinasi huruf dan angka, dan cocok dengan Konfirmasi Password.

| ID Uji | Field yang Diuji | Input Data Salah ("ERROR") | Hasil yang Diharapkan (Pesan Error di Aplikasi) | Status |
| :--- | :--- | :--- | :--- | :--- |
| **REG-01** | Nama Lengkap kosong | `name = ""`, field lain valid | `Nama lengkap minimal 3 karakter.` | Tervalidasi (HTTP 400) |
| **REG-02** | Nama Lengkap mengandung angka/simbol | `name = "Budi 123"` | `Nama lengkap hanya boleh berisi huruf dan spasi (tanpa angka/simbol).` | Tervalidasi (HTTP 400) |
| **REG-03** | Format Email tidak valid | `email = "budi@invalid"` (tanpa TLD) atau `"budi"` | `Format email tidak valid (contoh: nama@email.com).` | Tervalidasi (HTTP 400) |
| **REG-04** | Format Nomor HP salah (mode HP) | `phone = "12345"` (tidak diawali `08` & < 10 digit) | `Nomor HP harus diawali 08 dan terdiri dari 10–14 digit angka.` | Tervalidasi (HTTP 400) |
| **REG-05** | Password kurang dari 6 karakter | `password = "ab1"`, `confirmPassword = "ab1"` | `Password minimal 6 karakter.` | Tervalidasi (HTTP 400) |
| **REG-06** | Password hanya huruf (tanpa angka) | `password = "abcdef"`, `confirmPassword = "abcdef"` | `Password harus mengandung kombinasi huruf dan angka.` | Tervalidasi (HTTP 400) |
| **REG-07** | Konfirmasi Password tidak cocok | `password = "user123"`, `confirmPassword = "user999"` | `Konfirmasi password tidak cocok dengan password.` | Tervalidasi (HTTP 400) |
| **REG-08** | Email sudah terdaftar (duplikat) | `email = "andi@example.test"` | `Email sudah terdaftar. Silakan langsung masuk.` | Tervalidasi (HTTP 400) |

---

## Form 2: Form Pemesanan Armada (`/`)
- **Lokasi UI**: `src/app/page.tsx` (Floating Booking Widget)
- **Endpoint API**: `POST /api/bookings` (`src/services/BookingService.ts`, `src/lib/validation.ts`)
- **Aturan Validasi**:
  - Pengguna wajib login sebagai `CUSTOMER` (bukan tamu / `ADMIN`).
  - Unit kendaraan wajib dipilih dan berstatus `AVAILABLE`.
  - Tujuan wajib berasal dari daftar destinasi resmi.
  - Tanggal mulai ≥ hari ini, tanggal selesai ≥ tanggal mulai, durasi maksimal 30 hari.
  - Jika metode `EWALLET`, nomor HP wajib format `08xxxxxxxxxx` (10–14 digit).

| ID Uji | Field / Kondisi yang Diuji | Input Data Salah ("ERROR") | Hasil yang Diharapkan (Pesan Error di Aplikasi) | Status |
| :--- | :--- | :--- | :--- | :--- |
| **BOK-01** | Belum login (User tamu) | Submit form tanpa login (`userId` kosong) | `Silakan login terlebih dahulu untuk memesan.` (di UI muncul link masuk/daftar) | Tervalidasi (HTTP 400) |
| **BOK-02** | Unit Kendaraan tidak dipilih | `carId = ""` | `Pilih unit kendaraan terlebih dahulu.` | Tervalidasi (HTTP 400) |
| **BOK-03** | Tujuan Perjalanan tidak valid | `destinationName = "Bulan"` | `Tujuan perjalanan wajib dipilih dari daftar tujuan yang tersedia.` | Tervalidasi (HTTP 400) |
| **BOK-04** | Tanggal Mulai di masa lalu | `startDate = "2020-01-01"`, `endDate = "2026-11-18"` | `Tanggal mulai sewa tidak boleh sebelum hari ini.` | Tervalidasi (HTTP 400) |
| **BOK-05** | Tanggal Selesai sebelum Tanggal Mulai | `startDate = "2026-11-20"`, `endDate = "2026-11-18"` | `Tanggal selesai harus sama dengan atau setelah tanggal mulai sewa.` | Tervalidasi (HTTP 400) |
| **BOK-06** | Durasi sewa melebihi batas (> 30 hari) | `startDate = "2026-11-17"`, `endDate = "2026-12-30"` (43 hari) | `Durasi sewa maksimal 30 hari per transaksi.` | Tervalidasi (HTTP 400) |
| **BOK-07** | Nomor HP E-Wallet tidak valid | `paymentType = "EWALLET"`, `phoneNumber = "123abc"` | `Nomor HP E-Wallet harus diawali 08 dan terdiri dari 10–14 digit angka.` | Tervalidasi (HTTP 400) |
| **BOK-08** | Akun ber-role `ADMIN` mencoba memesan | Login `admin@yukjalan.com` (`U1000`), `carId = "C002"` | `Hanya akun penyewa yang dapat melakukan booking` | Tervalidasi (HTTP 400) |
| **BOK-09** | Unit berstatus `RENTED` (tidak tersedia) | `carId = "C001"` (status `RENTED`) | `Kendaraan sedang tidak tersedia` | Tervalidasi (HTTP 400) |

---

## Form 3: Form Pembayaran & Verifikasi Pembayaran Customer (`/` & `/dashboard/customer`)
- **Lokasi UI**: `src/components/PaymentVerificationModal.tsx` (dibuka otomatis setelah booking atau lewat tombol **💳 Bayar & Verifikasi** di `/dashboard/customer`)
- **Endpoint API**: `POST /api/payments/verify` (`src/app/api/payments/verify/route.ts`, `src/lib/validation.ts`)
- **Aturan Validasi**:
  - Nominal pembayaran harus > Rp 0 dan **harus sama persis** dengan total tagihan booking di database.
  - **Transfer Bank**: nama pengirim min. 3 huruf tanpa angka, nomor rekening 8–16 digit angka, kode referensi min. 6 karakter alfanumerik/`-`.
  - **QRIS**: nomor referensi (RRN) harus tepat 12 digit angka.
  - **E-Wallet**: nomor HP format `08` (10–14 digit angka) & OTP/PIN tepat 6 digit angka (selain `000000`).
  - Booking yang sudah berstatus `CANCELLED` atau pembayaran yang sudah `PAID` tidak dapat diverifikasi ulang.

| ID Uji | Metode / Field yang Diuji | Input Data Salah ("ERROR") | Hasil yang Diharapkan (Pesan Error di Aplikasi) | Status |
| :--- | :--- | :--- | :--- | :--- |
| **PAY-01** | Nominal pembayaran nol / negatif | `paidAmount = 0` (atau `-50000`) | `Nominal pembayaran harus berupa angka lebih dari Rp 0.` | Tervalidasi (HTTP 400) |
| **PAY-02** | Nominal pembayaran kurang dari tagihan | Tagihan `720000`, `paidAmount = 50000` | `Nominal pembayaran kurang dari total tagihan (Rp 720.000).` | Tervalidasi (HTTP 400) |
| **PAY-03** | Nominal pembayaran melebihi tagihan | Tagihan `720000`, `paidAmount = 9999999` | `Nominal pembayaran melebihi total tagihan (Rp 720.000).` | Tervalidasi (HTTP 400) |
| **PAY-04** | QRIS — RRN bukan 12 digit angka | `paymentType = "QRIS"`, `qrisRefCode = "ABC123"` | `Nomor Referensi (RRN) QRIS harus tepat 12 digit angka.` | Tervalidasi (HTTP 400) |
| **PAY-05** | Transfer Bank — Nama pengirim berisi angka | `senderName = "User 99"` | `Nama pemilik rekening pengirim minimal 3 huruf dan tanpa angka/simbol.` | Tervalidasi (HTTP 400) |
| **PAY-06** | Transfer Bank — No. rekening < 8 digit | `senderAccount = "12345"` | `Nomor rekening pengirim harus berupa 8–16 digit angka.` | Tervalidasi (HTTP 400) |
| **PAY-07** | Transfer Bank — Kode referensi < 6 karakter | `referenceCode = "TRF"` | `Kode referensi transfer minimal 6 karakter (huruf, angka, atau tanda "-").` | Tervalidasi (HTTP 400) |
| **PAY-08** | E-Wallet — Nomor HP tidak valid | `phoneNumber = "021555"` | `Nomor HP E-Wallet harus diawali 08 dan terdiri dari 10–14 digit angka.` | Tervalidasi (HTTP 400) |
| **PAY-09** | E-Wallet — OTP/PIN bukan 6 digit angka | `otpCode = "12ab"` | `Kode OTP / PIN E-Wallet harus tepat 6 digit angka.` | Tervalidasi (HTTP 400) |
| **PAY-10** | E-Wallet — OTP/PIN ditolak gateway | `otpCode = "000000"` | `Kode OTP / PIN ditolak oleh gateway E-Wallet (tidak valid).` | Tervalidasi (HTTP 400) |
| **PAY-11** | Pembayaran ulang pada transaksi `PAID` | `bookingId = "B015"` (sudah `PAID`) | `Pembayaran untuk booking ini sudah lunas (PAID).` | Tervalidasi (HTTP 400) |
| **PAY-12** | Pembayaran pada booking `CANCELLED` | `bookingId = "B018"` (status `CANCELLED`) | `Booking yang sudah dibatalkan tidak dapat dibayar.` | Tervalidasi (HTTP 400) |
