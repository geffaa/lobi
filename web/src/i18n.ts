import { createContext, useContext } from 'react';

export type Lang = 'id' | 'en';
export const LOCALE: Record<Lang, string> = { id: 'id-ID', en: 'en-GB' };
const n = (count: number, one: string, many = one + 's') => `${count} ${count === 1 ? one : many}`;

const en = {
  title: 'Lobi: overbooking and guest reviews',
  mainNav: 'Main', language: 'Language', source: 'Source code',
  pages: { rooms: 'Rooms to sell', reviews: 'Guest reviews', results: 'Test results' },
  credits: 'Bookings: Antonio, de Almeida and Nunes (2019), two real hotels in Portugal, 2017 arrivals. Reviews: HoASA, Azhar et al. (2019), real Indonesian hotel reviews.',

  intro: 'Some guests cancel or never arrive, and their rooms stay empty. Lobi estimates how many bookings a hotel will lose on a given night, then suggests how many extra rooms to sell.',
  loadingForecasts: 'Loading forecasts',
  forecastsFailed: 'The forecasts could not be loaded. Check your connection and reload the page.',
  night: 'Night', hotel: 'Hotel', city: 'City hotel', resort: 'Resort', daysBefore: 'Days before arrival',
  sellNone: 'Do not sell extra rooms',
  sell: (k: number) => `Sell ${n(k, 'extra room')}`,
  why: (booked: number, range: string) => `If all ${booked} booked rooms fill the hotel, expect ${range} of those bookings to be cancelled or not show up.`,
  range: (low: number, high: number) => (low === high ? `${low}` : `${low} to ${high}`),
  caution: 'This close to arrival, overbooking did not reliably save money in testing. Treat this number as an upper limit.',
  emptyCost: 'Cost of an empty room', walkCost: 'Cost of turning a guest away',
  show: 'Show what happened', hide: 'Hide what happened',
  fell: (k: number) => `${n(k, 'booking')} fell through.`,
  roomsEmpty: (k: number, cost: string) => `${n(k, 'room')} would stay empty, costing ${cost}.`,
  guestsAway: (k: number, cost: string) => `${n(k, 'guest')} would be turned away, costing ${cost}.`,
  allFilled: 'Every room would be filled, at no cost.',
  sameCost: 'Not overbooking would cost the same.',
  otherCost: (cost: string) => `Not overbooking would cost ${cost}.`,
  howMany: 'How many bookings will fall through?',
  chart: (mean: number, extra: number) => `Most likely around ${mean} lost bookings. ${extra} extra rooms suggested.`,
  extra: (k: number) => n(k, 'extra room'),
  happened: (k: number) => `Happened: ${k}`,
  away: 'Guests turned away', covered: 'Covered',
  pick: 'Pick a night', previous: 'Previous night', next: 'Next night',
  bars: 'Bars show the likely range of lost bookings.', dots: 'Dots show what happened.',
  rack: 'Bookings for this night',
  rackFailed: 'The bookings could not be loaded. Pick another night or reload the page.',
  keys: 'One key per booking, riskiest first. Call or confirm the darkest ones before you decide.', crossed: 'Crossed keys fell through.',
  key: (i: number, risk: string, lost: boolean) => `Booking ${i}, ${risk} risk${lost ? ', fell through' : ''}`,
  under1: 'Under 1%', levels: ['Under 3%', '3 to 8%', '8 to 15%', '15 to 30%', 'Over 30%'],
  chance: 'Chance of falling through', bookedOn: 'Booked', ahead: (k: number) => `${n(k, 'day')} ahead`,
  through: 'Through', stay: 'Stay', nights: (k: number) => n(k, 'night'), rate: 'Rate', perNight: (cost: string) => `${cost} a night`,
  requests: 'Special requests', whatHappened: 'What happened', lost: 'Fell through', arrived: 'Guest arrived',
  segments: {
    'Online TA': 'Online travel agent', 'Offline TA/TO': 'Travel agent or tour operator', Complementary: 'Complimentary stay',
    Groups: 'Group booking', Direct: 'Hotel directly', Corporate: 'Corporate', Aviation: 'Airline', Undefined: 'Not recorded',
  } as Record<string, string>,

  loadingReviews: 'Loading reviews',
  reviewsFailed: 'The reviews could not be loaded. Check your connection and reload the page.',
  topics: {} as Record<string, string>,
  mostComplaints: (topic: string) => `${topic} draws the most complaints`,
  reviewsWhy: (k: number) => `What ${k} Indonesian guest reviews say about ten parts of a stay. Select a bar to read the reviews behind it.`,
  byTopic: 'Complaints and praise by topic', complaints: 'Complaints', praise: 'Praise',
  complaintCount: (k: number) => n(k, 'complaint'), praiseCount: (k: number) => `${k} with praise`,
  none: 'No reviews here. Select another bar.',
  words: ['not mentioned', 'complaint', 'praise', 'praise and complaint'],
  mayBeWrong: (word: string) => `The model may be wrong here. The person who labelled this review marked it as ${word}.`,
  tryTitle: 'Try a review in Indonesian', read: 'Read review', reading: 'Reading review',
  readFailed: 'The review could not be read. Try again in a moment.',
  noTopic: 'No topic found. Mention something like the room, staff or breakfast.',

  loadingResults: 'Loading results',
  resultsFailed: 'The results could not be loaded. Check your connection and reload the page.',
  resultsTitle: (saved: string) => `In simulation, it cuts costs by ${saved} a month ahead, and stops helping in the last week`,
  resultsWhy: (k: number) => `Tested on ${k} hotel nights from May to August 2017 that the model never saw. Each night assumes the hotel was full on paper, every extra guest arrives, an empty room costs €100 and turning a guest away costs €250.`,
  costs: 'Average cost per night',
  policies: ['No overbooking', 'Same share every night', 'Past rate with a safety margin', 'Lobi'],
  daysOut: (k: number) => `${n(k, 'day')} before`,
  saves: (mean: string, low: string, high: string) => `Saves ${mean} a night, likely between ${low} and ${high}.`,
  noSaving: 'No reliable saving.',
  predicting: 'Predicting lost bookings', method: 'Method', calibration: 'Calibration error', complaintF1: 'Complaint F1',
  models: {} as Record<string, string>,
  coverage: (p: string) => `The nightly range held the real number on ${p} of nights. The target was 80%, so the ranges are a little too wide.`,
  leftOut: 'What I left out',
  leaky: (auc: string) => `Eight columns are filled in after booking, such as deposit type and country. Adding just four of them lifts ROC AUC to ${auc}, but a hotel would not have those values when it has to decide. That score would not survive real use.`,
  readingReviews: 'Reading reviews',
  measured: (k: number, topic: string, few: number, missed: boolean) =>
    `Measured on ${k} reviews kept aside. Some topics have few examples, so their scores can swing: complaints about ${topic === 'Overall' ? 'the stay overall' : topic.toLowerCase()} appear only ${few} times${missed ? ', and the model missed them all' : ''}.`,
  limits: 'Limits',
  limitsText: 'The bookings come from two hotels in Portugal in 2015 to 2017. A hotel elsewhere needs its own history before trusting these numbers.',
};

