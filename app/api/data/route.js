import { resolveData } from "../../../lib/data.js";

export const runtime = "nodejs";
export const maxDuration = 60;

// Membaca data penerima sertifikat: Google Sheets, Excel/CSV, atau teks.
export async function POST(req) {
  try {
    const { data } = await req.json();
    return Response.json(await resolveData(data));
  } catch (err) {
    return Response.json({ error: err?.message || "Gagal membaca data." }, { status: 400 });
  }
}
