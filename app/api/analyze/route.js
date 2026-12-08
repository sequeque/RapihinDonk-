import { resolveInput } from "../../../lib/inputs.js";
import { analyzeTemplate } from "../../../lib/docx.js";
import { findPlaceholders } from "../../../lib/fill.js";

export const runtime = "nodejs";
export const maxDuration = 60;

// Cek cepat template: apa yang terdeteksi mesin (tanpa AI).
export async function POST(req) {
  try {
    const { template, docType } = await req.json();
    const t = await resolveInput(template, "Template");
    const fileBase64 = template.kind === "link" && t.buffer ? t.buffer.toString("base64") : undefined;

    if (docType === "cert") {
      if (t.type !== "docx") throw new Error("Template sertifikat harus berupa file Word (.docx) atau Google Docs.");
      const placeholders = findPlaceholders(t.buffer);
      if (!placeholders.length) throw new Error("Belum ada penanda di template. Tulis penanda seperti {{Nama}} di tempat yang mau diisi, lalu upload lagi.");
      return Response.json({ type: "docx", fileBase64, placeholders, detected: placeholders.map((p) => `{{${p}}}`),
        summary: `${placeholders.length} penanda terdeteksi di template.` });
    }

    if (t.type !== "docx") {
      return Response.json({ type: t.type, detected: [t.type === "pdf" ? "Struktur dari PDF" : "Struktur dari teks"], summary: t.type === "pdf"
        ? "Template PDF: struktur & isi diikuti, format memakai gaya standar yang rapi. Untuk format identik, gunakan .docx / Google Docs."
        : "Template teks: struktur diikuti, format memakai gaya standar yang rapi." });
    }
    const a = analyzeTemplate(t.buffer);
    const p = a.blocks.filter((b) => b.kind === "p").length;
    const tb = a.blocks.filter((b) => b.kind === "table").length;
    const img = a.blocks.filter((b) => b.info.image).length;
    const hasHeader = [...a.files.keys()].some((k) => /^word\/header\d*\.xml$/.test(k));
    const title = a.blocks.find((b) => b.kind === "p" && b.info.text.trim())?.info.text.trim();
    const detected = [hasHeader && "Kop/header", img && "Logo/gambar", tb && `${tb} tabel`, `${p} paragraf`].filter(Boolean);
    return Response.json({
      type: "docx",
      fileBase64, // link Google Docs dikembalikan sebagai file agar bisa disimpan di browser
      detected,
      summary: `Template Word terdeteksi${title ? ` — "${title.slice(0, 60)}"` : ""}. Format akan dipertahankan persis.`,
    });
  } catch (err) {
    return Response.json({ error: err?.message || "Gagal membaca template." }, { status: 400 });
  }
}
