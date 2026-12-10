import { resolveInput } from "../../../lib/inputs.js";
import { analyzeTemplate, describeTemplate, renderDocument, previewToText, tableInfo } from "../../../lib/docx.js";
import { addKit } from "../../../lib/kit.js";
import { builtinTemplate, paletteDocx } from "../../../lib/defaultTemplate.js";
import { planDocument } from "../../../lib/ai.js";

export const runtime = "nodejs";
export const maxDuration = 300;

const DOC_TYPES = new Set(["mom", "surat"]);
const safeName = (s, fb) => String(s || fb).replace(/[^\p{L}\p{N} ._-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 80) || fb;

// Notulen (mom) & surat resmi: AI menyusun isi, mesin docx menyalin format template.
export async function POST(req) {
  try {
    const { docType: dt, template, source, fields, options } = await req.json();
    const docType = DOC_TYPES.has(dt) ? dt : "mom";
    const builtin = !template || template.kind === "builtin";
    const [tplIn, raw] = await Promise.all([
      builtin ? { type: "builtin" } : resolveInput(template, "Template"),
      resolveInput(source, docType === "surat" ? "Isi pokok surat" : "Catatan rapat"),
    ]);
    const usingDefault = !builtin && tplIn.type !== "docx";
    const tpl = analyzeTemplate(builtin ? builtinTemplate(docType) : usingDefault ? paletteDocx() : tplIn.buffer);
    tpl.palette = usingDefault;
    if (!builtin && !usingDefault) addKit(tpl, tableInfo); // blok rapi (1., a., •, tabel) bergaya template
    tpl.builtin = builtin;
    const plan = await planDocument({
      docType,
      templateDescription: describeTemplate(tpl),
      templateSource: tplIn,
      raw,
      usingDefault,
      builtin,
      fields,
      options,
    });
    const { docx, preview } = renderDocument(tpl, plan);
    const fb = docType === "surat" ? "Surat" : "Notulen";
    return Response.json({
      title: plan.title || fb,
      fileName: `${safeName(plan.title, fb)}.docx`,
      docxBase64: docx.toString("base64"),
      preview,
      text: previewToText(preview),
      notes: Array.isArray(plan.notes) ? plan.notes.slice(0, 20) : [],
      usingDefault,
    });
  } catch (err) {
    console.error(err);
    return Response.json({ error: err?.message || "Terjadi kesalahan." }, { status: 400 });
  }
}
