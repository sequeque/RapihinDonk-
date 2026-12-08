import { resolveInput } from "../../../lib/inputs.js";
import { builtinTemplate } from "../../../lib/defaultTemplate.js";
import { fillDocx, mergeFilled } from "../../../lib/fill.js";

export const runtime = "nodejs";
export const maxDuration = 120;

const safeName = (s) => String(s || "Sertifikat").replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 100) || "Sertifikat";

// Mengisi template sertifikat untuk banyak penerima (tanpa AI).
// body: { template, recipients: [{ values: {Nama: ...}, name: "nama file" }], output: "files" | "merged" }
export async function POST(req) {
  try {
    const { template, recipients, output } = await req.json();
    if (!Array.isArray(recipients) || !recipients.length) throw new Error("Belum ada data penerima.");
    let buf;
    if (!template || template.kind === "builtin") buf = builtinTemplate("cert");
    else {
      const t = await resolveInput(template, "Template sertifikat");
      if (t.type !== "docx") throw new Error("Template sertifikat harus berupa file Word (.docx).");
      buf = t.buffer;
    }
    if (output === "merged") {
      if (recipients.length > 1000) throw new Error("Maksimal 1.000 sertifikat per file gabungan.");
      const docx = mergeFilled(buf, recipients.map((r) => r.values || {}));
      return Response.json({ file: { name: "Sertifikat (gabungan).docx", base64: docx.toString("base64") } });
    }
    if (recipients.length > 100) throw new Error("Maksimal 100 sertifikat per permintaan.");
    const files = recipients.map((r, i) => ({
      name: `${safeName(r.name || `Sertifikat ${i + 1}`)}.docx`,
      base64: fillDocx(buf, r.values || {}).toString("base64"),
    }));
    return Response.json({ files });
  } catch (err) {
    console.error(err);
    return Response.json({ error: err?.message || "Gagal membuat sertifikat." }, { status: 400 });
  }
}
