"use client";
import { useEffect, useState } from "react";
import { Icon, Logo, ThemeToggle } from "./ui";
import { loadHistory, loadSavedTemplate, timeAgo } from "./client";

export const DOCS = {
  mom: { title: "Notulen Rapat (MoM)", short: "Notulen", icon: "i-mom", desc: "Ubah catatan rapat mentah jadi notulen resmi lengkap dengan agenda, keputusan, PIC, dan tenggat.", tags: ["Detail rapat", "Peserta", "Tindak lanjut"] },
  cert: { title: "Sertifikat", short: "Sertifikat", icon: "i-cert", desc: "Buat puluhan sertifikat sekaligus dari Google Sheets atau Excel. Satu baris data jadi satu sertifikat.", tags: ["Data penerima", "Nomor otomatis", "ZIP / gabungan"] },
  surat: { title: "Surat Resmi", short: "Surat", icon: "i-surat", desc: "Surat undangan, pemberitahuan, atau permohonan dari poin-poin singkat, dengan kop dan penomoran kantor.", tags: ["Nomor & perihal", "Tujuan", "Penandatangan"] },
};

function greeting() {
  const h = new Date().getHours();
  return h < 11 ? "Selamat pagi" : h < 15 ? "Selamat siang" : h < 18 ? "Selamat sore" : "Selamat malam";
}

export default function Menu({ go }) {
  const [q, setQ] = useState("");
  const [hist, setHist] = useState([]);
  const [saved, setSaved] = useState({});
  const [hi, setHi] = useState("Halo");
  useEffect(() => {
    setHist(loadHistory());
    setSaved(Object.fromEntries(Object.keys(DOCS).map((k) => [k, !!loadSavedTemplate(k)])));
    setHi(greeting());
    const onKey = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); document.getElementById("menu-search")?.focus(); } };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  const match = (d) => !q || `${d.title} ${d.desc} ${d.tags.join(" ")}`.toLowerCase().includes(q.toLowerCase());
  const spot = (e) => {
    const c = e.currentTarget, r = c.getBoundingClientRect();
    c.style.setProperty("--mx", `${e.clientX - r.left}px`); c.style.setProperty("--my", `${e.clientY - r.top}px`);
  };
  const soon = { title: "Laporan Kegiatan", desc: "Susun laporan kegiatan dari foto, daftar hadir, dan catatan lapangan.", tags: ["Dokumentasi", "Anggaran"] };

  return (
    <section className="view" id="menu">
      <nav className="nav">
        <Logo onClick={() => go("landing")} />
        <div className="right">
          <label className="search"><Icon name="i-search" /><input id="menu-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari jenis dokumen…" /><span className="kbd">⌘K</span></label>
          <ThemeToggle />
        </div>
      </nav>
      <div className="menu-wrap">
        <div className="menu-head"><p className="hi">{hi} 👋</p><h1>Mau rapihin apa hari ini?</h1></div>
        <div className="cards stagger">
          {Object.entries(DOCS).filter(([, d]) => match(d)).map(([k, d]) => (
            <button key={k} type="button" className={`dcard t-${k}`} data-type={k} onPointerMove={spot} onClick={() => go("ws", k, { fromCard: true })}>
              <div className="in">
                <div className="top"><div className="dicon"><Icon name={d.icon} /></div><span className="go-ic"><Icon name="i-arrow" /></span></div>
                <h3>{d.title}</h3>
                <p>{d.desc}</p>
                <div className="tags">
                  <span className={saved[k] ? "status" : "status soft"}>{saved[k] ? "Template tersimpan" : "Template bawaan siap"}</span>
                  {d.tags.map((t) => <span key={t} className="tag">{t}</span>)}
                </div>
              </div>
            </button>
          ))}
          {match(soon) && (
            <div className="dcard t-lap soon" aria-disabled="true">
              <div className="in">
                <div className="top"><div className="dicon"><Icon name="i-lap" /></div><span className="status">Segera hadir</span></div>
                <h3>{soon.title}</h3><p>{soon.desc}</p>
                <div className="tags">{soon.tags.map((t) => <span key={t} className="tag">{t}</span>)}</div>
              </div>
            </div>
          )}
        </div>
        {q && !Object.values(DOCS).some(match) && !match(soon) && <p className="empty-note">Tidak ada jenis dokumen yang cocok dengan “{q}”.</p>}

        <div className="recent">
          <h4>Terakhir dikerjakan</h4>
          <div className="rlist">
            {hist.length === 0 && <div className="rrow none">Belum ada dokumen. Yang Anda buat akan muncul di sini (tersimpan di browser ini saja).</div>}
            {hist.map((h, i) => (
              <button key={i} type="button" className={`rrow t-${h.type}`} onClick={() => go("ws", h.type, { fromCard: false })}>
                <span className="mi"><Icon name={DOCS[h.type]?.icon || "i-mom"} /></span>
                <div>{h.title} <small>· {h.detail || DOCS[h.type]?.short}</small></div>
                <span className="badge ok">Selesai</span>
                <span className="when">{timeAgo(h.at)}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
