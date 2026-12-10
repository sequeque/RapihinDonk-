import { analyzeTemplate, describeTemplate, renderDocument, previewToText } from "../../../lib/docx.js";
import { planDocument, MODEL } from "../../../lib/ai.js";
import { FORM_DOCX, CORP_DOCX } from "../../../lib/fixtures.js";
export const runtime = "nodejs";
export const maxDuration = 300;
const NOTES = `mom rapat koordinasi proyek gudang cikarang, kamis 3/12 jam 14.00-15.30, ruang meeting lt 3 + zoom
dr internal (PT SAL): pak hendra (GM ops) pimpin, bu rina (finance), joko (IT), aku notulis (sari)
dr PT Mitra Bangun (kontraktor): bu lestari (PM), mas dimas (site eng)
1. progress pembangunan: bu lestari bilang udh 68%, mundur 2 minggu krn hujan & material baja telat. target serah terima geser ke 20 feb 2027
2. budget: bu rina blg ada tambahan biaya ~350jt utk percepatan, pak hendra blm acc, minta rincian dulu
3. sistem WMS: joko lagi uji coba, integrasi sama ERP msh error di modul stok, vendor janji fix minggu dpn
- bu lestari kirim jadwal revisi + rincian biaya percepatan max senin 7/12
- joko koordinasi vendor WMS, laporan tgl 10/12
- rapat lanjutan kamis 10/12 jam 14.00`;
export async function GET(req) {
  const u = new URL(req.url); const t0 = Date.now();
  try {
    const tpl = analyzeTemplate(Buffer.from(u.searchParams.get("tpl") === "corp" ? CORP_DOCX : FORM_DOCX, "base64"));
    const plan = await planDocument({ docType: "mom", templateDescription: describeTemplate(tpl), templateSource: { type: "docx" },
      raw: { type: "text", text: NOTES }, usingDefault: false, builtin: false, options: { style: "baku" } });
    const { docx, preview } = renderDocument(tpl, plan);
    return Response.json({ ok: true, model: MODEL, ms: Date.now() - t0, plan, text: previewToText(preview), docxBase64: docx.toString("base64") });
  } catch (err) { return Response.json({ ok: false, error: String(err?.message || err) }, { status: 500 }); }
}
