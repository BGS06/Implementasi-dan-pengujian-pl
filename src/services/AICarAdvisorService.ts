import { CarRepository } from '@/repositories/CarRepository';
import { IAIAdvisor, MembershipTier } from '@/domain/interfaces';
import { Membership } from '@/domain/models/Membership';
import { Car } from '@/domain/models/Car';

function parseDurationDays(query: string): number {
  const m = query.match(/(\d+)\s*hari/i);
  return m ? Math.max(1, parseInt(m[1], 10)) : 1;
}

function parseSeatsNeeded(query: string): number | null {
  const m = query.match(/(\d+)\s*(orang|kursi|penumpang)/i);
  return m ? parseInt(m[1], 10) : null;
}

function parseBudget(query: string): number | null {
  const jt = query.match(/(\d+(?:[.,]\d+)?)\s*(juta|jt)/i);
  if (jt) return Math.round(parseFloat(jt[1].replace(',', '.')) * 1_000_000);
  const rb = query.match(/(\d+(?:[.,]\d+)?)\s*(ribu|rb|k)\b/i);
  if (rb) return Math.round(parseFloat(rb[1].replace(',', '.')) * 1_000);
  return null;
}

export class AICarAdvisorService implements IAIAdvisor {
  private carRepo = new CarRepository();

  private async askGemini(prompt: string, catalogText: string, tier: MembershipTier): Promise<string | null> {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return null;

    const systemInstruction = [
      'Kamu adalah YukJalan Smart Vehicle Advisor untuk platform sewa mobil dan motor YukJalan RentPod.',
      'Jawab dalam bahasa Indonesia yang ramah, ringkas, dan akurat.',
      `Status membership penyewa: ${tier} (${tier === 'VIP' ? 'mendapat diskon 10%' : 'tarif normal, bisa upgrade ke VIP untuk diskon 10%'}).`,
      'Hanya rekomendasikan unit dari katalog berikut dan sertakan estimasi total biaya (setelah diskon VIP jika VIP):',
      catalogText
    ].join('\n');

    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 8000);
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: ctrl.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.4, maxOutputTokens: 400 }
        })
      });
      clearTimeout(timer);
      if (!res.ok) return null;
      const json = await res.json();
      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
      return typeof text === 'string' && text.trim() ? text.trim() : null;
    } catch {
      return null;
    }
  }

  private smartFallback(prompt: string, pool: Car[], membership: Membership): string {
    const q = prompt.toLowerCase();
    const days = parseDurationDays(q);
    const seatsNeeded = parseSeatsNeeded(q);
    const budget = parseBudget(q);

    let candidates = [...pool];

    if (q.includes('motor') || q.includes('skuter') || q.includes('vario') || q.includes('nmax') || q.includes('beat')) {
      candidates = candidates.filter((c) => c.vehicleType === 'MOTORCYCLE');
    } else if (q.includes('mobil') || (seatsNeeded && seatsNeeded >= 3)) {
      candidates = candidates.filter((c) => c.vehicleType === 'CAR');
    }

    if (q.includes('keluarga') || q.includes('mpv') || q.includes('ramai') || q.includes('besar')) {
      const fam = candidates.filter((c) => c.category === 'FAMILY_CAR' || c.seats >= 7);
      if (fam.length) candidates = fam;
    } else if (q.includes('listrik') || q.includes('ev') || q.includes('irit') || q.includes('bebas emisi')) {
      const ev = candidates.filter((c) => c.category === 'ELECTRIC_CAR' || c.category === 'ELECTRIC_MOTOR');
      if (ev.length) candidates = ev;
    } else if (q.includes('mewah') || q.includes('luxury') || q.includes('bisnis') || q.includes('nikah')) {
      const lux = candidates.filter((c) => c.category === 'LUXURY_CAR');
      if (lux.length) candidates = lux;
    } else if (q.includes('sport') || q.includes('kencang')) {
      const sp = candidates.filter((c) => c.category === 'SPORT_MOTOR');
      if (sp.length) candidates = sp;
    } else if (q.includes('touring') || q.includes('adventure') || q.includes('gunung')) {
      const adv = candidates.filter((c) => c.category === 'ADVENTURE_MOTOR');
      if (adv.length) candidates = adv;
    } else if (q.includes('kota') || q.includes('murah') || q.includes('hemat')) {
      const city = candidates.filter((c) => c.category === 'CITY_CAR' || c.category === 'SCOOTER');
      if (city.length) candidates = city;
    }

    if (seatsNeeded) {
      const enough = candidates.filter((c) => c.seats >= seatsNeeded);
      if (enough.length) candidates = enough;
    }

    if (budget) {
      const within = candidates.filter((c) => membership.applyDiscount(c.calculateBaseCost(days)) <= budget);
      if (within.length) candidates = within;
    }

    candidates.sort((a, b) => a.pricePerDay - b.pricePerDay);
    const top = candidates.slice(0, 3);

    if (top.length === 0) {
      return 'Maaf, belum ada unit yang cocok dengan filter tersebut. Coba ubah budget atau jumlah penumpang ya!';
    }

    const lines = top.map((c) => {
      const base = c.calculateBaseCost(days);
      const total = membership.applyDiscount(base);
      const diskonNote = membership.tier === 'VIP' ? ' (sudah diskon VIP 10%)' : '';
      return `• **${c.fullName}** (${c.categoryLabel}, ${c.seats} kursi) — Rp ${c.pricePerDay.toLocaleString('id-ID')}/hari • Total ${days} hari: **Rp ${total.toLocaleString('id-ID')}**${diskonNote}`;
    });

    return `Berikut rekomendasi terbaik untuk kebutuhan Anda:\n${lines.join('\n')}\n\nKlik unit di katalog atas lalu pilih tanggal untuk langsung memesan!`;
  }

  async getRecommendation(prompt: string, membershipTier: MembershipTier = 'REGULAR'): Promise<string> {
    const cars = await this.carRepo.findAll();
    const available = cars.filter((c) => c.status === 'AVAILABLE');
    const pool = available.length ? available : cars;
    const membership = Membership.fromTier(membershipTier);

    const catalogText = pool
      .map(
        (c) =>
          `${c.id}: ${c.fullName} | ${c.vehicleType} | ${c.categoryLabel} | ${c.seats} kursi | ${c.transmission} | Rp ${c.pricePerDay}/hari | ${c.specs.join(', ')}`
      )
      .join('\n');

    const aiReply = await this.askGemini(prompt || 'Rekomendasikan unit terbaik', catalogText, membership.tier);
    if (aiReply) return aiReply;

    return this.smartFallback(prompt || '', pool, membership);
  }
}
