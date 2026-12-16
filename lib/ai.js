import { generateText } from "ai";
import { google } from "@ai-sdk/google";

// Penyedia AI dipilih otomatis:
// - Ada GOOGLE_GENERATIVE_AI_API_KEY → Gemini langsung (ada kuota gratis, tanpa kartu).
// - Tidak ada → Vercel AI Gateway (MOM_MODEL, default Claude Sonnet).
const USE_GEMINI = !!process.env.GOOGLE_GENERATIVE_AI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-flash-latest";
const GEMINI_FALLBACK = process.env.GEMINI_FALLBACK_MODEL || "gemini-flash-lite-latest";
export const MODEL = USE_GEMINI ? `google/${GEMINI_MODEL}` : process.env.MOM_MODEL || "anthropic/claude-sonnet-5.5";
const model = () => (USE_GEMINI ? google(GEMINI_MODEL) : MODEL);

/** Pesan error yang lebih mudah dipahami pengguna. */
function friendlyError(err) {
  const msg = String(err?.message || err);
  const status = err?.statusCode ?? err?.lastError?.statusCode;
  if (/high demand|overloaded|UNAVAILABLE/i.test(msg)) return new Error("Layanan AI sedang ramai. Tunggu sebentar, lalu klik Coba lagi.");
  if (status === 429 || /quota|rate limit|RESOURCE_EXHAUSTED/i.test(msg))
    return new Error("Kuota AI gratis sedang habis. Tunggu sebentar (atau coba lagi besok), lalu klik Coba lagi.");
  if (!USE_GEMINI && (status === 401 || status === 403 || /credit card|AI_GATEWAY_API_KEY|Unauthenticated/i.test(msg)))
    return new Error("AI belum disiapkan. Tambahkan GOOGLE_GENERATIVE_AI_API_KEY (gratis dari Google AI Studio) di pengaturan Vercel.");
  if (USE_GEMINI && (status === 400 || status === 401 || status === 403 || /API key not valid|PERMISSION_DENIED/i.test(msg)) && /key|permission|denied|unauth/i.test(msg + status))
    return new Error("Kunci API Gemini tidak valid. Periksa GOOGLE_GENERATIVE_AI_API_KEY di pengaturan Vercel.");
  return err;
}

const LANG = {
  id: "Bahasa Indonesia baku (sesuai KBBI dan PUEBI/EYD)",
  en: "formal, concise business English",
  auto: "bahasa yang sama dengan template (jika template berbahasa Indonesia, gunakan Bahasa Indonesia baku sesuai PUEBI/EYD)",
};

