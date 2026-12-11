'use client';

import { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, ClipboardCheck, RotateCcw, Sparkles } from 'lucide-react';
import { clsx } from 'clsx';
import { StepSection } from './booking-stepper';
import { Service } from './types';
import { getServiceCategory, type ServiceCategoryId } from './service-selector';

export interface DiagnosticPathEntry {
  nodeId: string;
  optionId: string;
}

export interface DiagnosticOption {
  id: string;
  label: string;
  hint: string;
  nextNodeId: string | null;
  matchKeywords?: string[];
  matchCategories?: ServiceCategoryId[];
  reasonTag?: string;
  summaryNote?: string;
}

export interface DiagnosticNode {
  id: string;
  question: string;
  subtitle: string;
  options: [DiagnosticOption, DiagnosticOption, DiagnosticOption, DiagnosticOption];
}

export const DIAGNOSTIC_TOTAL_STEPS = 5;
export const ROOT_DIAGNOSTIC_NODE_ID = 'q1';

/**
 * Pohon keputusan 5 langkah bercabang.
 * Jawaban di pertanyaan ke-1 menentukan cabang pertanyaan ke-2 hingga ke-5,
 * dan setiap pertanyaan selalu menyediakan 4 pilihan jawaban.
 */
export const DIAGNOSTIC_NODES: Record<string, DiagnosticNode> = {
  // ── LANGKAH 1 (AKAR) ───────────────────────────────────────────────────────
  q1: {
    id: 'q1',
    question: 'Keluhan atau kebutuhan utama kendaraanmu hari ini?',
    subtitle: 'Pilihan ini menentukan pertanyaan lanjutan agar diagnosa lebih tepat sasaran.',
    options: [
      {
        id: 'mesin',
        label: 'Performa mesin turun, brebet, atau susah hidup',
        hint: 'Tarikan berat, boros BBM, starter lemah, atau suhu panas',
        nextNodeId: 'm_2',
        summaryNote: 'Fokus mesin & performa'
      },
      {
        id: 'rem_kaki',
        label: 'Pengereman atau kaki-kaki terasa tidak nyaman',
        hint: 'Rem bunyi/getar, setir miring, atau kaki-kaki bunyi gluduk',
        nextNodeId: 'rk_2',
        summaryNote: 'Fokus rem & kaki-kaki'
      },
      {
        id: 'ac_bodi',
        label: 'AC kabin kurang dingin atau perawatan kaca/bodi',
        hint: 'AC bau apek/panas, kaca berjamur, atau bodi kusam',
        nextNodeId: 'ab_2',
        summaryNote: 'Fokus AC & eksterior'
      },
      {
        id: 'rutin',
        label: 'Perawatan berkala rutin atau cek sebelum jalan jauh',
        hint: 'Tidak ada keluhan berat, ingin jaga kondisi tetap prima',
        nextNodeId: 'rt_2',
        summaryNote: 'Perawatan rutin / perjalanan jauh'
      }
    ]
  },

  // ── CABANG 1: MESIN & PERFORMA ─────────────────────────────────────────────
  m_2: {
    id: 'm_2',
    question: 'Gejala mesin apa yang paling terasa saat berkendara?',
    subtitle: 'Pertanyaan lanjutan disesuaikan dari gejala utama yang kamu alami.',
    options: [
      {
        id: 'tarikan_berat',
        label: 'Tarikan terasa berat, ngempos, atau BBM lebih boros',
        hint: 'Akselerasi lambat saat menyalip atau menanjak',
        nextNodeId: 'm_3_performa',
        matchKeywords: ['tune-up', 'carbon clean', 'gurah'],
        reasonTag: 'Solusi tarikan berat & BBM boros',
        summaryNote: 'tarikan berat/boros'
      },
      {
        id: 'brebet_idle',
        label: 'Mesin bergetar, brebet, atau RPM idle naik-turun',
        hint: 'Terasa tersendat saat macet atau putaran rendah',
        nextNodeId: 'm_3_performa',
        matchKeywords: ['throttle body', 'tune-up'],
        reasonTag: 'Atasi mesin brebet & idle kasar',
        summaryNote: 'brebet/idle tidak stabil'
      },
      {
        id: 'starter_lemah',
        label: 'Susah distarter atau indikator kelistrikan melemah',
        hint: 'Starter berat di pagi hari atau muncul check engine',
        nextNodeId: 'm_3_listrik',
        matchKeywords: ['kelistrikan', 'aki', 'starter'],
        reasonTag: 'Cek sistem starter, aki & OBD2',
        summaryNote: 'starter berat / cek kelistrikan'
      },
      {
        id: 'panas_matic',
        label: 'Mesin cepat panas atau transmisi matic terasa jedug',
        hint: 'Indikator suhu naik atau perpindahan gigi kasar',
        nextNodeId: 'm_3_cairan',
        matchKeywords: ['radiator', 'coolant', 'transmisi matic'],
        reasonTag: 'Cek pendingin radiator / oli matic',
        summaryNote: 'suhu panas / matic jedug'
      }
    ]
  },
  m_3_performa: {
    id: 'm_3_performa',
    question: 'Sudah berapa lama mesin tidak diservis tune-up atau gurah karbon?',
    subtitle: 'Menentukan apakah cukup kalibrasi ringan atau butuh pembersihan ruang bakar.',
    options: [
      {
        id: 'baru_tuneup',
        label: 'Baru diservis (< 3 bulan), tapi tarikan mendadak brebet',
        hint: 'Kemungkinan katup throttle atau sensor injeksi kotor',
        nextNodeId: 'm_4_oli',
        matchKeywords: ['throttle body'],
        reasonTag: 'Kalibrasi throttle & sensor injeksi'
      },
      {
        id: 'sedang_6bln',
        label: 'Sudah 3–6 bulan sejak servis rutin terakhir',
        hint: 'Waktunya tune-up dan cek busi/filter udara',
        nextNodeId: 'm_4_oli',
        matchKeywords: ['servis rutin', 'tune-up'],
        reasonTag: 'Jadwal tune-up berkala'
      },
      {
        id: 'lama_1th',
        label: 'Lebih dari 6–12 bulan, kerak karbon terasa menumpuk',
        hint: 'Mesin ngelitik dan butuh gurah ruang bakar',
        nextNodeId: 'm_4_oli',
        matchKeywords: ['carbon clean', 'gurah', 'throttle body'],
        reasonTag: 'Pembersihan kerak karbon & throttle'
      },
      {
        id: 'asap_kasar',
        label: 'Suara klep kasar atau kompresi terasa sangat lemah',
        hint: 'Butuh pemeriksaan klep dan paking silinder',
        nextNodeId: 'm_4_oli',
        matchKeywords: ['overhaul', 'skir klep'],
        reasonTag: 'Cek klep & uji kompresi mesin'
      }
    ]
  },
  m_3_listrik: {
    id: 'm_3_listrik',
    question: 'Bagaimana kondisi aki, starter, dan lampu kendaraan saat ini?',
    subtitle: 'Membantu menentukan pemeriksaan aki baru atau diagnosa scanner kelistrikan.',
    options: [
      {
        id: 'aki_tua',
        label: 'Usia aki sudah di atas 1,5 tahun dan starter terasa berat',
        hint: 'Kemungkinan daya aki mulai soak dan perlu uji beban',
        nextNodeId: 'm_4_oli',
        matchKeywords: ['aki', 'dinamo starter'],
        reasonTag: 'Uji beban & ganti aki baru'
      },
      {
        id: 'check_engine',
        label: 'Muncul indikator check engine atau kelistrikan error',
        hint: 'Butuh diagnosa scanner OBD2 dan alternator',
        nextNodeId: 'm_4_oli',
        matchKeywords: ['kelistrikan', 'obd2'],
        reasonTag: 'Diagnosa scanner OBD2 kelistrikan'
      },
      {
        id: 'lampu_redup',
        label: 'Starter kadang berat sekaligus sorot lampu malam redup',
        hint: 'Sekalian cek aki dan penyetelan lampu utama',
        nextNodeId: 'm_4_oli',
        matchKeywords: ['kelistrikan', 'lampu'],
        reasonTag: 'Cek kelistrikan & lampu utama'
      },
      {
        id: 'normal_cek',
        label: 'Hanya ingin memastikan kondisi pengisian alternator aman',
        hint: 'Pengecekan preventif sistem kelistrikan',
        nextNodeId: 'm_4_oli',
        matchKeywords: ['kelistrikan'],
        reasonTag: 'Pengecekan kelistrikan & alternator'
      }
    ]
  },
  m_3_cairan: {
    id: 'm_3_cairan',
    question: 'Gejala mana yang paling sering muncul pada pendingin atau transmisi?',
    subtitle: 'Pilih kondisi paling mendekati agar penanganan cairan tepat.',
    options: [
      {
        id: 'radiator_panas',
        label: 'Air radiator cepat berkurang atau suhu mesin naik saat macet',
        hint: 'Sirkulasi coolant perlu dikuras dan dicek kebocorannya',
        nextNodeId: 'm_4_oli',
        matchKeywords: ['radiator', 'coolant'],
        reasonTag: 'Kuras radiator & coolant anti-rust'
      },
      {
        id: 'matic_jedug',
        label: 'Transmisi matic terasa jedug / telat pindah gigi',
        hint: 'Oli ATF/CVT perlu dikuras pakai mesin dialiser',
        nextNodeId: 'm_4_oli',
        matchKeywords: ['transmisi matic', 'flushing oli'],
        reasonTag: 'Flushing oli transmisi matic'
      },
      {
        id: 'gardan_dengung',
        label: 'Muncul suara dengung dari bagian bawah / gardan belakang',
        hint: 'Oli gardan mungkin sudah encer atau kotor',
        nextNodeId: 'm_4_oli',
        matchKeywords: ['gardan'],
        reasonTag: 'Penggantian oli gardan & diferensial'
      },
      {
        id: 'semua_cairan',
        label: 'Kedua cairan (radiator & matic) sudah lama tidak dikuras',
        hint: 'Butuh penyegaran pendingin dan transmisi sekaligus',
        nextNodeId: 'm_4_oli',
        matchKeywords: ['radiator', 'transmisi matic'],
        reasonTag: 'Penyegaran radiator & oli matic'
      }
    ]
  },
  m_4_oli: {
    id: 'm_4_oli',
    question: 'Kapan terakhir kali oli mesin dan filter oli diganti?',
    subtitle: 'Oli mesin bersih sangat memengaruhi tarikan dan suhu kerja mesin.',
    options: [
      {
        id: 'oli_baru',
        label: 'Baru diganti (< 2 bulan / < 2.000 km)',
        hint: 'Oli mesin masih aman, fokus ke keluhan utama saja',
        nextNodeId: 'm_5_cek'
      },
      {
        id: 'oli_waktunya',
        label: 'Sudah 3–5 bulan atau mendekati 5.000 km',
        hint: 'Pas waktunya sekalian ganti oli mesin & filter',
        nextNodeId: 'm_5_cek',
        matchKeywords: ['ganti oli mesin'],
        reasonTag: 'Jadwal ganti oli mesin + filter',
        summaryNote: 'ganti oli mesin'
      },
      {
        id: 'oli_telat',
        label: 'Sudah lewat 6 bulan atau tarikan terasa kasar saat panas',
        hint: 'Sangat disarankan ganti oli full synthetic baru',
        nextNodeId: 'm_5_cek',
        matchKeywords: ['ganti oli mesin'],
        reasonTag: 'Wajib ganti oli & filter baru',
        summaryNote: 'telat ganti oli'
      },
      {
        id: 'oli_lupa',
        label: 'Lupa catatan terakhir / baru pegang kendaraan ini',
        hint: 'Sebaiknya ganti oli baru sebagai patokan awal',
        nextNodeId: 'm_5_cek',
        matchKeywords: ['ganti oli mesin'],
        reasonTag: 'Rekomendasi ganti oli awal'
      }
    ]
  },
  m_5_cek: {
    id: 'm_5_cek',
    question: 'Apakah ingin sekalian pengecekan pendukung selagi di bengkel?',
    subtitle: 'Langkah terakhir — pilih apakah cukup fokus ke mesin atau tambah cek lainnya.',
    options: [
      {
        id: 'fokus_mesin',
        label: 'Cukup fokus selesaikan masalah mesin & oli tadi saja',
        hint: 'Tanpa tambahan pemeriksaan area lain',
        nextNodeId: null
      },
      {
        id: 'tambah_rem',
        label: 'Sekalian cek & bersihkan rem supaya makin aman',
        hint: 'Tambah pemeriksaan kampas & minyak rem',
        nextNodeId: null,
        matchKeywords: ['servis rem'],
        reasonTag: 'Tambahan cek keamanan rem'
      },
      {
        id: 'tambah_ac',
        label: 'Sekalian ganti filter kabin / fogging AC biar kabin segar',
        hint: 'Menjaga udara kabin tetap bersih selama berkendara',
        nextNodeId: null,
        matchKeywords: ['servis ac rutin', 'filter kabin'],
        reasonTag: 'Tambahan kebersihan kabin AC'
      },
      {
        id: 'tambah_listrik',
        label: 'Sekalian diagnosa kelistrikan & aki dengan scanner',
        hint: 'Memastikan semua sensor dan pengisian sehat',
        nextNodeId: null,
        matchKeywords: ['cek & servis kelistrikan'],
        reasonTag: 'Tambahan cek scanner kelistrikan'
      }
    ]
  },

  // ── CABANG 2: REM & KAKI-KAKI ──────────────────────────────────────────────
  rk_2: {
    id: 'rk_2',
    question: 'Di area mana gangguan paling terasa saat mengemudi?',
    subtitle: 'Membedakan masalah sistem pengereman, setir/roda, atau suspensi.',
    options: [
      {
        id: 'area_rem',
        label: 'Sistem pengereman (bunyi decit, getar, atau pedal dalam)',
        hint: 'Fokus pada kampas rem, piringan disc, dan minyak rem',
        nextNodeId: 'rk_3_rem',
        summaryNote: 'keluhan pengereman'
      },
      {
        id: 'area_kaki',
        label: 'Setir & suspensi (setir miring, gluduk, atau limbung)',
        hint: 'Fokus pada spooring, balancing, tie rod, dan shockbreaker',
        nextNodeId: 'rk_3_kaki',
        summaryNote: 'keluhan setir & kaki-kaki'
      },
      {
        id: 'area_keduanya',
        label: 'Keduanya terasa bermasalah (rem kurang nyaman & kaki bunyi)',
        hint: 'Kombinasi pengereman dan suspensi/roda',
        nextNodeId: 'rk_3_rem',
        matchKeywords: ['inspeksi kaki-kaki', 'spooring'],
        reasonTag: 'Inspeksi kaki-kaki & spooring',
        summaryNote: 'keluhan rem & kaki-kaki'
      },
      {
        id: 'area_ban',
        label: 'Roda bergetar di kecepatan 80+ km/jam atau ban aus miring',
        hint: 'Indikasi sudut roda atau keseimbangan putaran ban',
        nextNodeId: 'rk_3_kaki',
        matchKeywords: ['spooring & balancing'],
        reasonTag: 'Penyelarasan spooring & balancing',
        summaryNote: 'ban aus miring / roda getar'
      }
    ]
  },
  rk_3_rem: {
    id: 'rk_3_rem',
    question: 'Gejala pengereman mana yang paling sering terjadi?',
    subtitle: 'Menentukan apakah cukup pembersihan, ganti kampas, atau bubut piringan disc.',
    options: [
      {
        id: 'rem_decit',
        label: 'Berdecit nyaring atau terasa menggesek saat pedal diinjak',
        hint: 'Kampas rem kemungkinan menipis atau pin kaliper seret',
        nextNodeId: 'rk_4_riwayat',
        matchKeywords: ['ganti kampas rem', 'servis rem'],
        reasonTag: 'Atasi rem bunyi & ganti kampas'
      },
      {
        id: 'rem_getar',
        label: 'Setir/pedal bergetar saat mengerem di kecepatan menengah',
        hint: 'Permukaan piringan rotor rem cakram mulai bergelombang',
        nextNodeId: 'rk_4_riwayat',
        matchKeywords: ['bubut piringan rotor', 'servis rem'],
        reasonTag: 'Ratakan piringan rotor bergelombang'
      },
      {
        id: 'rem_dalam',
        label: 'Pedal rem terasa dalam, ngempos, atau kurang pakem',
        hint: 'Minyak rem mungkin sudah kotor/bercampur uap air',
        nextNodeId: 'rk_4_riwayat',
        matchKeywords: ['servis rem & flushing minyak rem'],
        reasonTag: 'Bleeding & flushing minyak rem DOT 4'
      },
      {
        id: 'rem_cek_semua',
        label: 'Ingin pengecekan menyeluruh 4 roda + ganti kampas bila tipis',
        hint: 'Pembersihan kanvas, cek rotor, dan uji pengereman',
        nextNodeId: 'rk_4_riwayat',
        matchKeywords: ['servis rem', 'ganti kampas rem'],
        reasonTag: 'Servis rem menyeluruh 4 roda'
      }
    ]
  },
  rk_3_kaki: {
    id: 'rk_3_kaki',
    question: 'Gangguan setir atau kaki-kaki apa yang paling mengganggu?',
    subtitle: 'Memilah kebutuhan spooring-balancing vs perbaikan komponen kaki-kaki.',
    options: [
      {
        id: 'setir_miring',
        label: 'Setir menarik ke kiri/kanan saat jalan lurus',
        hint: 'Sudut toe/camber roda perlu diselaraskan ulang',
        nextNodeId: 'rk_4_riwayat',
        matchKeywords: ['spooring'],
        reasonTag: 'Spooring komputer 3D untuk setir lurus'
      },
      {
        id: 'bunyi_gluduk',
        label: 'Bunyi gluduk atau jedug saat melewati polisi tidur/jalan rusak',
        hint: 'Perlu cek tie rod, ball joint, bushing arm, & shockbreaker',
        nextNodeId: 'rk_4_riwayat',
        matchKeywords: ['inspeksi kaki-kaki'],
        reasonTag: 'Cek sumber bunyi kaki-kaki & shock'
      },
      {
        id: 'roda_getar',
        label: 'Setir bergetar saat kecepatan tinggi & ban aus tidak rata',
        hint: 'Bobot roda tidak seimbang dan sudut roda melenceng',
        nextNodeId: 'rk_4_riwayat',
        matchKeywords: ['spooring & balancing'],
        reasonTag: 'Spooring & balancing 4 roda'
      },
      {
        id: 'kaki_lengkap',
        label: 'Bantingan keras sekaligus setir kurang stabil',
        hint: 'Kombinasi inspeksi shockbreaker dan penyelarasan 4 roda',
        nextNodeId: 'rk_4_riwayat',
        matchKeywords: ['inspeksi kaki-kaki', 'spooring'],
        reasonTag: 'Inspeksi shock & spooring lengkap'
      }
    ]
  },
  rk_4_riwayat: {
    id: 'rk_4_riwayat',
    question: 'Kapan terakhir kali rem dan kaki-kaki kendaraan ini dicek?',
    subtitle: 'Membantu mekanik memperkirakan tingkat keausan komponen.',
    options: [
      {
        id: 'baru_6bln',
        label: 'Sekitar 3–6 bulan lalu, gejala muncul belakangan ini',
        hint: 'Kemungkinan perlu penyetelan atau pembersihan ringan',
        nextNodeId: 'rk_5_tambahan'
      },
      {
        id: 'lama_1th',
        label: 'Sudah 6–12 bulan belum spooring atau servis rem',
        hint: 'Disarankan pembersihan & penyelarasan penuh',
        nextNodeId: 'rk_5_tambahan',
        matchKeywords: ['servis rem', 'spooring'],
        reasonTag: 'Perawatan rem & spooring berkala'
      },
      {
        id: 'habis_lubang',
        label: 'Baru saja menghantam lubang keras / trotoar',
        hint: 'Wajib cek kelurusan kaki-kaki dan balancing roda',
        nextNodeId: 'rk_5_tambahan',
        matchKeywords: ['inspeksi kaki-kaki', 'spooring'],
        reasonTag: 'Cek efek benturan kaki-kaki'
      },
      {
        id: 'tidak_ingat',
        label: 'Belum pernah atau tidak ingat kapan terakhir dicek',
        hint: 'Pemeriksaan lengkap demi keamanan berkendara',
        nextNodeId: 'rk_5_tambahan',
        matchKeywords: ['servis rem', 'inspeksi kaki-kaki'],
        reasonTag: 'Pengecekan keamanan rem & roda'
      }
    ]
  },
  rk_5_tambahan: {
    id: 'rk_5_tambahan',
    question: 'Ada perawatan tambahan yang ingin digabung sekalian hari ini?',
    subtitle: 'Langkah terakhir — boleh fokus rem/kaki saja atau tambah layanan dasar.',
    options: [
      {
        id: 'fokus_rk',
        label: 'Tidak ada, fokus bereskan rem & kaki-kaki saja',
        hint: 'Hanya tampilkan layanan rem & kaki-kaki',
        nextNodeId: null
      },
      {
        id: 'rk_plus_oli',
        label: 'Sekalian ganti oli mesin + filter oli',
        hint: 'Hemat waktu servis mesin sekaligus',
        nextNodeId: null,
        matchKeywords: ['ganti oli mesin'],
        reasonTag: 'Tambahan ganti oli mesin'
      },
      {
        id: 'rk_plus_tuneup',
        label: 'Sekalian tune-up rutin biar tarikan ikut enteng',
        hint: 'Tambah perawatan ruang bakar & busi',
        nextNodeId: null,
        matchKeywords: ['servis rutin / tune-up'],
        reasonTag: 'Tambahan tune-up performa'
      },
      {
        id: 'rk_plus_ac',
        label: 'Sekalian servis ringan AC kabin',
        hint: 'Biar kabin ikut sejuk & bebas bau',
        nextNodeId: null,
        matchKeywords: ['servis ac rutin'],
        reasonTag: 'Tambahan servis AC kabin'
      }
    ]
  },

  // ── CABANG 3: AC, KACA & DETAILING ─────────────────────────────────────────
  ab_2: {
    id: 'ab_2',
    question: 'Bagian kenyamanan kabin atau eksterior mana yang ingin diperbaiki?',
    subtitle: 'Pertanyaan selanjutnya akan menyesuaikan masalah AC atau tampilan kendaraan.',
    options: [
      {
        id: 'ac_dingin',
        label: 'AC kurang dingin, terasa panas saat siang hari',
        hint: 'Fokus ke sirkulasi freon, kompresor, dan evaporator',
        nextNodeId: 'ab_3_ac',
        summaryNote: 'AC kurang dingin'
      },
      {
        id: 'ac_bau',
        label: 'AC berbau apek, pengap, atau angin blower pelan',
        hint: 'Fokus ke filter kabin, blower, dan fogging antibakteri',
        nextNodeId: 'ab_3_ac',
        summaryNote: 'AC bau apek/berdebu'
      },
      {
        id: 'kaca_jamur',
        label: 'Kaca berjamur/buram saat hujan atau silau matahari',
        hint: 'Fokus pembersihan water spot kaca & kaca film tolak panas',
        nextNodeId: 'ab_3_eksterior',
        summaryNote: 'perawatan kaca & kaca film'
      },
      {
        id: 'cat_kusam',
        label: 'Cat bodi kusam, berjamur, atau banyak baret halus',
        hint: 'Fokus poles bodi & detailing eksterior',
        nextNodeId: 'ab_3_eksterior',
        summaryNote: 'poles & detailing bodi'
      }
    ]
  },
  ab_3_ac: {
    id: 'ab_3_ac',
    question: 'Kondisi AC kabin seperti apa yang paling menggambarkan mobilmu?',
    subtitle: 'Membedakan kebutuhan pembersihan blower/filter vs kuras freon & kompresor.',
    options: [
      {
        id: 'bau_blower',
        label: 'Masih agak dingin, tapi keluar bau apek / debu dari kisi AC',
        hint: 'Blower dan evaporator kotor serta butuh fogging kabin',
        nextNodeId: 'ab_4_pelengkap',
        matchKeywords: ['fogging kabin', 'filter kabin'],
        reasonTag: 'Bersihkan blower, fogging & filter kabin'
      },
      {
        id: 'angin_hangat',
        label: 'Angin kencang tapi sama sekali tidak dingin (panas)',
        hint: 'Freon dan oli kompresor AC perlu dikuras & diisi ulang',
        nextNodeId: 'ab_4_pelengkap',
        matchKeywords: ['kuras freon', 'kompresor ac'],
        reasonTag: 'Vakum, kuras freon & oli kompresor'
      },
      {
        id: 'filter_lama',
        label: 'Filter kabin sudah > 6 bulan tidak pernah diganti',
        hint: 'Aliran udara terhambat kotoran & debu jalanan',
        nextNodeId: 'ab_4_pelengkap',
        matchKeywords: ['filter kabin', 'servis ac rutin'],
        reasonTag: 'Ganti filter kabin PM2.5 & servis AC'
      },
      {
        id: 'ac_total',
        label: 'Tidak dingin sekaligus berbau — butuh servis AC total',
        hint: 'Kombinasi kuras freon, bersihkan evaporator & fogging',
        nextNodeId: 'ab_4_pelengkap',
        matchKeywords: ['kuras freon', 'servis ac rutin', 'filter kabin'],
        reasonTag: 'Paket servis AC menyeluruh'
      }
    ]
  },
  ab_3_eksterior: {
    id: 'ab_3_eksterior',
    question: 'Perawatan kaca atau eksterior mana yang paling kamu butuhkan?',
    subtitle: 'Pilih hasil akhir yang diinginkan agar layanan detailing sesuai target.',
    options: [
      {
        id: 'jamur_kaca',
        label: 'Kaca berkerak jamur / water spot & pandangan silau saat hujan',
        hint: 'Poles pembersih jamur kaca + efek daun talas (repellent)',
        nextNodeId: 'ab_4_pelengkap',
        matchKeywords: ['jamur kaca'],
        reasonTag: 'Hapus jamur kaca & lapisan repellent'
      },
      {
        id: 'kaca_film',
        label: 'Kabin terlalu panas, ingin pasang kaca film tolak UV/IR',
        hint: 'Pemasangan kaca film full depan, samping, dan belakang',
        nextNodeId: 'ab_4_pelengkap',
        matchKeywords: ['kaca film'],
        reasonTag: 'Pemasangan kaca film tolak panas'
      },
      {
        id: 'poles_bodi',
        label: 'Bodi banyak swirl mark (baret halus) & warna terlihat kusam',
        hint: 'Poles bodi 2 tahap + wax pelindung cat mengkilap',
        nextNodeId: 'ab_4_pelengkap',
        matchKeywords: ['poles bodi', 'detailing'],
        reasonTag: 'Poles bodi 2 tahap hilangkan baret halus'
      },
      {
        id: 'kaca_dan_bodi',
        label: 'Kaca berjamur sekaligus bodi kusam ingin dibersihkan semua',
        hint: 'Kombinasi pembersihan jamur kaca dan poles eksterior',
        nextNodeId: 'ab_4_pelengkap',
        matchKeywords: ['jamur kaca', 'poles bodi'],
        reasonTag: 'Perawatan kaca & poles bodi lengkap'
      }
    ]
  },
  ab_4_pelengkap: {
    id: 'ab_4_pelengkap',
    question: 'Apakah ada masalah visibilitas malam atau kenyamanan kabin tambahan?',
    subtitle: 'Bantu kami cek apakah perlu sekalian perawatan lampu atau filter kabin.',
    options: [
      {
        id: 'tidak_ada',
        label: 'Tidak ada, cukup fokus pada pilihan utama tadi',
        hint: 'Lanjut tanpa tambahan pencahayaan atau kabin',
        nextNodeId: 'ab_5_akhir'
      },
      {
        id: 'lampu_redup',
        label: 'Lampu utama terasa redup saat malam atau hujan deras',
        hint: 'Pertimbangkan upgrade / leveling headlamp LED proyektor',
        nextNodeId: 'ab_5_akhir',
        matchKeywords: ['lampu led'],
        reasonTag: 'Upgrade & leveling headlamp LED'
      },
      {
        id: 'kabin_segar',
        label: 'Ingin udara kabin tetap bebas debu polusi (PM 2.5)',
        hint: 'Ganti filter kabin karbon aktif atau fogging kabin',
        nextNodeId: 'ab_5_akhir',
        matchKeywords: ['filter kabin', 'fogging'],
        reasonTag: 'Kesegaran udara kabin bebas debu'
      },
      {
        id: 'visibilitas_kaca',
        label: 'Ingin kaca depan jernih bebas jamur saat hujan',
        hint: 'Pembersihan water spot & lapisan anti air hujan',
        nextNodeId: 'ab_5_akhir',
        matchKeywords: ['jamur kaca'],
        reasonTag: 'Kaca jernih bebas jamur'
      }
    ]
  },
  ab_5_akhir: {
    id: 'ab_5_akhir',
    question: 'Sekalian cek ringan mesin atau oli selagi kendaraan di bengkel?',
    subtitle: 'Langkah terakhir — pilih sesuai waktu dan budgetmu hari ini.',
    options: [
      {
        id: 'fokus_ac_bodi',
        label: 'Tidak perlu, fokus ke AC / kaca / bodi saja',
        hint: 'Tampilkan hanya layanan AC & eksterior',
        nextNodeId: null
      },
      {
        id: 'plus_oli',
        label: 'Sekalian ganti oli mesin + filter biar praktis',
        hint: 'Tambah layanan ganti oli mesin',
        nextNodeId: null,
        matchKeywords: ['ganti oli mesin'],
        reasonTag: 'Tambahan ganti oli mesin'
      },
      {
        id: 'plus_aki',
        label: 'Sekalian cek kondisi aki & kelistrikan (OBD2)',
        hint: 'Memastikan aki kuat menopang AC & lampu',
        nextNodeId: null,
        matchKeywords: ['cek & servis kelistrikan'],
        reasonTag: 'Tambahan cek aki & kelistrikan'
      },
      {
        id: 'plus_tuneup',
        label: 'Sekalian tune-up rutin agar tarikan tetap enteng',
        hint: 'Tambah servis rutin mesin',
        nextNodeId: null,
        matchKeywords: ['servis rutin / tune-up'],
        reasonTag: 'Tambahan tune-up rutin'
      }
    ]
  },

  // ── CABANG 4: SERVIS RUTIN / PERJALANAN JAUH ───────────────────────────────
  rt_2: {
    id: 'rt_2',
    question: 'Bagaimana kondisi kilometer atau rencana pemakaian kendaraan saat ini?',
    subtitle: 'Menentukan skala perawatan: rutin ringan, interval besar, atau persiapan road trip.',
    options: [
      {
        id: 'interval_ringan',
        label: 'Servis rutin harian (interval 5.000–10.000 km)',
        hint: 'Perawatan dasar agar mesin tetap irit & halus',
        nextNodeId: 'rt_3_ringan',
        matchKeywords: ['servis rutin', 'ganti oli mesin'],
        reasonTag: 'Paket dasar servis rutin berkala',
        summaryNote: 'servis rutin 5rb-10rb km'
      },
      {
        id: 'interval_besar',
        label: 'Odometer masuk kelipatan besar (20.000 / 30.000 km+)',
        hint: 'Saatnya penyegaran ruang bakar dan cairan vital',
        nextNodeId: 'rt_3_besar',
        matchKeywords: ['tune-up', 'carbon clean', 'throttle body'],
        reasonTag: 'Perawatan interval odometer besar',
        summaryNote: 'servis interval besar 30rb km+'
      },
      {
        id: 'jalan_jauh',
        label: 'Persiapan perjalanan jauh / ke luar kota',
        hint: 'Wajib pastikan mesin, cairan, dan keselamatan prima',
        nextNodeId: 'rt_3_besar',
        matchKeywords: ['servis rutin', 'ganti oli mesin'],
        reasonTag: 'Cek kesiapan perjalanan jauh',
        summaryNote: 'persiapan perjalanan jauh'
      },
      {
        id: 'reset_riwayat',
        label: 'Baru beli kendaraan bekas / lupa riwayat servis sebelumnya',
        hint: 'Perlu reset kondisi awal mesin, oli, dan rem',
        nextNodeId: 'rt_3_besar',
        matchKeywords: ['servis rutin', 'ganti oli mesin', 'carbon clean'],
        reasonTag: 'Reset servis awal kendaraan',
        summaryNote: 'reset riwayat servis awal'
      }
    ]
  },
  rt_3_ringan: {
    id: 'rt_3_ringan',
    question: 'Pada servis rutin ini, bagian mesin mana yang paling ingin dirawat?',
    subtitle: 'Memilih kombinasi tune-up, pembersihan throttle, atau ganti oli mesin.',
    options: [
      {
        id: 'oli_saja',
        label: 'Fokus ganti oli mesin + filter oli baru saja',
        hint: 'Cepat (±30 menit) untuk menjaga pelumasan',
        nextNodeId: 'rt_4_keselamatan',
        matchKeywords: ['ganti oli mesin'],
        reasonTag: 'Ganti oli full synthetic + filter'
      },
      {
        id: 'tuneup_oli',
        label: 'Ganti oli sekaligus tune-up & cek busi/filter udara',
        hint: 'Perawatan standar terbaik untuk pemakaian harian',
        nextNodeId: 'rt_4_keselamatan',
        matchKeywords: ['servis rutin / tune-up', 'ganti oli mesin'],
        reasonTag: 'Kombinasi oli + tune-up harian'
      },
      {
        id: 'throttle_tuneup',
        label: 'Tune-up + bersihkan throttle body biar gas enteng',
        hint: 'Menjaga respon injeksi tetap akurat',
        nextNodeId: 'rt_4_keselamatan',
        matchKeywords: ['servis rutin / tune-up', 'throttle body'],
        reasonTag: 'Tune-up & kalibrasi throttle body'
      },
      {
        id: 'gurah_mesin',
        label: 'Sekalian gurah karbon (Carbon Clean) biar mesin segar lagi',
        hint: 'Hilangkan kerak sisa pembakaran macet harian',
        nextNodeId: 'rt_4_keselamatan',
        matchKeywords: ['carbon clean', 'ganti oli mesin'],
        reasonTag: 'Carbon clean & oli mesin baru'
      }
    ]
  },
  rt_3_besar: {
    id: 'rt_3_besar',
    question: 'Cairan vital apa yang belum sempat dikuras dalam 1 tahun terakhir?',
    subtitle: 'Di odometer besar atau sebelum jalan jauh, cairan ini krusial agar tidak mogok.',
    options: [
      {
        id: 'oli_mesin',
        label: 'Oli mesin + filter oli saja (cairan lain masih baru)',
        hint: 'Radiator & transmisi sudah aman sebelumnya',
        nextNodeId: 'rt_4_keselamatan',
        matchKeywords: ['ganti oli mesin'],
        reasonTag: 'Ganti oli mesin berkala'
      },
      {
        id: 'oli_dan_matic',
        label: 'Oli mesin dan oli transmisi matic (ATF/CVT) belum dikuras',
        hint: 'Menjaga perpindahan transmisi halus di tol & tanjakan',
        nextNodeId: 'rt_4_keselamatan',
        matchKeywords: ['ganti oli mesin', 'transmisi matic'],
        reasonTag: 'Ganti oli mesin & flushing matic'
      },
      {
        id: 'oli_dan_radiator',
        label: 'Air radiator coolant dan oli gardan belum dicek/dikuras',
        hint: 'Mencegah overheat saat macet panjang / luar kota',
        nextNodeId: 'rt_4_keselamatan',
        matchKeywords: ['radiator', 'gardan'],
        reasonTag: 'Kuras radiator coolant & oli gardan'
      },
      {
        id: 'semua_cairan',
        label: 'Semuanya sudah lama / ingin dikuras menyeluruh sekalian',
        hint: 'Oli mesin, matic/gardan, dan radiator coolant',
        nextNodeId: 'rt_4_keselamatan',
        matchKeywords: ['ganti oli mesin', 'transmisi matic', 'radiator'],
        reasonTag: 'Penyegaran cairan lengkap'
      }
    ]
  },
  rt_4_keselamatan: {
    id: 'rt_4_keselamatan',
    question: 'Pengecekan keselamatan apa yang ingin ikut dipastikan prima?',
    subtitle: 'Pengereman, kelistrikan, atau kestabilan roda sebelum berkendara jauh.',
    options: [
      {
        id: 'aman_skip',
        label: 'Rem, roda, & kelistrikan masih terasa aman semua',
        hint: 'Tidak perlu tambah pemeriksaan keselamatan',
        nextNodeId: 'rt_5_nyaman'
      },
      {
        id: 'cek_rem',
        label: 'Cek & bersihkan rem 4 roda + kuras minyak rem',
        hint: 'Pengereman pakem sangat krusial di kecepatan tinggi',
        nextNodeId: 'rt_5_nyaman',
        matchKeywords: ['servis rem'],
        reasonTag: 'Pengecekan & bleeding rem'
      },
      {
        id: 'cek_roda',
        label: 'Spooring & balancing 4 roda biar setir anteng di jalan tol',
        hint: 'Mengurangi capek nyetir & menjaga keawetan ban',
        nextNodeId: 'rt_5_nyaman',
        matchKeywords: ['spooring'],
        reasonTag: 'Spooring & balancing siap jalan'
      },
      {
        id: 'cek_aki',
        label: 'Diagnosa scanner OBD2 kelistrikan & kondisi aki',
        hint: 'Deteksi dini aki lemah atau error sensor',
        nextNodeId: 'rt_5_nyaman',
        matchKeywords: ['cek & servis kelistrikan'],
        reasonTag: 'Cek aki & scanner kelistrikan'
      }
    ]
  },
  rt_5_nyaman: {
    id: 'rt_5_nyaman',
    question: 'Terakhir, ingin sekalian merawat AC kabin atau kaca kendaraan?',
    subtitle: 'Langkah ke-5 — pilih kenyamanan ekstra atau langsung lihat hasil diagnosa.',
    options: [
      {
        id: 'cukup_teknis',
        label: 'Cukup layanan teknis yang tadi saja',
        hint: 'Langsung tampilkan layanan yang sudah dipilih',
        nextNodeId: null
      },
      {
        id: 'tambah_ac',
        label: 'Tambah servis AC rutin & fogging biar kabin dingin segar',
        hint: 'Perjalanan lebih nyaman bebas bau kabin',
        nextNodeId: null,
        matchKeywords: ['servis ac rutin'],
        reasonTag: 'Tambahan kenyamanan AC kabin'
      },
      {
        id: 'tambah_filter',
        label: 'Tambah ganti filter kabin AC (PM 2.5)',
        hint: 'Sirkulasi udara kabin lebih bersih & ringan',
        nextNodeId: null,
        matchKeywords: ['filter kabin'],
        reasonTag: 'Tambahan filter kabin baru'
      },
      {
        id: 'tambah_kaca',
        label: 'Tambah bersihkan jamur kaca biar jernih saat hujan',
        hint: 'Pandangan pengemudi tetap jelas di malam/hujan',
        nextNodeId: null,
        matchKeywords: ['jamur kaca'],
        reasonTag: 'Tambahan pembersihan jamur kaca'
      }
    ]
  }
};

