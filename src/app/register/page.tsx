'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { validateRegisterInput } from '@/lib/validation';

export default function RegisterPage() {
  const router = useRouter();
  const [usePhone, setUsePhone] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const clientErr = validateRegisterInput({
      role: 'CUSTOMER',
      usePhone,
      name,
      email,
      phone,
      password,
      confirmPassword
    });
    if (clientErr) {
      setErrorMsg(clientErr);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          usePhone,
          name: name.trim(),
          email: usePhone ? `${phone.replace(/\D/g, '')}@yukjalan.id` : email.trim(),
          phone: phone.trim(),
          password,
          confirmPassword,
          role: 'CUSTOMER'
        })
      });

      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || 'Gagal membuat akun');
      } else {
        localStorage.setItem('yukjalan_user', JSON.stringify(json.data));
        router.push('/dashboard/customer');
      }
    } catch {
      setErrorMsg('Terjadi kesalahan jaringan.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-breadcrumb">
        <Link href="/">Home</Link>
        <span>›</span>
        <strong>Register</strong>
      </div>

      <div className="auth-grid">
        {/* Kolom Kiri: Fitur */}
        <div>
          <div className="feature-item">
            <svg className="feature-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M12 2L14.5 7.5L20 10L14.5 12.5L12 18L9.5 12.5L4 10L9.5 7.5L12 2Z" />
              <path d="M16 16L19 22M19 22L22 19M19 22V14" />
            </svg>
            <div className="feature-text">
              <h3>Proses Pemesanan yang Simpel</h3>
              <p>Pesan kendaraan dengan mudah dan cepat. Tidak perlu khawatir, hanya dengan satu sentuhan layar, kamu bisa memperoleh unit mobil yang kamu butuhkan.</p>
            </div>
          </div>

          <div className="feature-item">
            <svg className="feature-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2V6M12 18V22M2 12H6M18 12H22M4.93 4.93L7.76 7.76M16.24 16.24L19.07 19.07M19.07 4.93L16.24 7.76M7.76 16.24L4.93 19.07" />
            </svg>
            <div className="feature-text">
              <h3>Ruang Kontrol Digital dengan IoT</h3>
              <p>Cukup dengan smartphone, kamu dapat mengontrol akses kendaraan, pantau titik koordinat GPS real-time, serta konsultasi rute dengan AI Car Advisor.</p>
            </div>
          </div>

          <div className="feature-item">
            <svg className="feature-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M12 22S19 18 19 11V5L12 2L5 5V11C5 18 12 22 12 22Z" />
              <path d="M12 8V14M9 11H15" />
            </svg>
            <div className="feature-text">
              <h3>Sistem Check-in Tanpa Hambatan</h3>
              <p>Tidak perlu khawatir lagi ketika serah terima unit. Cukup lengkapi data akunmu dan lakukan Digital Check-in langsung dari aplikasi.</p>
            </div>
          </div>

          <div className="feature-item">
            <svg className="feature-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M21 15A2 2 0 0 1 19 17H7L3 21V5A2 2 0 0 1 5 3H19A2 2 0 0 1 21 5Z" />
              <path d="M12 7V11M12 14H12.01" />
            </svg>
            <div className="feature-text">
              <h3>Pelayanan Host 24 Jam</h3>
              <p>Dukungan penuh dari tim kami selama perjalanan Anda untuk memastikan kenyamanan maksimal di mana pun dan kapan pun.</p>
            </div>
          </div>
        </div>

        {/* Kolom Kanan: Kartu Form */}
        <div className="auth-card">
          <div className="auth-header">
            <div className="auth-header-icon">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#00a896" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                <circle cx="12" cy="7" r="4"></circle>
              </svg>
            </div>
            <div className="auth-header-text">
              <h2>Buat Akun</h2>
              <p>Daftar sebagai penyewa untuk menikmati voucher, poin loyalitas &amp; promo VIP.</p>
            </div>
          </div>

          <form onSubmit={handleRegister} noValidate>
            <div className="form-group">
              <div className="label-row">
                <label>{usePhone ? 'Nomor HP' : 'Email'}</label>
                <button type="button" onClick={() => { setUsePhone(!usePhone); setErrorMsg(''); }}>
                  {usePhone ? 'Pakai email?' : 'Pakai nomor HP?'}
                </button>
              </div>
              <input
                type={usePhone ? 'tel' : 'email'}
                className="form-input"
                placeholder={usePhone ? 'Contoh: 081234567890' : 'Contoh: nama@email.com'}
                value={usePhone ? phone : email}
                onChange={(e) => (usePhone ? setPhone(e.target.value) : setEmail(e.target.value))}
              />
            </div>

            <div className="form-group">
              <div className="label-row"><label>Nama Lengkap</label></div>
              <input
                type="text"
                className="form-input"
                placeholder="Minimal 3 huruf (tanpa angka/simbol)"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="form-group">
              <div className="label-row"><label>Password</label></div>
              <input
                type="password"
                className="form-input"
                placeholder="Minimal 6 karakter (kombinasi huruf & angka)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <div className="form-group">
              <div className="label-row"><label>Konfirmasi Password</label></div>
              <input
                type="password"
                className="form-input"
                placeholder="Ulangi password Anda"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>

            {errorMsg && (
              <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '10px 14px', borderRadius: 8, fontSize: 13, marginBottom: 14, fontWeight: 600 }}>
                ❌ {errorMsg}
              </div>
            )}

            <button type="submit" className="btn-submit" disabled={loading}>
              {loading ? 'Memproses...' : 'Create Account'}
            </button>
          </form>

          <div className="divider">
            <span>atau lanjutkan dengan</span>
          </div>

          <button type="button" className="btn-outline">
            Other methods
          </button>

          <div className="auth-footer">
            Sudah punya akun sebelumnya? <Link href="/login">Masuk di sini</Link>
          </div>

          <p className="tnc-text">
            Dengan registering, saya menyetujui <a href="#">Syarat dan Ketentuan</a> dan <br/>
            <a href="#">Pemberitahuan Pelindungan Data Pribadi</a> dari YukJalan.
          </p>
        </div>
      </div>
    </div>
  );
}