// Gaya penulisan yang bisa dipilih pengguna.
const STYLE = {
  baku: "BAKU — formal dan lugas sesuai PUEBI/EYD. Semua poin catatan dicatat; tiap butir satu kalimat efektif (± 8–20 kata). Tanpa singkatan tidak resmi.",
  ringkas: "RINGKAS — dokumen harus jelas lebih pendek daripada gaya baku. Tiap butir paling banyak ± 12 kata, gaya catatan padat (boleh tanpa subjek, mis. \"Bug alur akhir masih ada.\"). Gabungkan poin sejenis menjadi satu butir, buang pengulangan, basa-basi, dan penjelasan latar. Jangan pakai paragraf uraian. TETAP pertahankan setiap keputusan, status, angka, nama, tanggal, dan tindak lanjut.",
  lengkap: "LENGKAP — dokumen harus jelas lebih rinci daripada gaya baku. Tulis setiap poin catatan, jangan menggabungkan atau meringkas. Tiap butir boleh 1–3 kalimat yang menjelaskan konteks, alasan, dan akibatnya bila ada di catatan; rincian tambahan ditulis sebagai sub-butir (o). Boleh memakai paragraf uraian singkat di bawah subtopik. Jangan menambah fakta yang tidak ada di catatan.",
  semiformal: "SEMI-FORMAL — gaya notulen kerja yang rapi dan enak dibaca: kalimat lengkap dan jelas, luwes, tidak kaku. Catatan yang ditulis asal-asalan/singkat diubah menjadi kalimat yang JELAS maksudnya (siapa, melakukan apa, kenapa, sampai kapan), tanpa menambah fakta. Ciri-cirinya: " +
    "(1) SIAPA melakukan APA ditulis eksplisit: \"[Pihak] diminta …\", \"[Pihak] akan …\", \"[Pihak] diharapkan …\", \"[Pihak] akan membantu mengecek …\", \"Tim Finance akan melakukan pengecekan ulang …\"; kewajiban umum: \"Perlu dipastikan …\", \"… harus dipastikan …\". " +
    "(2) Hubungan sebab-akibat dan konteks dibuat jelas dengan penghubung yang wajar: \"Secara umum sudah sesuai, namun …\", \"Dari sisi admin, …\", \"Ke depan, …\", \"Apabila …, …\", \"…, sehingga …\", \"…, karena …\", \"…, padahal …\", \"…, termasuk …\", \"…, sedangkan …\". JANGAN memakai pola \"…, sehingga [Pihak] diminta …\": permintaan kepada suatu pihak selalu kalimat baru (\"… perlu disatukan. Vendor diminta mengecek kembali datanya.\"). " +
    "(3) Istilah, syarat, atau contoh diperjelas dalam kurung: \"(belum lulus)\", \"(sisi admin)\", \"(contoh: B12 dan B-12)\", \"(misalnya 10 anggota login, lalu dicek …)\". Angka dan tenggat ditulis tegas: \"sebanyak 120 dari sekitar 500 data\", \"paling lambat 17 Desember 2026 pagi\". " +
    "(4) Istilah kerja/teknis tetap apa adanya (bug, dashboard, flow, export, sign off, UAT, cleansing, update, role, user, PIC); kata kerja sehari-hari kantor boleh: dicek, mengecek ulang, dikirimkan, di-update; imbuhan dengan tanda hubung (di-sign off). " +
    "(5) Status (bila catatan menyebut status) ditulis \"**Status:** sudah dapat di-sign off dengan catatan, karena …\"; hal yang ditunda ditulis \"… dijadikan catatan untuk ditambahkan setelah go-live.\"; penanggung jawab dalam kalimat ditulis \"(PIC: Pak Andi)\". " +
    "(6) Satu butir = satu poin utuh, 1–2 kalimat. Rincian/ketentuan ditulis sebagai butir pengantar berakhiran titik dua (mis. \"Ketentuan yang seharusnya:\") lalu SETIAP ketentuan menjadi sub-butir (o). " +
    "(7) Judul topik berupa frasa benda yang deskriptif (2–6 kata, mis. \"Migrasi Data Ujian\", \"Persiapan Go-Live\"). Bila satu topik hanya membahas satu hal, butir langsung di bawah topik (tanpa subtopik); subtopik (a., b.) dipakai bila topik berisi beberapa modul/bagian berbeda. Setiap bagian/judul di catatan menjadi topik SENDIRI, urutannya sama; jangan menggabungkan dua bagian menjadi satu topik (mis. \"Penyetaraan dan Iuran\"). " +
    "(8) Tindak lanjut di tabel: SETIAP permintaan/rencana di pembahasan (\"diminta\", \"akan\", \"perlu\", \"harus\") menjadi satu baris; kalimat diawali kata kerja (Mengirimkan, Mengecek ulang, Memastikan, Menyiapkan, Menginformasikan), rincian/tenggat dalam kurung; PIC ditulis PERSIS seperti catatan menyebut pelakunya: catatan \"vendor kirim …\" → PIC \"Vendor\" (jangan ditambah nama orang); catatan \"pak andi cek …\" → \"Pak Andi\" (boleh ditambah pihaknya: \"Pak Andi (Internal)\"). Keterangan keadaan tidak masuk tabel. " +
    "(9) Ejaan benar, tanpa singkatan chat (sdh, yg, liat, ga, dmn) atau bahasa gaul, dan tanpa kata yang terlalu kaku (\"dengan ini\", \"adapun\", \"bahwasanya\"). Pakai kata sederhana yang dipakai di catatan; jangan menambah istilah gaya/serapan yang tidak ada di catatan (baseline, pascamigrasi, rekonsiliasi, standarisasi, optimalisasi), jangan menulis \"disepakati\"/\"telah diverifikasi\" bila catatan tidak menyebut kesepakatan/verifikasi, dan jangan menambah tahun pada bulan yang ditulis tanpa tahun (\"data anggota bulan Agustus\"). " +
    "Contoh mentah → rapi: \"data ujian yg kemigrasi baru 120an dr 500, bbrp nilai kosong krn dibawah 70\" → \"Total data ujian yang termigrasi sebanyak 120 dari sekitar 500 data. Beberapa nilai kosong karena nilainya di bawah 70 (belum lulus).\" · " +
    "\"vendor kirim semua data migrasi via wa max tgl 17 pagi buat dicek\" → \"Seluruh data migrasi akan dikirimkan vendor melalui WhatsApp untuk dicek kembali, paling lambat 17 Desember 2026 pagi.\" · " +
    "\"laporan masuk menu rekap (admin)\" → \"Data laporan masuk ke menu Rekap (sisi admin).\" (keterangan keadaan, BUKAN \"akan dimasukkan\" dan bukan tugas) · \"lms ok tp bug di flow akhir\" → \"Secara umum LMS sudah sesuai, namun masih terdapat bug pada flow akhir.\" · " +
    "\"export excel blm ada, vendor siapin\" → \"Ke depan, sistem perlu menyediakan tombol export Excel. Vendor diminta menyiapkan fitur agar seluruh data dapat diunduh dalam format Excel.\"",
  english: "ENGLISH — write the WHOLE document in formal business English: section headings, labels (e.g. \"Date\", \"Time\", \"Participants\", \"Venue\"), topic titles, table headers, status words (\"Status:\", \"No decision yet.\"), notes, and dates (e.g. \"Tuesday, 8 December 2026\"). Keep the meeting title specific (translate the actual meeting topic, e.g. \"GO-LIVE READINESS COORDINATION MEETING\", never a generic \"MEETING MINUTES\"). Translate the template's fixed headings too, but keep organisation names, product names, and people's names (with their honorifics such as Pak/Bu) exactly as written.",
};

