# RapihinDonk!

Catatan berantakan? Rapihin aja, donk! Aplikasi Next.js untuk merapikan **notulen rapat (MoM)**, **surat resmi**, dan membuat **sertifikat massal**, mengikuti template Word milik Anda. Kalau belum punya template, tersedia **template bawaan**.

## Menu
| Menu | Isian | Hasil |
|---|---|---|
| Notulen Rapat | detail rapat (judul, tanggal, waktu, tempat, pimpinan, notulis, peserta) + catatan mentah (teks, .docx/PDF, link Google Docs) | 1 file .docx, cetak/PDF, salin teks |
| Surat Resmi | jenis surat, identitas (nomor, sifat, lampiran, perihal, tujuan), poin isi, penanda tangan | 1 file .docx, cetak/PDF, salin teks |
| Sertifikat | desain (.docx berpenanda `{{Nama}}` dst.) + data penerima (Google Sheets, Excel/CSV, atau ketik manual) | ZIP 1 file per orang, atau 1 .docx gabungan |

## Template
Setiap menu punya tiga pilihan:
- **Template bawaan** (`lib/defaultTemplate.js`), siap pakai tanpa upload:
  - Notulen: kop organisasi, identitas rapat, agenda, pembahasan, tabel tindak lanjut, tanda tangan.
  - Surat: kop dengan garis ganda, nomor/sifat/lampiran/perihal, tujuan, isi, rincian acara, tanda tangan.
  - Sertifikat: A4 landscape, bingkai emas, 8 penanda: `{{Nomor}} {{Nama}} {{Peran}} {{Acara}} {{Tanggal}} {{Tempat}} {{Jabatan}} {{Penandatangan}}`.
  Nama dan alamat organisasi pada kop diisi dari form; kalau dikosongkan, kop dihapus.
- **Template sendiri**: upload .docx (paling akurat), PDF/teks, atau link Google Docs. Bisa disimpan di browser (localStorage) agar tidak perlu upload lagi.
- **Template tersimpan**: muncul otomatis setelah Anda menyimpan template.

## Gaya bahasa
`Baku (PUEBI)`, `Ringkas`, `Lengkap`, `Semi-formal`, dan `English`, plus instruksi tambahan bebas.

## Cara kerja format (lib/docx.js)
Prinsip *style-by-example*:
- `word/document.xml` template dipecah menjadi blok bernomor (paragraf & tabel).
- AI menjawab daftar blok `{like: <nomor blok>, text | rows}`.
- XML blok template disalin (pPr, rPr, penomoran, border, shading, lebar kolom), hanya teksnya yang diganti.
- Header/footer (kop), logo, styles, margin, ukuran kertas tidak diubah.

Sertifikat tidak memakai AI: `lib/fill.js` mengganti penanda `{{...}}` (termasuk yang terpecah di beberapa run) dan bisa menggabungkan banyak sertifikat menjadi satu dokumen dengan pemisah halaman.

## API
| Route | Fungsi |
|---|---|
| `POST /api/generate` | notulen/surat: `{docType, template, source, fields, options}` |
| `POST /api/analyze` | cek template: kop, tabel, penanda sertifikat |
| `POST /api/data` | baca Google Sheets / Excel / CSV menjadi tabel |
| `POST /api/certificates` | isi sertifikat: `output: "files"` (maks 100 per request) atau `"merged"` |
| `GET /api/selftest` | uji cepat mesin docx |

Sertifikat dibuat bertahap per batch di browser dan dikemas ZIP di sisi klien, jadi tidak terkena batas respons 4,5 MB Vercel.

## Konfigurasi
- **Gratis (disarankan untuk mulai):** set `GOOGLE_GENERATIVE_AI_API_KEY` dengan API key dari Google AI Studio (aistudio.google.com, tanpa kartu). Aplikasi otomatis memakai Gemini (`gemini-flash-latest`, bisa diganti lewat `GEMINI_MODEL`). Catatan: di paket gratis, Google dapat memakai data untuk meningkatkan layanannya.
- Tanpa kunci Gemini, aplikasi memakai Vercel AI Gateway dengan `MOM_MODEL` (default `anthropic/claude-sonnet-5.5`).
- Di Vercel, AI Gateway terautentikasi otomatis lewat OIDC. Di luar Vercel (mis. `npm run dev` lokal), set `AI_GATEWAY_API_KEY`.
- Menu Sertifikat tidak butuh AI, jadi tetap jalan tanpa kunci.

## Menjalankan
```bash
npm install
npm run dev
```

## Batasan
- File upload maksimal ±3 MB (batas body request Vercel 4,5 MB).
- File .doc/.xls lama perlu disimpan ulang sebagai .docx/.xlsx.
- Link Google Docs/Sheets harus dibagikan ke "Siapa saja yang memiliki link".
- PDF dibuat dari pratinjau lewat Cetak di browser; untuk format persis gunakan .docx.