export type Text = typeof en;

const id: Text = {
  title: 'Lobi: overbooking dan ulasan tamu',
  mainNav: 'Utama', language: 'Bahasa', source: 'Kode sumber',
  pages: { rooms: 'Jual kamar', reviews: 'Ulasan tamu', results: 'Hasil uji' },
  credits: 'Data pemesanan: Antonio, de Almeida dan Nunes (2019), dua hotel nyata di Portugal, kedatangan tahun 2017. Data ulasan: HoASA, Azhar dkk. (2019), ulasan asli hotel di Indonesia.',

  intro: 'Sebagian tamu membatalkan pesanan atau tidak datang, lalu kamarnya kosong. Lobi memperkirakan berapa pesanan yang akan batal pada suatu malam, lalu menyarankan berapa kamar ekstra yang bisa dijual.',
  loadingForecasts: 'Memuat perkiraan',
  forecastsFailed: 'Perkiraan tidak bisa dimuat. Periksa koneksi Anda, lalu muat ulang halaman.',
  night: 'Malam', hotel: 'Hotel', city: 'Hotel kota', resort: 'Resor', daysBefore: 'Hari sebelum kedatangan',
  sellNone: 'Jangan jual kamar ekstra',
  sell: (k) => `Jual ${k} kamar ekstra`,
  why: (booked, range) => `Jika ${booked} kamar yang dipesan sudah memenuhi hotel, kemungkinan ${range} pesanan dibatalkan atau tamunya tidak datang.`,
  range: (low, high) => (low === high ? `${low}` : `${low} sampai ${high}`),
  caution: 'Sedekat ini dengan hari kedatangan, overbooking tidak terbukti menghemat biaya dalam pengujian. Anggap angka ini sebagai batas atas.',
  emptyCost: 'Kerugian per kamar kosong', walkCost: 'Kerugian per tamu yang ditolak',
  show: 'Lihat yang terjadi', hide: 'Sembunyikan yang terjadi',
  fell: (k) => `${k} pesanan batal.`,
  roomsEmpty: (k, cost) => `${k} kamar akan kosong, kerugiannya ${cost}.`,
  guestsAway: (k, cost) => `${k} tamu akan ditolak, kerugiannya ${cost}.`,
  allFilled: 'Semua kamar akan terisi, tanpa kerugian.',
  sameCost: 'Tanpa overbooking, kerugiannya sama.',
  otherCost: (cost) => `Tanpa overbooking, kerugiannya ${cost}.`,
  howMany: 'Berapa pesanan yang akan batal?',
  chart: (mean, extra) => `Kemungkinan terbesar sekitar ${mean} pesanan batal. Disarankan ${extra} kamar ekstra.`,
  extra: (k) => `${k} kamar ekstra`,
  happened: (k) => `Kenyataan: ${k}`,
  away: 'Ada tamu yang ditolak', covered: 'Aman',
  pick: 'Pilih malam', previous: 'Malam sebelumnya', next: 'Malam berikutnya',
  bars: 'Batang menunjukkan kisaran pesanan yang mungkin batal.', dots: 'Titik menunjukkan yang benar-benar terjadi.',
  rack: 'Pesanan untuk malam ini',
  rackFailed: 'Pesanan tidak bisa dimuat. Pilih malam lain atau muat ulang halaman.',
  keys: 'Satu kunci untuk satu pesanan, mulai dari yang paling berisiko. Hubungi tamu dengan kunci paling gelap sebelum memutuskan.', crossed: 'Kunci yang dicoret berarti batal.',
  key: (i, risk, lost) => `Pesanan ${i}, risiko ${risk}${lost ? ', batal' : ''}`,
  under1: 'Di bawah 1%', levels: ['Di bawah 3%', '3 sampai 8%', '8 sampai 15%', '15 sampai 30%', 'Di atas 30%'],
  chance: 'Kemungkinan batal', bookedOn: 'Dipesan', ahead: (k) => (k === 0 ? 'Hari yang sama' : `${k} hari sebelumnya`),
  through: 'Melalui', stay: 'Menginap', nights: (k) => `${k} malam`, rate: 'Tarif', perNight: (cost) => `${cost} per malam`,
  requests: 'Permintaan khusus', whatHappened: 'Yang terjadi', lost: 'Batal', arrived: 'Tamu datang',
  segments: {
    'Online TA': 'Agen travel online', 'Offline TA/TO': 'Agen travel atau operator tur', Complementary: 'Menginap gratis',
    Groups: 'Pesanan rombongan', Direct: 'Langsung ke hotel', Corporate: 'Perusahaan', Aviation: 'Maskapai', Undefined: 'Tidak tercatat',
  },

  loadingReviews: 'Memuat ulasan',
  reviewsFailed: 'Ulasan tidak bisa dimuat. Periksa koneksi Anda, lalu muat ulang halaman.',
  topics: {
    'Air conditioning': 'AC', 'Hot water': 'Air panas', Smell: 'Bau', Overall: 'Kesan umum', Cleanliness: 'Kebersihan',
    'Bed and linen': 'Kasur dan linen', Service: 'Pelayanan', Breakfast: 'Sarapan', TV: 'TV', 'Wi-Fi': 'Wi-Fi',
  },
  mostComplaints: (topic) => `${topic} paling banyak dikeluhkan`,
  reviewsWhy: (k) => `Isi ${k} ulasan tamu tentang sepuluh hal selama menginap. Pilih batang untuk membaca ulasannya.`,
  byTopic: 'Keluhan dan pujian per topik', complaints: 'Keluhan', praise: 'Pujian',
  complaintCount: (k) => `${k} keluhan`, praiseCount: (k) => `${k} pujian`,
  none: 'Tidak ada ulasan di sini. Pilih batang lain.',
  words: ['tidak disebut', 'keluhan', 'pujian', 'pujian dan keluhan'],
  mayBeWrong: (word) => `Model mungkin salah di sini. Orang yang melabeli ulasan ini menandainya sebagai ${word}.`,
  tryTitle: 'Coba tulis ulasan', read: 'Baca ulasan', reading: 'Membaca ulasan',
  readFailed: 'Ulasan tidak bisa dibaca. Coba lagi sebentar lagi.',
  noTopic: 'Tidak ada topik yang ditemukan. Sebutkan misalnya kamar, staf, atau sarapan.',

  loadingResults: 'Memuat hasil',
  resultsFailed: 'Hasil tidak bisa dimuat. Periksa koneksi Anda, lalu muat ulang halaman.',
  resultsTitle: (saved) => `Dalam simulasi, hemat ${saved} sebulan sebelumnya, tidak lagi di minggu terakhir`,
  resultsWhy: (k) => `Diuji pada ${k} malam hotel dari Mei sampai Agustus 2017 yang belum pernah dilihat model. Setiap malam dianggap penuh di atas kertas, semua tamu ekstra datang, kamar kosong merugikan €100, dan menolak tamu merugikan €250.`,
  costs: 'Rata-rata kerugian per malam',
  policies: ['Tanpa overbooking', 'Porsi sama setiap malam', 'Rata-rata historis dengan batas aman', 'Lobi'],
  daysOut: (k) => `${k} hari sebelumnya`,
  saves: (mean, low, high) => `Hemat ${mean} per malam, kemungkinan antara ${low} dan ${high}.`,
  noSaving: 'Penghematan tidak terbukti.',
  predicting: 'Memperkirakan pesanan batal', method: 'Metode', calibration: 'Galat kalibrasi', complaintF1: 'F1 keluhan',
  models: {
    'Past rate by segment': 'Rata-rata historis per segmen', 'Logistic regression': 'Regresi logistik',
    'Gradient boosting, calibrated': 'Gradient boosting, dikalibrasi', 'TF-IDF with logistic regression': 'TF-IDF dengan regresi logistik',
    'IndoBERT, fine-tuned': 'IndoBERT, dilatih ulang',
  },
  coverage: (p) => `Angka sebenarnya masuk dalam kisaran pada ${p} malam. Targetnya 80%, jadi kisarannya sedikit terlalu lebar.`,
  leftOut: 'Data yang sengaja tidak dipakai',
  leaky: (auc) => `Delapan kolom baru terisi setelah pemesanan, misalnya jenis deposit dan negara asal. Menambahkan empat saja menaikkan ROC AUC menjadi ${auc}, tetapi hotel belum punya data itu saat harus memutuskan. Skor itu tidak akan bertahan dalam pemakaian nyata.`,
  readingReviews: 'Membaca ulasan',
  measured: (k, topic, few, missed) =>
    `Diukur pada ${k} ulasan yang disisihkan. Beberapa topik hanya punya sedikit contoh, jadi skornya mudah berubah: keluhan tentang ${topic === 'Overall' ? 'kesan umum' : (id.topics[topic] ?? topic)} hanya muncul ${few} kali${missed ? ', dan semuanya terlewat oleh model' : ''}.`,
  limits: 'Batasan',
  limitsText: 'Data pemesanan berasal dari dua hotel di Portugal tahun 2015 sampai 2017. Hotel lain perlu memakai riwayatnya sendiri sebelum memercayai angka ini.',
};

export const TEXT: Record<Lang, Text> = { id, en };

/** A link such as ?lang=en wins, then the visitor's last choice, then Indonesian. */
export function pickLang(search: string, saved: string | null): Lang {
  const asked = new URLSearchParams(search).get('lang');
  return [asked, saved].find((v): v is Lang => v === 'id' || v === 'en') ?? 'id';
}

export const LangContext = createContext<Lang>('id');
export function useText() {
  const lang = useContext(LangContext);
  const locale = LOCALE[lang];
  return {
    t: TEXT[lang], locale,
    euro: (v: number) => `€${Math.round(v).toLocaleString(locale)}`,
    decimal: (v: number) => v.toLocaleString(locale, { minimumFractionDigits: 3, maximumFractionDigits: 3 }),
  };
}