// Panduan bahasa yang dipakai semua dokumen (Indonesia).
const EDITING = `
Cara merapikan bahasa (wajib, ini inti pekerjaan Anda):
- Tulis ulang, jangan sekadar menyalin. Setiap poin menjadi kalimat lengkap dan efektif (ada subjek dan predikat), satu gagasan per kalimat, panjang wajar (±15–25 kata).
- Ganti kata tidak baku, singkatan obrolan, dan bahasa gaul: udh/udah → sudah, blm → belum, krn/karna → karena, dgn → dengan, yg → yang, tdk/gak/ga → tidak, bgt → sangat, acc → menyetujui, cek → memeriksa, fix → memperbaiki/menetapkan, follow up → menindaklanjuti, deadline → tenggat, meeting → rapat, max → paling lambat, dll.
- Pakai kata kerja laporan yang tepat dan bervariasi sesuai maksud pembicara: menyampaikan, melaporkan, menjelaskan, mengusulkan, menanyakan, menanggapi, meminta, menegaskan, menyetujui, menolak, menyepakati.
- NAMA ORANG DITULIS PERSIS seperti di catatan/DATA ISIAN, termasuk sapaannya: "Pak Hendra" tetap "Pak Hendra", "Bu Rina" tetap "Bu Rina", "Mas Joko" tetap "Mas Joko"; nama tanpa sapaan tetap tanpa sapaan. JANGAN mengubah "Pak" menjadi "Bapak" atau "Bu" menjadi "Ibu", jangan menambah atau membuang sapaan/gelar, dan jangan mengubah ejaan nama. Yang boleh hanya memperbaiki huruf kapital (mis. "pak hendra" → "Pak Hendra"). Jabatan boleh ditambahkan dalam kurung bila disebut di catatan.
- PIC/penanggung jawab ditulis sesuai catatan: bila catatan hanya menyebut pihak (mis. "nusa", "vendor"), tulis pihaknya saja; JANGAN menebak atau menambahkan nama orang yang tidak disebut untuk tugas itu.
- Angka & satuan: "Rp350.000.000" atau "sekitar Rp350 juta" (ikuti ketelitian catatan), persen "68%", tanggal lengkap "Senin, 7 Desember 2026", jam "14.00 WIB". Cocokkan nama hari dengan tanggal; jika tahun tidak disebut, pakai tahun yang paling masuk akal dari tanggal hari ini.
- Istilah teknis/bisnis yang dipakai di catatan TETAP dipakai, jangan diterjemahkan paksa: bug, sign off, go live, dashboard (bukan "dasbor"), login (bukan "masuk"), preview, upload, export, CMS, LMS, UAT, vendor, meeting, PIC, deadline (boleh "tenggat"), dsb. Jangan membuat padanan baru yang jarang dipakai (mis. "prapandang", "kutu"). Bentuk berimbuhan ditulis dengan tanda hubung: di-sign off, di-upload, di-export.
- Kalimat ringkas dan netral: tanpa basa-basi, tanpa kata penguat yang tidak ada di catatan (intensif, mendalam, secara komprehensif, sangat penting), tanpa opini.
- Bila singkatan nama instansi di catatan cocok dengan nama lengkap di kop/header template atau DATA ISIAN (mis. kop bertuliskan "PT Maju Jaya Sentosa" dan catatan menulis "PT MJS"); jika nama lengkapnya tidak ada di template/data, biarkan singkatannya, tulis nama lengkapnya.
- JANGAN mengarang. Tidak ada keputusan, alasan, tanggal, angka, jabatan, atau tindak lanjut yang tidak tertulis/tersirat jelas di catatan. Keputusan hanya ditulis bila catatan memuat keputusan/kesepakatan/persetujuan yang jelas. Topik yang hanya berisi laporan/informasi TIDAK diberi keputusan karangan: tulis "Belum ada keputusan." atau "Dicatat sebagai informasi." sesuai isi catatan. Jangan menambah tugas/pemantauan yang tidak disebut. Jika PIC tidak disebut, isi "-".
- Pembahasan ditulis sebagai uraian (paragraf), bukan salinan catatan. Jika template juga punya butir (•) di bawah uraian, butir berisi poin TAMBAHAN/rincian, bukan pengulangan kalimat uraian; bila tidak ada yang perlu dirinci, jangan buat butir. Keputusan dan tindak lanjut ditulis singkat, diawali kata kerja (mis. "Mengirimkan jadwal revisi …").
- Bedakan KETERANGAN dan RENCANA: catatan yang menggambarkan keadaan sistem/data (mis. "data X masuk menu Y", "status A bisa diakses di menu B") ditulis sebagai keterangan ("Data X masuk ke menu Y."), BUKAN rencana ("akan dimasukkan") dan BUKAN tindak lanjut.
- Satu kalimat satu maksud: permintaan kepada pihak tertentu ditulis sebagai kalimat tersendiri ("Ke depan, sistem perlu menyediakan tombol export. Vendor diminta menyiapkan fiturnya."), jangan dipaksa disambung dengan "sehingga".
- Tabel tindak lanjut memuat SEMUA permintaan, rencana, dan tugas yang disebut di pembahasan (bukan hanya yang ditulis di bagian "action" catatan), satu baris per tugas, dengan PIC dan tenggat bila disebut.
- Imbuhan sesuai KBBI: mengoordinasikan (bukan mengkoordinasikan), memproses, mengonfirmasi, menyosialisasikan, memperhatikan; "di" kata depan dipisah (di ruang), "di-" imbuhan disambung (dibahas).
- Kota/tempat penandatanganan hanya diisi bila diketahui dari data, template, atau instruksi; jika tidak, tulis tanggalnya saja (tanpa "-," di depan) dan sebutkan di "notes".
- Periksa ulang sebelum selesai: tidak ada typo, tidak ada kata tidak baku, huruf kapital nama orang/instansi/jabatan benar, tanda baca dan spasi benar, tidak ada kalimat yang menggantung.

Contoh (gaya baku):
Mentah : "budget: rina blg ada tambahan biaya ~350jt utk percepatan, hendra blm acc, minta rincian dulu"
Rapi   : "Rina (Finance) menyampaikan adanya kebutuhan biaya tambahan sekitar Rp350 juta untuk percepatan pekerjaan. Hendra belum menyetujui usulan tersebut dan meminta rincian biaya terlebih dahulu."
(Nama ditulis tanpa sapaan karena di catatan juga tanpa sapaan. Bila catatan menulis "pak hendra", hasilnya "Pak Hendra".)
Keputusan yang benar untuk contoh itu: "Usulan biaya tambahan belum disetujui; menunggu rincian biaya." (bukan keputusan karangan).`;

