import { generateText } from "ai";
import { google } from "@ai-sdk/google";

// Penyedia AI dipilih otomatis:
// - Ada GOOGLE_GENERATIVE_AI_API_KEY → Gemini langsung (ada kuota gratis, tanpa kartu).
// - Tidak ada → Vercel AI Gateway (MOM_MODEL, default Claude Sonnet).
const USE_GEMINI = !!process.env.GOOGLE_GENERATIVE_AI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-flash-latest";
export const MODEL = USE_GEMINI ? `google/${GEMINI_MODEL}` : process.env.MOM_MODEL || "anthropic/claude-sonnet-5.5";
const model = () => (USE_GEMINI ? google(GEMINI_MODEL) : MODEL);

/** Pesan error yang lebih mudah dipahami pengguna. */
function friendlyError(err) {
  const msg = String(err?.message || err);
  const status = err?.statusCode ?? err?.lastError?.statusCode;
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
  baku: "Baku: formal dan lugas sesuai PUEBI/EYD, kalimat efektif, tanpa singkatan tidak resmi.",
  ringkas: "Ringkas: padatkan setiap poin, buang pengulangan dan basa-basi, tetapi jangan hilangkan keputusan, angka, nama, tanggal, atau tindak lanjut.",
  lengkap: "Lengkap: pertahankan seluruh detail dan konteks pembahasan, hanya perbaiki bahasa, ejaan, dan susunan.",
  semiformal: "Semi-formal: sopan dan luwes, ejaan tetap benar, boleh memakai sapaan seperti Bapak/Ibu, tetapi hindari bahasa gaul.",
  english: "Formal business English: concise, professional, consistent terminology.",
};

const ROLE = {
  mom: `Anda adalah sekretaris profesional yang merapikan Minutes of Meeting (MoM / notulen rapat).

Tugas: tulis ulang CATATAN MENTAH ke dalam struktur TEMPLATE, dengan bahasa yang rapi.

Aturan isi:
- Jangan mengarang fakta. Semua nama, angka, tanggal, keputusan berasal dari catatan mentah atau DATA ISIAN.
- Perbaiki salah ketik, singkatan tidak baku, kapitalisasi nama orang/instansi, dan tanda baca.
- Format tanggal konsisten (contoh: "Selasa, 2 Desember 2026"); jam memakai "09.00 WIB" bila konteksnya Indonesia.
- Kelompokkan pembahasan per agenda/topik; pisahkan keputusan dan tindak lanjut (action item) beserta PIC dan tenggat bila disebut.
- Kolom/isian template yang datanya tidak ada: isi "-" dan sebutkan di "notes".`,
  surat: `Anda adalah sekretaris profesional yang menyusun surat resmi sesuai tata naskah dinas Indonesia.

Tugas: susun surat lengkap dari DATA ISIAN dan POIN ISI ke dalam struktur TEMPLATE.

Aturan isi:
- Jangan mengarang fakta. Nomor, tanggal, tempat, nama, dan angka hanya dari data pengguna.
- Gunakan salam pembuka, paragraf pembuka, isi, dan penutup yang lazim untuk JENIS SURAT yang diminta.
- Rincian acara (hari/tanggal, waktu, tempat, agenda) ditulis sebagai daftar label-isi bila template menyediakannya.
- Perbaiki ejaan dan singkatan; tulis tanggal lengkap (contoh: "Kamis, 18 Desember 2026").
- Isian yang datanya tidak ada: isi "-" dan sebutkan di "notes".`,
};

const FORMAT_RULES = `
- Teks contoh di template adalah CONTOH format saja, ganti dengan isi sebenarnya.

Aturan format (sangat penting):
TEMPLATE diberikan sebagai daftar blok bernomor [id]. P = paragraf, TABLE = tabel. "⇥" berarti karakter tab, "⏎" baris baru.
Hasil Anda adalah daftar blok, masing-masing meniru format salah satu blok template lewat "like": id.
- Ikuti urutan dan bagian-bagian template. Blok judul, label tetap, dan tanda tangan dipertahankan (perbarui isinya bila perlu).
- Blok berlabel HAS-IMAGE (logo/gambar) → tulis {"like": id, "keep": true}.
- Paragraf isi, butir daftar (list-item), dan subjudul boleh diulang sebanyak yang dibutuhkan (pakai "like" yang sama). Satu blok = satu paragraf / satu butir.
- Jika template memakai tab untuk label (mis. "Tanggal⇥: ..."), gunakan "\\t" di posisi yang sama.
- Tabel: {"like": id, "headerRows": n, "rows": [[...],[...]]}. Sertakan baris header. Jumlah kolom SAMA dengan tabel template. headerRows = jumlah baris header di template (0 bila tabel berisi pasangan label-isi tanpa header).
- Penomoran manual (mis. "1.") ditulis di teks hanya jika template juga menuliskannya di teks.
- Gunakan **tebal** hanya untuk bagian yang di template memang ditebalkan sebagian (mis. label).
- Blok contoh yang tidak relevan boleh dihapus.

Keluarkan HANYA JSON valid, tanpa penjelasan, dengan bentuk:
{"title": "judul singkat dokumen untuk nama file", "blocks": [ ... ], "notes": ["catatan singkat untuk pengguna: data yang kosong, asumsi, hal yang perlu dicek"]}`;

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
export async function planDocument({ docType = "mom", templateDescription, templateSource, raw, usingDefault, builtin, fields, options = {} }) {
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
    intro += `\nTemplate pengguna bukan file Word, jadi format diambil dari BLOK FORMAT STANDAR di bawah. ` +
      `Tetapi STRUKTUR, urutan bagian, judul bagian, label, dan kolom tabel harus mengikuti TEMPLATE PENGGUNA ` +
      `(sesuaikan header tabel standar dengan kolom tabel di template pengguna; jumlah kolom boleh berbeda dari blok standar).\n`;
    content.push({ type: "text", text: intro + `\n=== BLOK FORMAT STANDAR ===\n${templateDescription}\n\n=== TEMPLATE PENGGUNA ===` });
    if (templateSource.type === "pdf") content.push({ type: "file", data: templateSource.buffer, mediaType: "application/pdf" });
    else content.push({ type: "text", text: templateSource.text.slice(0, 60000) });
  } else {
    content.push({ type: "text", text: intro + `\n=== TEMPLATE (blok) ===\n${templateDescription}` });
  }

  content.push({ type: "text", text: docType === "surat" ? "\n=== POIN ISI SURAT ===" : "\n=== CATATAN MENTAH ===" });
  if (raw.type === "pdf") content.push({ type: "file", data: raw.buffer, mediaType: "application/pdf" });
  else content.push({ type: "text", text: raw.text.slice(0, 200000) });
  content.push({ type: "text", text: "\nSekarang keluarkan JSON hasilnya." });

  let text;
  try {
    ({ text } = await generateText({
    model: model(),
    system: (ROLE[docType] || ROLE.mom) + FORMAT_RULES,
    messages: [{ role: "user", content }],
    maxOutputTokens: 32000,
    }));
  } catch (err) {
    throw friendlyError(err);
  }
  const plan = parseJson(text);
  if (!Array.isArray(plan.blocks) || !plan.blocks.length) throw new Error("AI tidak menghasilkan isi dokumen. Coba lagi.");
  return plan;
}
