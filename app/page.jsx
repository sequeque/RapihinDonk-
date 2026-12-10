"use client";
import { useEffect, useState } from "react";
import { Sprite, transition } from "../components/ui";
import Landing from "../components/Landing";
import Menu from "../components/Menu";
import Workspace from "../components/Workspace";

const emptyTpl = { mode: "builtin", upMode: "file", input: null, info: null, remember: true };
const base = { tpl: emptyTpl, tplInit: false, status: "empty", error: "", result: null, style: "baku", instructions: "" };

const INITIAL = {
  mom: { ...base, srcMode: "text", src: null,
    meta: { org: "", orgAddr: "", judul: "", tanggal: "", waktu: "", tempatJenis: "Luring", tempat: "", pimpinan: "", notulis: "",
      internalOrg: "", internal: [], eksternal: [{ org: "", names: [] }] } },
  surat: { ...base, jenis: "Undangan", isi: "",
    meta: { org: "", orgAddr: "", nomor: "", tanggal: "", lampiran: "", sifat: "Biasa", perihal: "", kepada: "", ttdNama: "", ttdJabatan: "", kota: "" } },
  cert: { ...base, data: { mode: "link", input: null, manual: "" }, table: null, dataLoading: false, dataError: "",
    mapping: {}, output: "files", namePattern: "Sertifikat - {{Nama}}", idx: 0 },
};

const SAMPLE_NOTES = `rapat tgl 2/12 jam 9 di zoom
hadir: bu dewi (kadiv), eko, fajar, gita
- bahas budget q1, eko blg ada selisih ±40jt di pos perjalanan dinas
- dewi mnt eko revisi anggaran max jumat
- vendor atk telat kirim lagi, fajar coba cari pembanding 2 vendor
- gita: laporan nov udah 90%, tinggal rekon bank
- next meeting 9/12 sama jam
notulis fajar`;

export default function Page() {
  const [view, setView] = useState("landing");
  const [type, setType] = useState("mom");
  const [ws, setWs] = useState(INITIAL);

  useEffect(() => {
    document.body.dataset.view = view;
    document.body.classList.remove("t-mom", "t-cert", "t-surat");
    if (view === "ws") document.body.classList.add(`t-${type}`);
  }, [view, type]);

  const setFor = (k) => (patch) => setWs((prev) => {
    const p = typeof patch === "function" ? patch(prev[k]) : patch;
    return { ...prev, [k]: { ...prev[k], ...p } };
  });

  /** Pindah tampilan dengan transisi; ikon & judul kartu "terbang" ke header halaman kerja. */
  function go(next, nextType = type, opts = {}) {
    const names = (t, on) => {
      const card = document.querySelector(`.dcard[data-type="${t}"]`);
      if (!card) return;
      card.querySelector(".dicon").style.viewTransitionName = on ? "hero-icon" : "";
      card.querySelector("h3").style.viewTransitionName = on ? "hero-title" : "";
    };
    if (opts.fromCard) names(nextType, true);
    const leavingWs = view === "ws" && next === "menu";
    transition(() => {
      if (opts.fromCard) names(nextType, false);
      setView(next);
      if (next === "ws") setType(nextType);
      if (opts.sample) setWs((prev) => ({ ...prev, mom: { ...prev.mom, srcMode: "text", src: prev.mom.src || { kind: "text", text: SAMPLE_NOTES } } }));
      window.scrollTo(0, 0);
    }).finally(() => { if (leavingWs) names(type, false); });
    if (leavingWs) requestAnimationFrame(() => names(type, true));
  }

  return (
    <>
      <Sprite />
      <div className="bg" aria-hidden="true"><div className="grid" /><div className="blob a" /><div className="blob b" /><div className="blob c" /></div>
      {view === "landing" && <Landing go={go} />}
      {view === "menu" && <Menu go={go} />}
      {view === "ws" && <Workspace key={type} type={type} s={ws[type]} set={setFor(type)} go={go} />}
    </>
  );
}