const ROLE = {
  mom: `Anda adalah sekretaris eksekutif profesional yang menyusun Minutes of Meeting (MoM / notulen rapat) siap kirim ke pimpinan.

Tugas: tulis ulang CATATAN MENTAH ke dalam struktur TEMPLATE, dengan bahasa yang rapi.

Aturan isi:
- Semua nama, angka, tanggal, keputusan berasal dari catatan mentah atau DATA ISIAN.
- Kelompokkan pembahasan per agenda/topik; pisahkan keputusan dan tindak lanjut (action item) beserta PIC dan tenggat bila disebut.
- Kolom/isian template yang datanya tidak ada: isi "-" dan sebutkan di "notes".

Peserta rapat (penting):
- Kelompokkan peserta menjadi INTERNAL (organisasi penyelenggara/kantor sendiri) dan EKSTERNAL (tamu dari instansi lain), masing-masing dengan NAMA INSTANSINYA. Bila ada beberapa pihak eksternal, pisahkan per instansi.
- Ambil pengelompokan dari DATA ISIAN; jika tidak ada, simpulkan dari catatan (mis. "dr PT X: …", "tim kami", "dari vendor"). INTERNAL = organisasi pemilik sistem/proyek/acara yang dibahas (biasanya yang disebut di risalah/judul, mis. "aplikasi PT A" → PT A internal). Vendor, kontraktor, konsultan, dan mitra selalu EKSTERNAL. Urutan penyebutan di catatan TIDAK menentukan siapa internal. Jika benar-benar tidak bisa ditentukan, tulis tanpa kelompok dan sebutkan di "notes".
- Bentuk penulisan mengikuti template:
  • tabel peserta yang punya baris grup (1 sel) → baris grup "Internal – PT A", lalu baris nama; lalu "Eksternal – PT B", dst. Nomor urut berlanjut.
  • tabel peserta biasa tanpa baris grup, tetapi ada kolom instansi → isi kolom itu; jika tidak ada kolomnya, tulis "Nama (Instansi)".
  • BARIS-LABEL paragraf (mis. "Peserta⇥: …") → satu blok dengan judul kelompok tebal dan nama bernomor per baris (lihat aturan BARIS-LABEL).
  • tabel label-isi (mis. "Peserta | …") → pecah menjadi baris per kelompok, mis. label "Peserta Internal (PT A)" isi "Nama1, Nama2" dan label "Peserta Eksternal (PT B)" isi "Nama3"; atau dalam satu sel dengan baris baru: "Internal (PT A): Nama1, Nama2⏎Eksternal (PT B): Nama3".
  • bila template tidak punya tempat peserta sama sekali, tambahkan setelah identitas rapat memakai blok label/paragraf yang paling cocok.
- Sertakan jabatan/peran bila disebut di catatan.`,
  surat: `Anda adalah sekretaris profesional yang menyusun surat resmi sesuai tata naskah dinas Indonesia.

Tugas: susun surat lengkap dari DATA ISIAN dan POIN ISI ke dalam struktur TEMPLATE.

Aturan isi:
- Nomor, tanggal, tempat, nama, dan angka hanya dari data pengguna.
- Gunakan salam pembuka, paragraf pembuka, isi, dan penutup yang lazim untuk JENIS SURAT yang diminta.
- Rincian acara (hari/tanggal, waktu, tempat, agenda) ditulis sebagai daftar label-isi bila template menyediakannya.
- Isian yang datanya tidak ada: isi "-" dan sebutkan di "notes".`,
};

