import { analyzeTemplate, describeTemplate, renderDocument, previewToText } from "../../../lib/docx.js";
import { paletteDocx as defaultTemplateDocx } from "../../../lib/defaultTemplate.js";
import { fillDocx } from "../../../lib/fill.js";
import { defaultCertDocx } from "../../../lib/defaultTemplate.js";
import { planDocument, MODEL } from "../../../lib/ai.js";

export const runtime = "nodejs";
export const maxDuration = 300;

// GET /api/selftest — health check of the whole pipeline (AI Gateway + docx engine) on a sample.
const SAMPLE = `rapat tim marketing tgl 2 des 2026 jam 9 pagi via zoom
hadir: dewi (manager), eko, fajar, gita. andi izin sakit
1. evaluasi campaign q4 -> penjualan naik 12% dr target, tp biaya iklan over 8jt
2. rencana q1 2027: fokus ke tiktok shop, dewi minta proposal
- eko revisi anggaran iklan paling lambat jumat 5 des
- gita bikin proposal tiktok shop, deadline 12 des
rapat selesai jam 10.30, notulis fajar`;

export async function GET() {
  const t0 = Date.now();
  try {
    const tpl = analyzeTemplate(defaultTemplateDocx());
    tpl.palette = true;
    const plan = await planDocument({
      templateDescription: describeTemplate(tpl),
      templateSource: { type: "text", text: "Notulen rapat standar: judul, identitas rapat (hari/tanggal, waktu, tempat, peserta), pembahasan, tabel tindak lanjut, tanda tangan notulis." },
      raw: { type: "text", text: SAMPLE },
      usingDefault: true,
      options: { style: "ringkas" },
    });
    const { docx, preview } = renderDocument(tpl, plan);
    const cert = fillDocx(defaultCertDocx(), { Nama: "Uji Coba", Nomor: "001" });
    return Response.json({ ok: true, certBytes: cert.length, model: MODEL, ms: Date.now() - t0, docxBytes: docx.length, notes: plan.notes, text: previewToText(preview) });
  } catch (err) {
    return Response.json({ ok: false, model: MODEL, ms: Date.now() - t0, error: String(err?.message || err) }, { status: 500 });
  }
}
