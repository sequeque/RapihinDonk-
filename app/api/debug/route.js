import { planDocument, MODEL } from "../../../lib/ai.js";
import { DESC, CORP, FORM } from "../../../lib/fixtures.js";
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

action:
- vendor revisi fase 1 + kirim form sign off
- meeting bahas UAT ujian (admin, peserta, sanggahan) - nusa & vendor
- siapin komunikasi ke anggota sblm go live - nusa`;
export async function GET(req) {
  const k = new URL(req.url).searchParams.get("tpl");
  const t0 = Date.now();
  try {
    const plan = await planDocument({ docType: "mom", templateDescription: k === "corp" ? CORP : k === "form" ? FORM : DESC, templateSource: { type: "docx" },
      raw: { type: "text", text: NOTES }, usingDefault: false, builtin: false, options: { style: "baku" } });
    return Response.json({ ok: true, model: MODEL, ms: Date.now() - t0, plan });
  } catch (err) { return Response.json({ ok: false, error: String(err?.message || err) }, { status: 500 }); }
}