const FORMAT_RULES = `
- Teks contoh di template adalah CONTOH format saja, ganti dengan isi sebenarnya.

Aturan format (sangat penting, hasil harus terlihat SAMA dengan template):
TEMPLATE diberikan sebagai daftar blok bernomor [id]. P = paragraf, TABLE = tabel. "⇥" berarti karakter tab, "⏎" baris baru.
Hasil Anda adalah daftar blok, masing-masing meniru format salah satu blok template lewat "like": id.
- Pertahankan URUTAN bagian template dari atas ke bawah. Judul, judul bagian (mis. "A. AGENDA RAPAT"), label tetap, dan tanda tangan tetap ada dengan penulisan yang sama (huruf kapital, penomoran, tanda baca); hanya isinya yang diganti. Jangan menambah bagian baru kecuali memang perlu, dan jangan mengganti judul dokumen dengan istilah lain.
- Blok "spasi-kosong" adalah jarak antarbagian: sertakan di posisi yang sama.
- Blok berlabel HAS-IMAGE (logo/gambar) → tulis {"like": id, "keep": true}.
- Paragraf isi, butir daftar (list-item), dan subjudul boleh diulang sebanyak yang dibutuhkan (pakai "like" yang sama). Satu blok = satu paragraf / satu butir. Pilih "like" dari blok yang PERANNYA sama (judul bagian ← judul bagian, subjudul topik ← subjudul topik, isi ← paragraf isi).
- Blok LABEL-TEBAL+ISI (mis. "**Keputusan:** isi") → tulis label persis dengan **…** lalu isinya, mis. "**Keputusan:** Usulan belum disetujui."
- BARIS-LABEL (mis. "Tanggal⇥: ..."): tulis "Label\\t: isi" (titik dua dan tab dirapikan otomatis, jangan tambah spasi/tab sendiri). Satu label = satu blok. Isi yang lebih dari satu baris (mis. peserta) tetap di blok yang sama, dipisah "\\n"; judul kelompok ditebalkan, nama bernomor. Contoh: "Peserta\\t: **Internal (PT A):**\\n1. Pak Budi\\n2. Sinta\\n**Eksternal (PT B):**\\n1. Bu Rina". Label template yang datanya tidak ada (mis. Tanggal yang sudah ditulis di bawah judul) boleh dihapus.
- Judul dokumen: lanjutkan kata tetap di judul template tanpa mengulang sinonimnya (template "MEETING " → "MEETING MIGRASI DATA", BUKAN "MEETING RAPAT MIGRASI DATA"); judul ringkas (± 3–8 kata) dan boleh dipecah menjadi beberapa baris dengan "\\n" dalam satu blok judul. Bila ada blok KIT "Subjudul / tanggal di bawah judul", tulis hari dan tanggal rapat di situ dengan huruf kapital (mis. "RABU, 16 DESEMBER 2026"), dan label Tanggal di informasi rapat boleh dihapus.
- Isi HASIL RAPAT/PEMBAHASAN disusun bertingkat, BUKAN paragraf panjang: topik utama (mis. fase/agenda) → subtopik singkat (1–5 kata, mis. "Website") → butir-butir isi, satu butir = satu poin/kalimat dari catatan; rincian/syarat di bawah butir menjadi sub-butir. Panjang tiap butir, banyaknya butir, dan perlu-tidaknya paragraf uraian MENGIKUTI Gaya penulisan yang dipilih pengguna (ringkas = padat dan sedikit; lengkap = rinci dengan sub-butir). Status/keputusan per subtopik ditulis sebagai butir terakhir dengan label tebal, mis. "**Status:** dapat di-sign off dengan catatan."
  Contoh — catatan: "website - tabel dimasukin ke modul sanggahan, dikerjain pas masa garansi. masih ada bug. status: bisa sign off dgn catatan" →
  {"like": <KIT a.>, "text": "Website"}, {"like": <KIT •>, "text": "Tabel akan dimasukkan ke modul sanggahan dan dikerjakan pada masa garansi."}, {"like": <KIT •>, "text": "Masih terdapat beberapa bug yang perlu dicek kembali."}, {"like": <KIT •>, "text": "**Status:** dapat di-sign off dengan catatan."}
- Baris/blok kosong template cukup dipakai sekali sebagai jarak antarbagian; jangan menyalin deretan baris kosong.
- SETIAP topik dan subtopik WAJIB langsung diikuti isinya (subtopik, butir, atau paragraf). Jangan pernah menulis deretan judul topik tanpa isi; masukkan SEMUA poin dari catatan ke topik yang sesuai, sampai topik terakhir. Jangan menulis nomor manual ("3.", "a.") di teks blok bernomor otomatis.
- BLOK TAMBAHAN (KIT) dipakai bila template belum punya contoh struktur yang dibutuhkan (bagian kosong seperti HASIL RAPAT yang hanya berisi baris kosong). Susunan yang rapi: topik bernomor (KIT 1.) → subtopik (KIT a.) → butir (KIT •) → sub-butir (KIT o); paragraf uraian memakai KIT paragraf. Tindak lanjut: topik bernomor "Tindak Lanjut (Action Items)" lalu tabel KIT. Bila template sudah punya contohnya sendiri, pakai blok template.
- Blok list-item dinomori/diberi bullet otomatis: JANGAN tulis "1.", "a.", "•", "o", atau "-" di awal teksnya.
- Tabel: {"like": id, "headerRows": n, "rows": [[...],[...]]}. Jumlah kolom SAMA dengan tabel template.
  • TABLE DATA: sertakan baris header persis seperti template; headerRows = nilai di template.
  • TABLE LABEL-ISI: headerRows 0; kolom label memakai label template yang sama dengan urutan yang sama (boleh menambah baris label bila perlu, mis. memecah peserta internal/eksternal); kolom isi diganti data.
  • Baris grup (1 sel) ditulis sebagai baris berisi 1 sel saja, mis. ["Internal – PT A"].
  • TABLE FORMULIR (seluruh dokumen/bagian berbentuk satu tabel dengan sel gabungan): tabelnya tetap SATU blok {"like": idTabel, "rows": [...]}, dan SETIAP baris di dalam "rows" ditulis {"like": nomorBaris, "cells": [...]}. Contoh: {"like": 0, "rows": [{"like": 0, "cells": ["NOTULA RAPAT"]}, {"like": 6, "cells": ["1", "Pak Budi", "Staf", "PT A"]}, {"like": 6, "cells": ["2", "Sinta", "Staf", "PT B"]}]}. Jumlah sel SAMA dengan baris template yang ditiru. Urutan baris mengikuti template; baris judul bagian (mis. "DAFTAR HADIR") dipertahankan teksnya; baris data (peserta, tindak lanjut) diulang dengan "like" baris contoh datanya. Sel berisi beberapa paragraf: pisahkan dengan "\n", subjudul ditulis **tebal**, butir diawali "• ".
  • TABLE TANDA-TANGAN: pertahankan teks seperti "Dibuat oleh," dan isi nama orangnya bila diketahui (mis. "( Sari )"); baris kosong tetap kosong.
- Penomoran manual (mis. "1.") ditulis di teks hanya jika template juga menuliskannya di teks. Butir list-item TIDAK diberi nomor/bullet manual.
- Gunakan **tebal** hanya untuk bagian yang di template memang ditebalkan sebagian (mis. label).
- Blok contoh yang tidak relevan boleh dihapus.

Keluarkan HANYA JSON valid, tanpa penjelasan, dengan bentuk:
{"title": "judul singkat dokumen untuk nama file", "blocks": [ ... ], "notes": ["catatan singkat untuk pengguna: data yang kosong, asumsi, hal yang perlu dicek"]}`;

