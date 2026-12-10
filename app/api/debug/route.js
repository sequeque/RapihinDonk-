import { analyzeTemplate, describeTemplate, renderDocument, previewToText } from "../../../lib/docx.js";
import { builtinTemplate, paletteDocx } from "../../../lib/defaultTemplate.js";
import { planDocument, MODEL } from "../../../lib/ai.js";
import { CORP_DOCX, CORP_PDF } from "../../../lib/fixtures.js";

export const runtime = "nodejs";
export const maxDuration = 300;

const NOTES = `mom rapat koordinasi proyek gudang cikarang, kamis 3/12 jam 14.00-15.30, ruang meeting lt 3 + zoom
dr internal (PT SAL): pak hendra (GM ops) pimpin, rina (finance), joko (IT), aku notulis (sari)
dr PT Mitra Bangun (kontraktor): bu lestari (PM), dimas (site eng)
1. progress pembangunan: lestari bilang udh 68%, mundur 2 minggu krn hujan & material baja telat. target serah terima geser ke 20 feb 2027
2. budget: rina blg ada tambahan biaya ~350jt utk percepatan, hendra blm acc, minta rincian dulu
3. sistem WMS: joko lagi uji coba, integrasi sama ERP msh error di modul stok, vendor janji fix minggu dpn
- lestari kirim jadwal revisi + rincian biaya percepatan max senin 7/12
- joko koordinasi vendor WMS, laporan tgl 10/12
- rapat lanjutan kamis 10/12 jam 14.00`;

export async function GET(req) {
  const u = new URL(req.url);
  const kind = u.searchParams.get("tpl") || "corp";
  const t0 = Date.now();
  try {
    const builtin = kind === "builtin";
    const usingDefault = kind === "pdf";
    const buf = kind === "corp" ? Buffer.from(CORP_DOCX, "base64") : kind === "pdf" ? paletteDocx() : builtinTemplate("mom");
    const tpl = analyzeTemplate(buf);
    const fields = u.searchParams.get("fields") ? {
      "Peserta internal (PT Sinar Abadi Logistik)": ["Hendra", "Rina", "Joko", "Sari"],
      "Peserta eksternal (PT Mitra Bangun)": ["Lestari", "Dimas"],
    } : undefined;
    const plan = await planDocument({
      docType: "mom", templateDescription: describeTemplate(tpl),
      templateSource: usingDefault ? { type: "pdf", buffer: Buffer.from(CORP_PDF, "base64") } : { type: "docx" },
      raw: { type: "text", text: NOTES }, usingDefault, builtin, fields, options: { style: u.searchParams.get("style") || "baku" },
    });
    const { docx, preview } = renderDocument(tpl, plan);
    return Response.json({ ok: true, model: MODEL, ms: Date.now() - t0, describe: describeTemplate(tpl), plan, text: previewToText(preview), docxBase64: docx.toString("base64") });
  } catch (err) {
    return Response.json({ ok: false, ms: Date.now() - t0, error: String(err?.message || err) }, { status: 500 });
  }
}
