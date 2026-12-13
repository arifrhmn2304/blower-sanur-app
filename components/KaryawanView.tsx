"use client";

import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  CircleCheck,
  ClipboardList,
  LoaderCircle,
  MapPin,
  Navigation,
  Package,
  Save,
  Timer,
  Truck,
  User,
} from 'lucide-react';
import { db, ref, update } from '@/lib/firebase';

interface KaryawanViewProps {
  globalData: any[];
  showToast: (message: string, type: 'success' | 'error' | 'info') => void;
}

type LaneKind = 'antar' | 'jemput';

const adaKurirAntar = (item: any) => Boolean(item.kurirAntar1 || item.kurirAntar2);
const adaKurirJemput = (item: any) => Boolean(item.kurirJemput1 || item.kurirJemput2);

export default function KaryawanView({ globalData, showToast }: KaryawanViewProps) {
  const [lane, setLane] = useState<LaneKind>('antar');
  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  const [kurir1, setKurir1] = useState('');
  const [kurir2, setKurir2] = useState('');
  const [jumlah, setJumlah] = useState('1');
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const parseStandardDate = (rawDate: string) => {
    if (!rawDate) return null;
    let str = String(rawDate);
    if (str.includes('T')) str = str.split('T')[0];
    const p = str.split('-');
    if (p.length === 3 && p[0].length === 4) {
      return new Date(parseInt(p[0]), parseInt(p[1]) - 1, parseInt(p[2]));
    }
    const d = new Date(rawDate);
    return isNaN(d.getTime()) ? null : d;
  };

  const formatTanggal = (rawDate: string) => {
    const d = parseStandardDate(rawDate);
    if (!d) return '-';
    return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
  };

  // Dua lajur kerja: unit yang belum diantar, dan unit yang sedang dipakai (siap dijemput).
  const { belumDiantar, sedangDipakai } = useMemo(() => {
    const urut = [...globalData].sort(
      (a, b) => (parseStandardDate(a.tanggal)?.getTime() || 0) - (parseStandardDate(b.tanggal)?.getTime() || 0)
    );
    return {
      belumDiantar: urut.filter((item) => !adaKurirAntar(item) && !adaKurirJemput(item)),
      sedangDipakai: urut.filter((item) => adaKurirAntar(item) && !adaKurirJemput(item)),
    };
  }, [globalData]);

  const jobs = lane === 'antar' ? belumDiantar : sedangDipakai;
  const totalAktif = belumDiantar.length + sedangDipakai.length;

  const listKurirUnik = Array.from(
    new Set(
      globalData.flatMap((item) => [
        item.kurirAntar1,
        item.kurirAntar2,
        item.kurirJemput1,
        item.kurirJemput2,
      ]).filter(Boolean)
    )
  );

  const handlePilihLane = (next: LaneKind) => {
    if (lane === next) return;
    setLane(next);
    setActiveCardId(null);
    setKurir1('');
    setKurir2('');
    setJumlah('1');
  };

  const handleBukaForm = (item: any) => {
    if (activeCardId === item.id) {
      setActiveCardId(null);
      return;
    }
    setActiveCardId(item.id);
    if (lane === 'antar') {
      setKurir1(item.kurirAntar1 || '');
      setKurir2(item.kurirAntar2 || '');
      setJumlah(item.kurirAntar2 ? '2' : '1');
    } else {
      setKurir1(item.kurirJemput1 || '');
      setKurir2(item.kurirJemput2 || '');
      setJumlah(item.kurirJemput2 ? '2' : '1');
    }
  };

  const handleSimpan = async (item: any) => {
    const k1 = kurir1.trim();
    const k2 = jumlah === '2' ? kurir2.trim() : '';

    if (!k1 && !k2) {
      showToast('Isi nama kurir dulu sebelum menyimpan.', 'error');
      return;
    }

    setLoadingId(item.id);
    try {
      const totalOngkirKurir = (item.jumlahUnit || 1) * 50000;

      const payload =
        lane === 'antar'
          ? {
              kurirAntar1: k1,
              kurirAntar2: k2,
              statusUnit: k1 || k2 ? 'Sedang Dipakai' : 'Belum Diantar',
              totalOngkirKurir,
            }
          : {
              kurirJemput1: k1,
              kurirJemput2: k2,
              statusUnit: k1 || k2 ? 'Selesai' : 'Sedang Dipakai',
              totalOngkirKurir,
            };

      await update(ref(db, '/' + item.id), payload);
      showToast(
        lane === 'antar'
          ? 'Kurir antar tersimpan. Unit masuk ke "Sedang Dipakai".'
          : 'Kurir jemput tersimpan. Unit selesai dan keluar dari daftar.',
        'success'
      );
      setActiveCardId(null);
    } catch (error) {
      console.error(error);
      showToast('Gagal memperbarui data.', 'error');
    } finally {
      setLoadingId(null);
    }
  };

  const getPeringatanHari = (tanggalEvent: string) => {
    const tgl = parseStandardDate(tanggalEvent);
    if (!tgl) return null;

    const hariIni = new Date();
    hariIni.setHours(0, 0, 0, 0);
    tgl.setHours(0, 0, 0, 0);

    const selisihHari = Math.round((tgl.getTime() - hariIni.getTime()) / (1000 * 3600 * 24));

    if (selisihHari === 0) return { teks: 'Hari ini', tone: 'badge badge-bad' };
    if (selisihHari === 1) return { teks: 'Besok', tone: 'badge badge-warn' };
    if (selisihHari > 1) return { teks: `H-${selisihHari}`, tone: 'badge badge-info' };
    return null;
  };

  const mapsHref = (item: any) =>
    item.linkMaps
      ? String(item.linkMaps).startsWith('http')
        ? item.linkMaps
        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.linkMaps)}`
      : null;

  return (
    <div className="kurir-shell animate-enter">
      <datalist id="listKurirKaryawan">
        {listKurirUnik.map((k, idx) => (
          <option key={idx} value={k} />
        ))}
      </datalist>

      {/* Ringkasan tugas */}
      <section className="kurir-hero" aria-labelledby="kurir-title">
        <div className="kurir-hero-meta">
          <span className="eyebrow">
            Field <b>/</b> Crew
          </span>
          <span className="badge badge-info">{totalAktif} tugas aktif</span>
        </div>

        <h2 id="kurir-title">
          <ClipboardList size={22} strokeWidth={1.9} />
          Papan Tugas Kurir
        </h2>

        <div className="kurir-hero-stats">
          <span className="kurir-pill" data-tone="antar">
            <Truck size={13} /> Belum diantar <b>{belumDiantar.length}</b>
          </span>
          <span className="kurir-pill" data-tone="jemput">
            <Timer size={13} /> Sedang dipakai <b>{sedangDipakai.length}</b>
          </span>
        </div>
      </section>

      {/* Pemilih lajur */}
      <div className="kurir-tabs" role="tablist" aria-label="Jenis tugas kurir">
        <button
          type="button"
          role="tab"
          id="tab-antar"
          aria-selected={lane === 'antar'}
          aria-controls="panel-antar"
          data-kind="antar"
          data-active={lane === 'antar'}
          className="kurir-tab"
          onClick={() => handlePilihLane('antar')}
        >
          <span className="kurir-tab-icon">
            <Truck size={17} strokeWidth={1.9} />
          </span>
          <span className="kurir-tab-copy">
            <span className="kurir-tab-label">Belum Diantar</span>
          </span>
          <span className="kurir-tab-count">{belumDiantar.length}</span>
        </button>

        <button
          type="button"
          role="tab"
          id="tab-jemput"
          aria-selected={lane === 'jemput'}
          aria-controls="panel-jemput"
          data-kind="jemput"
          data-active={lane === 'jemput'}
          className="kurir-tab"
          onClick={() => handlePilihLane('jemput')}
        >
          <span className="kurir-tab-icon">
            <Package size={17} strokeWidth={1.9} />
          </span>
          <span className="kurir-tab-copy">
            <span className="kurir-tab-label">Sedang Dipakai</span>
          </span>
          <span className="kurir-tab-count">{sedangDipakai.length}</span>
        </button>
      </div>

      {/* Daftar tugas */}
      <div
        id={lane === 'antar' ? 'panel-antar' : 'panel-jemput'}
        role="tabpanel"
        aria-labelledby={lane === 'antar' ? 'tab-antar' : 'tab-jemput'}
        style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
      >
        {jobs.length === 0 ? (
          <div className="empty-state">
            <CircleCheck size={22} strokeWidth={1.7} />
            <span>
              {lane === 'antar'
                ? 'Tidak ada tempat yang menunggu pengantaran.'
                : 'Tidak ada unit yang sedang dipakai. Semua sudah dijemput.'}
            </span>
          </div>
        ) : (
          <div className="kurir-grid">
            {jobs.map((item) => {
              const isEditing = activeCardId === item.id;
              const peringatan = lane === 'antar' ? getPeringatanHari(item.tanggal) : null;
              const linkMaps = mapsHref(item);
              const timAntar = [item.kurirAntar1, item.kurirAntar2].filter(Boolean).join(' & ');

              return (
                <article
                  key={item.id}
                  className="kurir-card"
                  data-kind={lane}
                  data-editing={isEditing}
                >
                  <header className="kurir-card-head">
                    <div style={{ minWidth: 0 }}>
                      <div className="kurir-vendor">{item.vendor || 'Tanpa Nama'}</div>
                      <div className="kurir-date">
                        <CalendarDays size={10} /> {formatTanggal(item.tanggal)}
                      </div>
                    </div>
                    <div className="kurir-head-badges">
                      <span className={lane === 'antar' ? 'badge badge-warn' : 'badge'}>
                        {lane === 'antar' ? 'Belum diantar' : 'Sedang dipakai'}
                      </span>
                      {peringatan && <span className={peringatan.tone}>{peringatan.teks}</span>}
                    </div>
                  </header>

                  <div className="kurir-address">
                    <MapPin size={14} />
                    <div style={{ minWidth: 0 }}>
                      <div className="kurir-address-text">{item.alamat || 'Alamat belum diisi'}</div>
                      <span className="kurir-address-sub">
                        {item.jumlahUnit || 1} unit · {lane === 'antar' ? 'siap antar' : 'siap jemput'}
                      </span>
                    </div>
                  </div>

                  <div className="kurir-meta">
                    <div className="kurir-meta-item">
                      <span className="kurir-meta-label">
                        <Package size={10} /> Unit
                      </span>
                      <span className="kurir-meta-value">{item.jumlahUnit || 1} unit</span>
                    </div>
                    <div className="kurir-meta-item">
                      <span className="kurir-meta-label">
                        <User size={10} /> {lane === 'antar' ? 'Tim antar' : 'Diantar oleh'}
                      </span>
                      <span className="kurir-meta-value">
                        {lane === 'antar' ? 'Belum ditugaskan' : timAntar || 'Tidak tercatat'}
                      </span>
                    </div>
                  </div>

                  {isEditing && (
                    <div className="kurir-form animate-enter">
                      <div className="kurir-form-row">
                        <label className="label" htmlFor={`kurir-jumlah-${item.id}`}>
                          {lane === 'antar' ? 'Tim antar' : 'Tim jemput'}
                        </label>
                        <select
                          id={`kurir-jumlah-${item.id}`}
                          value={jumlah}
                          onChange={(e) => {
                            setJumlah(e.target.value);
                            if (e.target.value === '1') setKurir2('');
                          }}
                          className="field"
                        >
                          <option value="1">1 orang</option>
                          <option value="2">2 orang</option>
                        </select>
                      </div>

                      <div>
                        <label className="label" htmlFor={`kurir-1-${item.id}`}>
                          Kurir 1
                        </label>
                        <input
                          id={`kurir-1-${item.id}`}
                          type="text"
                          value={kurir1}
                          onChange={(e) => setKurir1(e.target.value)}
                          list="listKurirKaryawan"
                          placeholder="Nama kurir"
                          className="field"
                          autoComplete="off"
                        />
                      </div>

                      {jumlah === '2' && (
                        <div>
                          <label className="label" htmlFor={`kurir-2-${item.id}`}>
                            Kurir 2
                          </label>
                          <input
                            id={`kurir-2-${item.id}`}
                            type="text"
                            value={kurir2}
                            onChange={(e) => setKurir2(e.target.value)}
                            list="listKurirKaryawan"
                            placeholder="Nama kurir kedua"
                            className="field"
                            autoComplete="off"
                          />
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => handleSimpan(item)}
                        disabled={loadingId === item.id}
                        className="btn btn-primary btn-block"
                      >
                        {loadingId === item.id ? (
                          <LoaderCircle size={15} className="spin" />
                        ) : (
                          <Save size={15} />
                        )}
                        {loadingId === item.id
                          ? 'Menyimpan…'
                          : lane === 'antar'
                            ? 'Simpan tim antar'
                            : 'Simpan tim jemput'}
                      </button>

                      <p className="kurir-form-note">
                        {lane === 'antar'
                          ? 'Setelah disimpan, tempat ini pindah ke lajur "Sedang Dipakai".'
                          : 'Setelah disimpan, tempat ini selesai dan hilang dari daftar.'}
                      </p>
                    </div>
                  )}

                  <div className="kurir-card-actions">
                    <button
                      type="button"
                      onClick={() => handleBukaForm(item)}
                      className={`btn ${isEditing ? 'btn-ghost' : 'btn-primary'}`}
                    >
                      <User size={14} />
                      {isEditing
                        ? 'Tutup'
                        : lane === 'antar'
                          ? 'Isi tim antar'
                          : 'Isi tim jemput'}
                    </button>

                    {linkMaps && (
                      <a
                        href={linkMaps}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-ghost kurir-maps"
                        aria-label={`Buka lokasi ${item.alamat || 'tujuan'} di Google Maps`}
                        title="Buka Google Maps"
                      >
                        <Navigation size={15} />
                      </a>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