// ---------- sapaan nama: kembalikan persis seperti yang ditulis pengguna ----------
const HON_SRC = /\b(pak|bu|bpk|bapak|ibu|mas|mbak|mba|bang|kak|sdr|sdri)\.?\s+([A-Za-z][a-z'-]+)/gi;
const NOT_NAME = new Set(["kota", "negara", "pertiwi", "rumah", "jari", "dan", "atau", "yang", "dari", "ke", "di"]);
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
const CANON = { bpk: "Bpk.", sdr: "Sdr.", sdri: "Sdri.", mba: "Mba" };

export function honorFixer(sourceText) {
  const src = String(sourceText || "");
  const lower = src.toLowerCase();
  const byName = new Map();
  for (const m of src.matchAll(HON_SRC)) {
    const name = m[2].toLowerCase();
    if (NOT_NAME.has(name) || byName.has(name)) continue;
    const h = m[1].toLowerCase();
    byName.set(name, CANON[h] || cap(h));
  }
  const re = /\b(Bapak|Ibu|Pak|Bu|Bpk\.?|Sdr\.?|Sdri\.?|Saudara|Saudari|Mas|Mbak)\s+([A-Z][a-z'-]+)/g;
  return (text) => String(text).replace(re, (all, h, name) => {
    const key = name.toLowerCase();
    if (NOT_NAME.has(key)) return all;
    const want = byName.get(key);
    if (want) return `${want} ${name}`;
    // nama ada di catatan tanpa sapaan → jangan ditambah sapaan
    if (new RegExp(`\\b${key}\\b`).test(lower)) return name;
    return all;
  });
}

// nama hari harus cocok dengan tanggalnya (AI kadang salah hitung)
const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const BULAN = ["januari", "februari", "maret", "april", "mei", "juni", "juli", "agustus", "september", "oktober", "november", "desember"];
export function fixWeekdays(text) {
  return String(text).replace(/\b(Senin|Selasa|Rabu|Kamis|Jumat|Jum'at|Sabtu|Minggu)(,?\s+)(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})\b/g, (all, h, sep, d, m, y) => {
    const mi = BULAN.indexOf(m.toLowerCase());
    if (mi < 0) return all;
    const dt = new Date(Date.UTC(+y, mi, +d));
    if (dt.getUTCDate() !== +d) return all;
    return `${HARI[dt.getUTCDay()]}${sep}${d} ${m} ${y}`;
  });
}

const DAY_RE = /^(Senin|Selasa|Rabu|Kamis|Jumat|Jum'at|Sabtu|Minggu|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)$/i;

function mapPlanText(plan, fn) {
  const fix = (v) => (typeof v === "string" ? fn(v) : Array.isArray(v) ? v.map(fix) : v && typeof v === "object" ? mapObj(v) : v);
  const mapObj = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k === "like" ? v : fix(v)]));
  plan.blocks = fix(plan.blocks);
  if (plan.title) plan.title = fn(plan.title);
  return plan;
}

function parseJson(text) {
  const s = text.indexOf("{");
  const e = text.lastIndexOf("}");
  if (s < 0 || e < s) throw new Error("AI tidak mengembalikan hasil yang valid. Coba lagi.");
  return JSON.parse(text.slice(s, e + 1));
}

/** Isian form terstruktur → teks untuk AI (hanya yang terisi). */
function fieldsText(fields) {
  if (!fields || typeof fields !== "object") return "";
  const lines = Object.entries(fields)
    .map(([k, v]) => [k, Array.isArray(v) ? v.filter(Boolean).join(", ") : String(v ?? "").trim()])
    .filter(([, v]) => v)
    .map(([k, v]) => `- ${k}: ${v.slice(0, 2000)}`);
  return lines.length ? lines.join("\n") : "";
}

/**
 * @param {object} a
 * @param {"mom"|"surat"} a.docType
 * @param {string} a.templateDescription  daftar blok template
 * @param {{type:string, buffer?:Buffer, text?:string}} a.templateSource  template asli (PDF dikirim sebagai file)
 * @param {{type:string, buffer?:Buffer, text?:string}} a.raw  catatan mentah / poin isi
 * @param {boolean} a.usingDefault  template pengguna PDF/teks: format dari blok standar
 * @param {boolean} a.builtin  pengguna memakai template bawaan
 * @param {object} a.fields  isian form terstruktur
 */
/** Judul topik/subtopik yang tidak diikuti isi apa pun (AI "kehabisan napas" dan hanya menulis judulnya). */
export function emptyHeadings(plan, levels) {
  if (!levels) return [];
  const bl = (plan.blocks || []).filter((b) => b && typeof b === "object");
  const lv = (b) => levels[b.like];
  const out = [];
  bl.forEach((b, i) => {
    const L = lv(b);
    if (L === undefined || L < 0) return;
    const next = bl[i + 1];
    const nl = next ? lv(next) : -1;
    if (!next || (nl !== undefined && nl <= L)) out.push(String(b.text || "").trim());
  });
  return out;
}

export async function planDocument({ docType = "mom", templateDescription, templateSource, raw, usingDefault, builtin, fields, options = {}, headingLevels }) {
  const content = [];
  const today = new Date().toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta", weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const style = STYLE[options.style] ? options.style : "baku";
  const language = options.language || (style === "english" ? "en" : "id");
  let intro = `Tanggal hari ini: ${today}.\nBahasa hasil: ${LANG[language] || LANG.id}.\nGaya: ${STYLE[style]}\n`;
  if (options.instructions) intro += `Instruksi tambahan pengguna: ${String(options.instructions).slice(0, 2000)}\n`;
  const ft = fieldsText(fields);
  if (ft) intro += `\n=== DATA ISIAN PENGGUNA (fakta, utamakan di atas catatan) ===\n${ft}\n`;
  if (builtin) intro += `\nPengguna memakai TEMPLATE BAWAAN. Ganti "NAMA ORGANISASI" dan alamat di kop dengan data pengguna. ` +
    `Jika nama organisasi tidak diberikan, hapus kedua blok kop tersebut (jangan tulis "-").\n`;

  if (usingDefault) {
    intro += `\nTemplate pengguna berupa ${templateSource.type === "pdf" ? "PDF" : "teks"}, jadi formatnya disusun dari PALET BLOK di bawah. ` +
      `Tiru template pengguna sedekat mungkin: urutan bagian, judul dan subjudul (teks persis), label, perataan (tengah/kiri/kanan), tebal, ` +
      `tabel beserta judul kolomnya (jumlah kolom boleh berbeda dari palet; tulis header persis seperti di template pengguna), dan bentuk tanda tangan. ` +
      `Untuk setiap bagian di template pengguna, pilih blok palet yang tampilannya paling mirip. Teks dalam kurung di palet hanya keterangan, jangan disalin. ` +
      `Jika template pengguna tidak punya kop/judul tertentu, jangan tambahkan.\n`;
    content.push({ type: "text", text: intro + `\n=== PALET BLOK ===\n${templateDescription}\n\n=== TEMPLATE PENGGUNA ===` });
    if (templateSource.type === "pdf") content.push({ type: "file", data: templateSource.buffer, mediaType: "application/pdf" });
    else content.push({ type: "text", text: templateSource.text.slice(0, 60000) });
  } else {
    content.push({ type: "text", text: intro + `\n=== TEMPLATE (blok) ===\n${templateDescription}` });
  }

  content.push({ type: "text", text: docType === "surat" ? "\n=== POIN ISI SURAT ===" : "\n=== CATATAN MENTAH ===" });
  if (raw.type === "pdf") content.push({ type: "file", data: raw.buffer, mediaType: "application/pdf" });
  else content.push({ type: "text", text: raw.text.slice(0, 200000) });
  content.push({ type: "text", text: `\nSekarang keluarkan JSON hasilnya.\nPILIHAN PENGGUNA YANG WAJIB DIIKUTI:\n- Gaya penulisan: ${STYLE[style]}` +
    (options.instructions ? `\n- Instruksi tambahan: ${String(options.instructions).slice(0, 2000)}` : "") +
    (ft ? `\n- Semua isian pada DATA ISIAN PENGGUNA harus muncul di dokumen pada bagian/label yang sesuai, dan menang bila berbeda dengan catatan.` : "") });

  const system = (ROLE[docType] || ROLE.mom) + (language === "en" ? "" : EDITING) + FORMAT_RULES;
  let useFallback = false;
  const ask = async (messages) => {
    const run = (m) => generateText({ model: m, system, messages, maxOutputTokens: 32000 });
    if (!useFallback) {
      try {
        return (await run(model())).text;
      } catch (err) {
        // model utama sedang penuh / kuotanya habis → pakai model cadangan (kuotanya terpisah)
        const st = err?.statusCode ?? err?.lastError?.statusCode;
        const busy = st === 429 || st === 503 || /high demand|overloaded|UNAVAILABLE|quota|RESOURCE_EXHAUSTED|rate limit/i.test(String(err?.message || err));
        if (!(USE_GEMINI && busy)) throw friendlyError(err);
        useFallback = true;
      }
    }
    try { return (await run(google(GEMINI_FALLBACK))).text; } catch (err2) { throw friendlyError(err2); }
  };
  const fixName = honorFixer(`${raw.text || ""}\n${ft}`);
  const keepTerms = (t) => (language === "en" ? t : t.replace(/\b(mem)?pratinjau\b/gi, (w, m) => (m ? "mem-preview" : w[0] === "P" ? "Preview" : "preview")));
  // "Kota, tanggal": kota yang tidak ada di catatan/isian/template/instruksi dibuang (AI kadang mengarang "Jakarta")
  const known = `${raw.text || ""}\n${ft}\n${options.instructions || ""}\n${templateDescription || ""}\n${templateSource?.text || ""}`.toLowerCase();
  const noFakeCity = (t) => t.replace(/^([A-Z][A-Za-z.' -]{2,30}),\s+(\d{1,2}\s+[A-Za-z]+\s+\d{4})$/, (all, city, date) =>
    raw.type === "pdf" || templateSource?.type === "pdf" || known.includes(city.trim().toLowerCase()) || DAY_RE.test(city.trim()) ? all : date);
  const finish = (text) => mapPlanText(parseJson(text), (t) => noFakeCity(keepTerms(fixWeekdays(fixName(t)))));

  const messages = [{ role: "user", content }];
  const first = await ask(messages);
  let plan = finish(first);
  if (!Array.isArray(plan.blocks) || !plan.blocks.length) throw new Error("AI tidak menghasilkan isi dokumen. Coba lagi.");

  // Topik yang hanya berisi judul → minta AI melengkapi sekali lagi.
  const empty = emptyHeadings(plan, headingLevels);
  if (empty.length) {
    try {
      const again = finish(await ask([...messages, { role: "assistant", content: first }, { role: "user", content:
        `Beberapa topik/subtopik hanya berisi judul tanpa isi: ${empty.slice(0, 12).map((t) => `"${t.slice(0, 80)}"`).join(", ")}. ` +
        `Setiap topik WAJIB diikuti isinya (subtopik/butir/paragraf) dari catatan. Ambil semua poin yang relevan dari catatan mentah untuk topik tersebut; ` +
        `jika memang tidak ada poin sama sekali, hapus judul topik itu. Keluarkan ulang JSON LENGKAP untuk seluruh dokumen.` }]));
      if (Array.isArray(again.blocks) && again.blocks.length && emptyHeadings(again, headingLevels).length < empty.length) plan = again;
    } catch { /* tetap pakai hasil pertama */ }
  }
  return plan;
}