export interface DiagnosticRecommendation {
  matchedServiceReasons: Map<string, string>;
  summaryText: string;
}

/**
 * Mencocokkan layanan berdasarkan jalur pilihan bercabang (Q1 -> Q5).
 */
export function buildDiagnosticRecommendationFromPath(
  path: DiagnosticPathEntry[],
  services: Service[]
): DiagnosticRecommendation {
  const active = services.filter((s) => s.is_active);
  const serviceReasons = new Map<string, string>();
  const summaryParts: string[] = [];

  const keywordRules: Array<{ keyword: string; reason: string }> = [];
  const categoryRules: Array<{ category: ServiceCategoryId; reason: string }> = [];

  for (const entry of path) {
    const node = DIAGNOSTIC_NODES[entry.nodeId];
    const opt = node?.options.find((o) => o.id === entry.optionId);
    if (!opt) continue;

    if (opt.summaryNote) summaryParts.push(opt.summaryNote);

    if (opt.matchKeywords && opt.matchKeywords.length > 0) {
      for (const kw of opt.matchKeywords) {
        keywordRules.push({
          keyword: kw.toLowerCase(),
          reason: opt.reasonTag ?? 'Sesuai hasil diagnosa'
        });
      }
    }

    if (opt.matchCategories && opt.matchCategories.length > 0) {
      for (const cat of opt.matchCategories) {
        categoryRules.push({
          category: cat,
          reason: opt.reasonTag ?? 'Sesuai kategori keluhan'
        });
      }
    }
  }

  for (const s of active) {
    const text = `${s.name} ${s.description ?? ''}`.toLowerCase();
    const matchedKw = keywordRules.find((r) => text.includes(r.keyword));
    if (matchedKw) {
      serviceReasons.set(s.id, matchedKw.reason);
      continue;
    }
    const cat = getServiceCategory(s.name, s.description);
    const matchedCat = categoryRules.find((r) => r.category === cat);
    if (matchedCat) {
      serviceReasons.set(s.id, matchedCat.reason);
    }
  }

  // Fallback bila jalur belum menangkap layanan spesifik
  if (serviceReasons.size === 0) {
    for (const s of active) {
      const cat = getServiceCategory(s.name, s.description);
      if (cat === 'mesin' || cat === 'oli') {
        serviceReasons.set(s.id, 'Rekomendasi perawatan dasar');
      }
    }
  }

  return {
    matchedServiceReasons: serviceReasons,
    summaryText: summaryParts.join(' · ') || 'Diagnosa kondisi kendaraan'
  };
}

