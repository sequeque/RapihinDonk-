import { after } from "next/server";
import { planDocument } from "../../../lib/ai.js";
import { DESC } from "../../../lib/fixtures.js";
export const runtime = "nodejs";
export const maxDuration = 300;
const NOTES = `mom meeting koordinasi kesiapan go live aplikasi Nusa x vendor (Lintas Digital), selasa 8/12 jam 10-11.30 via zoom
hadir: vendor: pak budi, pak andre, mas yoga. internal nusa: rani, tika, pak hendra, sari
tujuan: koordinasi kesiapan go live revamp website & aplikasi

fase 1
website - tabel dimasukin ke modul sanggahan, dikerjain pas masa garansi. masih ada bbrp bug hrs dicek lg sama vendor. ada penambahan & pengurangan di cms. status: bisa sign off dgn catatan
keanggotaan - aman sejauh ini, status: perlu konfirmasi pak hendra dulu baru sign off
finance - piutang aging & trans id merchant ditambah di export data. revisi tgl 8 des, kalo udh beres info ke grup sblm sign off
surat2 - stlh ketua approve balik lg ke admin buat preview suratnya (format, nama perusahaan, data peserta, qr bisa discan ga). status: bisa sign off

fase 2
LMS - udh sesuai tp masih ada bug di flow akhir. surat kelulusan udh keluar tp hrsnya kecatat jg di dashboard kelulusan (jd ijo). login student dashboard anggota blm muncul, hrsnya: peserta umum yg lulus ujian 1 otomatis jd student + dashboard anggota, yg ga lulus tetep umum
CPD - admin bisa ubah target cpd. upload bukti cpd hrs sama formatnya kyk sistem pusat biar bisa compile. data master penyetaraan skp dari sistem pusat (pic pak hendra)
iuran - parameter iuran blm final, migrasi data iuran lama nunggu file dr finance
sertifikat - template sertifikat udh ok, tinggal ttd digital

action:
- vendor revisi fase 1 + kirim form sign off
- meeting bahas UAT ujian (admin, peserta, sanggahan) - nusa & vendor
- siapin komunikasi ke anggota sblm go live - nusa`;
const LV = { 18: 0, 19: 1, 4: -1, 12: -1 };
const J = (globalThis.__jobs ??= {});
async function job(style, q) {
  const fields = q.get("f") ? { "Tempat": "Ruang Rapat Lt. 5", "Jenis rapat": "hybrid", "Notulis": "Tika" } : undefined;
  const t0 = Date.now();
  try {
    const plan = await planDocument({ docType: "mom", templateDescription: DESC, templateSource: { type: "docx" }, headingLevels: LV,
      raw: { type: "text", text: q.get("n") || NOTES }, usingDefault: false, builtin: false, fields, options: { style, instructions: q.get("i") || "" } });
    const lines = plan.blocks.map((b) => `[${b.like}] ${b.text ?? JSON.stringify(b.rows)}`);
    const words = plan.blocks.reduce((n, b) => n + String(b.text ?? JSON.stringify(b.rows ?? "")).split(/\s+/).length, 0);
    return { ok: true, style, ms: Date.now() - t0, blocks: plan.blocks.length, words, lines };
  } catch (err) { return { ok: false, error: String(err?.message || err) }; }
}
export async function GET(req) {
  const q = new URL(req.url).searchParams;
  const key = q.get("key") || "x";
  if (q.get("start")) {
    J[key] = { pending: true };
    after(async () => { J[key] = await job(q.get("style") || "baku", q); console.log("DEBUGRESULT " + key + " " + JSON.stringify(J[key])); });
    return Response.json({ started: key });
  }
  if (q.get("sync")) return Response.json(await job(q.get("style") || "baku", q));
  return Response.json(J[key] ?? { missing: key, have: Object.keys(J) });
}
