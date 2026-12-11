'use client';

import { useEffect, useRef, useState } from 'react';
import { BadgeCheck, Car, Star } from 'lucide-react';
import { clsx } from 'clsx';

interface TestimonialItem {
  id: string;
  num: string;
  name: string;
  role: string;
  vehicle: string;
  service: string;
  rating: string;
  quote: string;
  initials: string;
}

const TESTIMONIALS: TestimonialItem[] = [
  {
    id: 'raka',
    num: '01',
    name: 'Raka Pratama',
    role: 'Konsultan Produk · Depok',
    vehicle: 'Honda HR-V 1.5 SE',
    service: 'Servis Berkala 30rb km',
    rating: '5.0',
    initials: 'RP',
    quote:
      'Biasanya paling malas nunggu di bengkel karena nggak jelas kapan selesainya. Di ServiceGo estimasi keluar di awal, progres pengerjaan bisa dipantau live dari HP, hasilnya bersih dan tepat waktu.'
  },
  {
    id: 'nadia',
    num: '02',
    name: 'Nadia Kusuma',
    role: 'Arsitek Interior · Jakarta Selatan',
    vehicle: 'Mitsubishi Xpander',
    service: 'Tune Up & Sistem Rem',
    rating: '5.0',
    initials: 'NK',
    quote:
      'Mekaniknya detail jelasin komponen mana yang masih aman dan mana yang wajib diganti. Tidak ada biaya dadakan pas pembayaran—semuanya sesuai rincian transparan sejak awal booking.'
  },
  {
    id: 'dimas',
    num: '03',
    name: 'Dimas Wijaya',
    role: 'Entrepreneur · Bogor',
    vehicle: 'Toyota Innova Zenix',
    service: 'Servis AC & Kelistrikan',
    rating: '5.0',
    initials: 'DW',
    quote:
      'H-3 sebelum odometer masuk jadwal servis rutin, langsung dapat pengingat plus voucher potongan di WhatsApp. Tinggal pilih slot kosong, datang langsung ditangani mekanik sesuai jadwal.'
  },
  {
    id: 'sinta',
    num: '04',
    name: 'Sinta Maharani',
    role: 'Creative Lead · Jakarta Barat',
    vehicle: 'Yaris Cross & Vespa Sprint',
    service: 'Oli & Kaki-Kaki',
    rating: '5.0',
    initials: 'SM',
    quote:
      'Semua riwayat servis dua kendaraan saya tersimpan rapi di satu akun. Kapan ganti oli, berapa kilometer terakhir, sampai struk digitalnya selalu siap kapan pun dibutuhkan.'
  }
];

/**
 * Seksi Testimoni 3D Horizontal Scroll yang ringan (GPU-only transform & opacity,
 * tanpa layout thrashing & tanpa blur berat saat scroll).
 */