const ANALYZING_MESSAGES = [
  'Membaca jalur jawaban kondisi kendaraanmu...',
  'Mencocokkan gejala dengan layanan bengkel...',
  'Menyiapkan rekomendasi layanan terbaik...'
];

interface DiagnosticQuizProps {
  number: number;
  path: DiagnosticPathEntry[];
  completed: boolean;
  skipped: boolean;
  isAnalyzing: boolean;
  active: boolean;
  onSelectOption: (nodeId: string, optionId: string, stepIndex: number) => void;
  onStepBack: () => void;
  onFinishTree: () => void;
  onReset: () => void;
  onSkip: () => void;
  summaryText: string | null;
  matchedCount: number;
}

export function DiagnosticQuiz({
  number,
  path,
  completed,
  skipped,
  isAnalyzing,
  active,
  onSelectOption,
  onStepBack,
  onFinishTree,
  onReset,
  onSkip,
  summaryText,
  matchedCount
}: DiagnosticQuizProps) {
  const [analyzePhase, setAnalyzePhase] = useState(0);
  const done = completed || skipped;

  useEffect(() => {
    if (!isAnalyzing) {
      setAnalyzePhase(0);
      return;
    }
    const t1 = setTimeout(() => setAnalyzePhase(1), 450);
    const t2 = setTimeout(() => setAnalyzePhase(2), 950);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [isAnalyzing]);

  // Tentukan node aktif saat ini dari ujung riwayat jalur yang sudah dijawab.
  let currentNodeId: string = ROOT_DIAGNOSTIC_NODE_ID;
  for (const entry of path) {
    const node = DIAGNOSTIC_NODES[entry.nodeId];
    const opt = node?.options.find((o) => o.id === entry.optionId);
    if (opt?.nextNodeId && DIAGNOSTIC_NODES[opt.nextNodeId]) {
      currentNodeId = opt.nextNodeId;
    }
  }

  // Hitung index pertanyaan aktif (0..4): bila path sudah selesai, tetap tampilkan node terakhir.
  const currentStepIndex = Math.min(path.length, DIAGNOSTIC_TOTAL_STEPS - 1);
  const lastEntry = path[path.length - 1];
  const lastOpt = lastEntry
    ? DIAGNOSTIC_NODES[lastEntry.nodeId]?.options.find((o) => o.id === lastEntry.optionId)
    : undefined;
  const atTerminalAnswered = !!lastOpt && lastOpt.nextNodeId === null;

  const activeNode =
    atTerminalAnswered && lastEntry
      ? DIAGNOSTIC_NODES[lastEntry.nodeId]
      : DIAGNOSTIC_NODES[currentNodeId] ?? DIAGNOSTIC_NODES[ROOT_DIAGNOSTIC_NODE_ID];

  function handleOptionClick(opt: DiagnosticOption) {
    if (isAnalyzing) return;
    const stepIdx = atTerminalAnswered ? path.length - 1 : path.length;
    onSelectOption(activeNode.id, opt.id, stepIdx);
    if (opt.nextNodeId === null) {
      onFinishTree();
    }
  }

  return (
    <StepSection
      stepKey="diagnosa"
      number={number}
      title="Cek kondisi kendaraanmu"
      description={
        done
          ? 'Rekomendasi layanan di bawah disesuaikan dengan jalur diagnosa yang kamu pilih.'
          : 'Jawaban pertama menentukan pertanyaan berikutnya agar layanan yang muncul tepat sasaran.'
      }
      active={active || isAnalyzing}
      done={done && !isAnalyzing}
      aside={
        isAnalyzing ? undefined : done ? (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-ctl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden />
            Ubah jawaban
          </button>
        ) : (
          <button
            type="button"
            onClick={onSkip}
            className="text-xs font-semibold text-slate-600 underline-offset-4 hover:text-slate-900 hover:underline dark:text-slate-400 dark:hover:text-white"
          >
            Lewati, pilih manual
          </button>
        )
      }
    >
      {isAnalyzing ? (
        /* Animasi Loading Analisis Diagnosa */
        <div
          role="status"
          aria-live="polite"
          className="flex flex-col items-center justify-center gap-5 rounded-ctl border border-slate-200 bg-gradient-to-br from-slate-50 via-white to-orange-50/50 px-6 py-10 text-center text-slate-900 dark:border-slate-700 dark:from-slate-900 dark:via-slate-900 dark:to-slate-800 dark:text-white"
        >
          <div className="relative flex h-16 w-16 items-center justify-center">
            <span className="absolute inset-0 animate-ping rounded-full bg-accent-500/25" aria-hidden />
            <span
              className="absolute inset-1 animate-spin rounded-full border-2 border-slate-200 border-t-accent-500 dark:border-white/15"
              aria-hidden
            />
            <span className="relative flex h-10 w-10 items-center justify-center rounded-full bg-accent-500/15 text-accent-600 dark:bg-accent-500/20 dark:text-accent-500">
              <Sparkles className="h-5 w-5 animate-pulse" aria-hidden />
            </span>
          </div>

          <div className="space-y-1.5">
            <p className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
              Menganalisis Kondisi Kendaraan
            </p>
            <p className="text-sm text-slate-600 transition-opacity duration-300 dark:text-slate-300">
              {ANALYZING_MESSAGES[analyzePhase]}
            </p>
          </div>

          <div className="h-1.5 w-56 overflow-hidden rounded-full bg-slate-200 dark:bg-white/15">
            <div
              className="h-full rounded-full bg-gradient-to-r from-accent-500 to-amber-400 transition-all duration-500 ease-out"
              style={{ width: analyzePhase === 0 ? '35%' : analyzePhase === 1 ? '72%' : '100%' }}
            />
          </div>
        </div>
      ) : done ? (
        <div className="flex flex-col gap-3 rounded-ctl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/30 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
              {skipped ? <ClipboardCheck className="h-4 w-4" aria-hidden /> : <Sparkles className="h-4 w-4" aria-hidden />}
            </span>
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                {skipped
                  ? 'Mode pilih manual aktif — seluruh katalog layanan ditampilkan'
                  : `Analisa selesai: ${matchedCount} layanan paling sesuai ditemukan`}
              </p>
              {!skipped && summaryText && (
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  Jalur diagnosa: <span className="font-medium">{summaryText}</span>
                </p>
              )}
            </div>
          </div>
          <span className="inline-flex items-center gap-1 self-start rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-emerald-700 shadow-sm dark:bg-slate-900 dark:text-emerald-300 sm:self-auto">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
            Siap pilih layanan
          </span>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Progress bar 5 langkah jalur diagnosa */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400">
              <span>
                Pertanyaan {currentStepIndex + 1} dari {DIAGNOSTIC_TOTAL_STEPS}
              </span>
              <span>{Math.round((path.length / DIAGNOSTIC_TOTAL_STEPS) * 100)}% terisi</span>
            </div>
            <div className="grid grid-cols-5 gap-1.5" aria-hidden>
              {Array.from({ length: DIAGNOSTIC_TOTAL_STEPS }, (_, idx) => {
                const isAnswered = idx < path.length;
                const isCurr = idx === currentStepIndex;
                return (
                  <div
                    key={idx}
                    className={clsx(
                      'h-2 rounded-full transition-colors duration-300',
                      isCurr
                        ? 'bg-accent-500'
                        : isAnswered
                          ? 'bg-primary-600 dark:bg-primary-500'
                          : 'bg-slate-200 dark:bg-slate-700'
                    )}
                  />
                );
              })}
            </div>
          </div>

          {/* Pertanyaan aktif + tepat 4 pilihan jawaban */}
          <div key={activeNode.id} className="muncul-halus space-y-3">
            <div>
              <h3 className="text-[17px] font-bold text-slate-900 dark:text-white">{activeNode.question}</h3>
              <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">{activeNode.subtitle}</p>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              {activeNode.options.map((opt) => {
                const selected = path.some((p) => p.nodeId === activeNode.id && p.optionId === opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleOptionClick(opt)}
                    aria-pressed={selected}
                    className={clsx(
                      'flex flex-col items-start gap-1 rounded-ctl border p-4 text-left transition-all',
                      selected
                        ? 'border-primary-600 bg-primary-50 ring-1 ring-primary-600 dark:border-primary-500 dark:bg-primary-900/40 dark:ring-primary-500'
                        : 'border-slate-200 bg-white hover:border-slate-400 hover:bg-slate-50/60 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-500 dark:hover:bg-slate-800/60'
                    )}
                  >
                    <span className="text-[15px] font-semibold text-slate-900 dark:text-white">{opt.label}</span>
                    <span className="text-xs text-slate-600 dark:text-slate-400">{opt.hint}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Navigasi mundur ke pertanyaan sebelumnya di cabang */}
          <div className="flex items-center justify-between border-t border-slate-200 pt-3 dark:border-slate-800">
            <button
              type="button"
              disabled={path.length === 0}
              onClick={onStepBack}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-ctl px-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:pointer-events-none disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden />
              Sebelumnya
            </button>

            <span className="text-xs text-slate-500 dark:text-slate-400">
              Pilih 1 jawaban untuk lanjut otomatis
            </span>
          </div>
        </div>
      )}
    </StepSection>
  );
}
