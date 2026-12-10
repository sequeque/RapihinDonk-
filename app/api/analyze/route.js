import { resolveInput } from "../../../lib/inputs.js";
import { analyzeTemplate, isHeading, isLabelLine } from "../../../lib/docx.js";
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
    const forms = a.blocks.filter((b) => b.kind === "table" && b.info.form).length;
    // judul bagian yang akan diikuti AI (paragraf judul atau baris judul di dalam tabel formulir)
    const sections = [];
    for (const b of a.blocks) {
      if (isHeading(b) && !isLabelLine(b.info.text)) sections.push(b.info.text.trim());
      if (b.kind === "table" && b.info.form) for (const r of b.info.rows)
        if (r.length === 1 && r[0].bold && r[0].text.trim() && r[0].text.trim().length <= 60) sections.push(r[0].text.trim());
    }
    const detected = [hasHeader && "Kop/header", img && "Logo/gambar", forms && "Formulir berbentuk tabel", tb && `${tb} tabel`, `${p} paragraf`,
      sections.length && `Bagian: ${sections.slice(0, 8).join(" · ")}${sections.length > 8 ? " …" : ""}`].filter(Boolean);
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