export function TestimonialShowcase() {
  const sectionRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const ringOuterRef = useRef<HTMLDivElement>(null);
  const ringInnerRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Array<HTMLElement | null>>([]);

  const metricsRef = useRef({ cardW: 480, gap: 36, padLeft: 120 });
  const targetRef = useRef(0);
  const smoothRef = useRef(0);
  const rafRef = useRef(0);
  const lastActiveRef = useRef(0);

  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const updateMetrics = () => {
      const vw = window.innerWidth;
      const cardW =
        vw < 640
          ? Math.min(vw - 40, 340)
          : vw < 1024
            ? Math.min(vw * 0.6, 450)
            : Math.min(vw * 0.4, 510);
      const gap = vw < 640 ? 20 : 36;
      const padLeft = Math.max(20, (vw - cardW) / 2);

      metricsRef.current = { cardW, gap, padLeft };

      if (trackRef.current) {
        trackRef.current.style.paddingLeft = `${padLeft}px`;
        trackRef.current.style.paddingRight = `${padLeft}px`;
        trackRef.current.style.gap = `${gap}px`;
      }

      cardRefs.current.forEach((el) => {
        if (el) el.style.width = `${cardW}px`;
      });
    };

    // Hanya mengubah GPU transform & opacity (tanpa menyentuh properti layout)
    const applyTransforms = (progress: number) => {
      const { cardW, gap } = metricsRef.current;
      const maxTravel = (TESTIMONIALS.length - 1) * (cardW + gap);
      const translateX = -progress * maxTravel;

      if (trackRef.current) {
        trackRef.current.style.transform = `translate3d(${translateX.toFixed(1)}px, 0, 0)`;
      }

      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${Math.max(0.08, progress).toFixed(4)})`;
      }

      // Latar 3D orbital bergaya Three.js yang ikut berputar halus saat scroll
      if (!reducedMotion) {
        const deg = progress * 140;
        if (ringOuterRef.current) {
          ringOuterRef.current.style.transform = `translate3d(-50%, -50%, 0) perspective(1000px) rotateX(68deg) rotateY(-12deg) rotateZ(${deg.toFixed(1)}deg)`;
        }
        if (ringInnerRef.current) {
          ringInnerRef.current.style.transform = `translate3d(-50%, -50%, 0) perspective(1000px) rotateX(72deg) rotateY(16deg) rotateZ(${(-deg * 1.35).toFixed(1)}deg)`;
        }
      }

      const activeFloat = progress * (TESTIMONIALS.length - 1);

      cardRefs.current.forEach((el, i) => {
        if (!el) return;

        if (reducedMotion) {
          el.style.transform = 'none';
          el.style.opacity = '1';
          return;
        }

        const d = i - activeFloat;
        const absD = Math.abs(d);
        const rotateY = Math.max(-28, Math.min(28, d * -15));
        const translateZ = -Math.min(150, absD * 80);
        const translateY = Math.min(28, absD * 11);
        const scale = Math.max(0.86, 1 - absD * 0.075);
        const opacity = Math.max(0.45, 1 - absD * 0.28);

        el.style.transform = `perspective(1100px) translate3d(0, ${translateY.toFixed(1)}px, ${translateZ.toFixed(1)}px) rotateY(${rotateY.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
        el.style.opacity = opacity.toFixed(3);
      });

      const rounded = Math.max(0, Math.min(TESTIMONIALS.length - 1, Math.round(activeFloat)));
      if (rounded !== lastActiveRef.current) {
        lastActiveRef.current = rounded;
        setActiveIndex(rounded);
      }
    };

    const computeTarget = () => {
      const sec = sectionRef.current;
      if (!sec) return;
      const rect = sec.getBoundingClientRect();
      const scrollable = sec.offsetHeight - window.innerHeight;
      if (scrollable <= 0) {
        targetRef.current = 0;
        return;
      }
      const raw = -rect.top / scrollable;
      targetRef.current = Math.max(0, Math.min(1, raw));
    };

    // Loop RAF hanya aktif saat scroll bergerak, otomatis berhenti ketika sudah tenang
    const step = () => {
      const target = targetRef.current;
      const current = smoothRef.current;
      const diff = target - current;

      if (reducedMotion || Math.abs(diff) < 0.0005) {
        smoothRef.current = target;
        applyTransforms(target);
        rafRef.current = 0;
        return;
      }

      smoothRef.current = current + diff * 0.16;
      applyTransforms(smoothRef.current);
      rafRef.current = requestAnimationFrame(step);
    };

    const startLoop = () => {
      if (!rafRef.current) {
        rafRef.current = requestAnimationFrame(step);
      }
    };

    const onScroll = () => {
      computeTarget();
      startLoop();
    };

    const onResize = () => {
      updateMetrics();
      computeTarget();
      smoothRef.current = targetRef.current;
      applyTransforms(smoothRef.current);
    };

    updateMetrics();
    computeTarget();
    smoothRef.current = targetRef.current;
    applyTransforms(smoothRef.current);

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  /** Lompat halus ke kartu tertentu saat titik progres diklik. */
  const scrollToCard = (index: number) => {
    const sec = sectionRef.current;
    if (!sec) return;
    const rect = sec.getBoundingClientRect();
    const sectionTop = window.scrollY + rect.top;
    const scrollable = sec.offsetHeight - window.innerHeight;
    const ratio = index / (TESTIMONIALS.length - 1);
    window.scrollTo({
      top: sectionTop + scrollable * ratio,
      behavior: 'smooth'
    });
  };

  return (
    <section
      id="testimoni"
      ref={sectionRef}
      aria-labelledby="testimoni-title"
      className="relative h-[250vh] sm:h-[270vh] bg-[#11100E] text-[#F4F1EA]"
    >
      {/* Gelombang transisi dari latar var(--bg-base) di atas ke kanvas obsidian */}
      <div aria-hidden className="pointer-events-none relative -mt-1 h-14 sm:h-20 bg-[var(--bg-base)]">
        <svg
          className="absolute inset-x-0 bottom-0 block h-full w-full fill-[#11100E]"
          viewBox="0 0 1440 80"
          preserveAspectRatio="none"
        >
          <path d="M0 80 L0 36 C 280 78, 560 4, 840 42 C 1120 76, 1300 18, 1440 34 L1440 80 Z" />
        </svg>
      </div>

      {/* Panggung sticky: terkunci saat kartu bergerak ke samping */}
      <div className="sticky top-0 flex h-screen w-full flex-col justify-between overflow-hidden pt-20 pb-8 sm:pt-24 sm:pb-10">
        {/* Latar 3D ringan (GPU transform only, tanpa canvas berat) */}
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          <div
            className="absolute left-1/2 top-1/2 h-[540px] w-[760px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-75"
            style={{ background: 'radial-gradient(closest-side, rgba(249,115,22,0.12), rgba(217,107,67,0.04) 55%, transparent)' }}
          />
          <div
            ref={ringOuterRef}
            className="absolute left-1/2 top-1/2 h-[440px] w-[440px] sm:h-[620px] sm:w-[620px] rounded-full border border-dashed border-[#D96B43]/25 will-change-transform"
            style={{
              transform: 'translate3d(-50%, -50%, 0) perspective(1000px) rotateX(68deg) rotateY(-12deg)'
            }}
          />
          <div
            ref={ringInnerRef}
            className="absolute left-1/2 top-1/2 h-[300px] w-[300px] sm:h-[420px] sm:w-[420px] rounded-full border border-[#F4F1EA]/10 will-change-transform"
            style={{
              transform: 'translate3d(-50%, -50%, 0) perspective(1000px) rotateX(72deg) rotateY(16deg)'
            }}
          />
        </div>

        {/* Judul editorial ringkas */}
        <div className="relative z-10 mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <h2
            id="testimoni-title"
            className="text-center text-[28px] font-extrabold leading-[1.1] tracking-[-0.02em] text-[#F4F1EA] sm:text-[40px]"
          >
            Kata mereka tentang{' '}
            <span className="font-serif font-normal italic text-accent-500">hasil servis kami</span>
          </h2>
        </div>

        {/* Track Horizontal 3D Coverflow */}
        <div className="relative z-10 flex flex-1 items-center overflow-visible">
          <div
            ref={trackRef}
            className="flex w-max items-center will-change-transform"
            style={{ transformStyle: 'preserve-3d' }}
          >
            {TESTIMONIALS.map((item, idx) => {
              const isFocused = activeIndex === idx;
              return (
                <article
                  key={item.id}
                  ref={(el) => {
                    cardRefs.current[idx] = el;
                  }}
                  onClick={() => scrollToCard(idx)}
                  aria-current={isFocused ? 'true' : undefined}
                  className={clsx(
                    'group relative shrink-0 cursor-pointer select-none rounded-[22px] border p-6 sm:p-8 transition-[border-color,box-shadow] duration-300 will-change-transform',
                    isFocused
                      ? 'border-[#D96B43]/60 bg-[#1A1815] shadow-[0_24px_60px_-16px_rgba(0,0,0,0.8)]'
                      : 'border-[#3A3732]/65 bg-[#151411] shadow-xl hover:border-[#5D574E]'
                  )}
                >
                  {/* Garis aksen tipis di tepi atas kartu aktif */}
                  <div
                    aria-hidden
                    className={clsx(
                      'pointer-events-none absolute inset-x-8 top-0 h-[2px] bg-gradient-to-r from-transparent via-accent-500 to-transparent transition-opacity duration-300',
                      isFocused ? 'opacity-100' : 'opacity-0 group-hover:opacity-60'
                    )}
                  />

                  <div className="flex h-full flex-col justify-between">
                    {/* Baris atas: rating & kategori servis */}
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-0.5 text-accent-500" aria-label={`Rating ${item.rating} dari 5`}>
                        {[0, 1, 2, 3, 4].map((s) => (
                          <Star key={s} className="h-3.5 w-3.5 fill-current" aria-hidden />
                        ))}
                      </div>

                      <span className="rounded-full border border-[#3A3732] bg-[#22201C] px-2.5 py-1 text-[11px] font-medium tracking-wide text-[#D5CFC4]">
                        {item.service}
                      </span>
                    </div>

                    {/* Kutipan editorial ala Fable / Claude */}
                    <div className="my-6 sm:my-7">
                      <span
                        aria-hidden
                        className="-mb-3 block select-none font-serif text-5xl leading-none text-accent-500/85"
                      >
                        “
                      </span>
                      <blockquote className="font-serif text-[19px] italic leading-[1.45] tracking-[-0.01em] text-[#F4F1EA] sm:text-[22px]">
                        {item.quote}
                      </blockquote>
                    </div>

                    {/* Info kendaraan */}
                    <div className="mb-5 flex items-center gap-2 border-b border-[#3A3732]/50 pb-4 text-[11px] uppercase tracking-[0.12em] text-[#9C978E]">
                      <Car className="h-3.5 w-3.5 text-accent-500" aria-hidden />
                      <span className="font-semibold text-[#D5CFC4]">{item.vehicle}</span>
                    </div>

                    {/* Penulis */}
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3.5">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#3A3732] bg-[#24211D] font-mono text-xs font-bold tracking-wider text-[#F4F1EA]">
                          {item.initials}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-[#F4F1EA]">{item.name}</p>
                          <p className="truncate text-xs text-[#9C978E]">{item.role}</p>
                        </div>
                      </div>

                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#3A3732] bg-[#1E1C19] px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-[#9C978E]">
                        <BadgeCheck className="h-3.5 w-3.5 text-accent-500" aria-hidden />
                        <span>Verified</span>
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        {/* Indikator minimal tanpa nama & tanpa label angka */}
        <div className="relative z-10 mx-auto flex w-full max-w-[1440px] items-center justify-center gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            {TESTIMONIALS.map((item, idx) => {
              const active = activeIndex === idx;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollToCard(idx)}
                  aria-label={`Testimoni ${idx + 1}`}
                  className={clsx(
                    'h-2 rounded-full transition-all duration-300',
                    active ? 'w-7 bg-accent-500' : 'w-2 bg-[#4A463F] hover:bg-[#767066]'
                  )}
                />
              );
            })}
          </div>

          <div className="h-1 w-28 sm:w-40 overflow-hidden rounded-full bg-[#2A2824]">
            <div
              ref={progressBarRef}
              className="h-full w-full origin-left rounded-full bg-gradient-to-r from-[#D96B43] to-accent-500 will-change-transform"
              style={{ transform: 'scaleX(0.08)' }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
