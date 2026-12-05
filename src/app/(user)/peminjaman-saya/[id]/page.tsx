'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useAppStore } from '@/lib/store';
import { bookingsApi } from '@/lib/api';
import { Booking } from '@/lib/types';
import { StatusBadge } from '@/components/common/StatusBadge';
import { formatDateIndo } from '@/lib/utils';
import {
  ArrowLeft,
  Building2,
  Calendar,
  Clock,
  User,
  FileText,
  Loader2,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Download,
  QrCode,
  Layers,
  FileSpreadsheet,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';

export default function UserBookingDetailPage() {
  const params = useParams();
  const router = useRouter();
  const bookingId = params?.id as string;
  const { bookings, fetchBookings, currentUser } = useAppStore();

  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [downloadingAttachment, setDownloadingAttachment] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);

  useEffect(() => {
    fetchBookings().catch(() => undefined);
  }, [fetchBookings]);

  useEffect(() => {
    if (!bookingId) return;
    const found = bookings.find((b) => b.id === bookingId);
    if (found) {
      setBooking(found);
      setLoading(false);
    } else {
      let isCancelled = false;
      bookingsApi
        .getById(bookingId)
        .then((data) => {
          if (!isCancelled) {
            setBooking(data);
            setLoading(false);
          }
        })
        .catch(() => {
          if (!isCancelled) {
            setLoading(false);
          }
        });
      return () => {
        isCancelled = true;
      };
    }
  }, [bookingId, bookings]);

  const handleDownloadForm = async () => {
    if (!booking) return;
    try {
      setDownloading(true);
      await bookingsApi.downloadForm(booking.id);
    } catch (err: any) {
      alert(err.message || 'Gagal mengunduh form permohonan.');
    } finally {
      setDownloading(false);
    }
  };

  const handleDownloadAttachment = async () => {
    if (!booking) return;
    try {
      setDownloadingAttachment(true);
      await bookingsApi.downloadAttachment(booking.id);
    } catch (err: any) {
      alert(err.message || 'Gagal mengunduh lampiran berkas.');
    } finally {
      setDownloadingAttachment(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="max-w-2xl mx-auto p-8 text-center space-y-4 bg-white rounded-2xl border border-slate-200 dark:bg-slate-900 dark:border-slate-800">
        <AlertCircle className="w-12 h-12 text-slate-400 mx-auto" />
        <h2 className="text-lg font-bold text-slate-800 dark:text-slate-200">
          Permohonan Peminjaman Tidak Ditemukan
        </h2>
        <p className="text-xs text-slate-500">
          Permohonan dengan ID "{bookingId}" tidak ditemukan atau Anda tidak memiliki akses ke dokumen ini.
        </p>
        <Link
          href="/peminjaman-saya"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-yarsi-primary text-white text-xs font-bold shadow-sm hover:bg-yarsi-dark transition-all dark:bg-emerald-600 dark:hover:bg-emerald-500"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Riwayat Peminjaman</span>
        </Link>
      </div>
    );
  }

  const roomNames = booking.rooms && booking.rooms.length > 0
    ? booking.rooms.map((r) => r.name).join(', ')
    : booking.roomName || '-';

  const verificationUrl = typeof window !== 'undefined'
    ? `${window.location.origin}/verify/${booking.passToken || booking.bookingCode || booking.id}`
    : `https://siperu.yarsi.ac.id/verify/${booking.passToken || booking.bookingCode || booking.id}`;

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      {/* Top Bar Navigation & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <Link
          href="/peminjaman-saya"
          className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-emerald-700 transition-colors dark:text-slate-300 dark:hover:text-emerald-400"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Peminjaman Saya</span>
        </Link>

        {/* Action Button: Unduh Form Permohonan */}
        <div className="flex items-center gap-2">
          {booking.status === 'APPROVED' && (
            <button
              type="button"
              onClick={() => setShowQrModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 font-bold text-xs shadow-xs transition-all dark:bg-emerald-950/40 dark:border-emerald-600/50 dark:text-emerald-300 dark:hover:bg-emerald-900/50"
            >
              <QrCode className="w-4 h-4" />
              <span>Lihat QR Akses</span>
            </button>
          )}

          <button
            type="button"
            disabled={downloading}
            onClick={handleDownloadForm}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700 font-bold text-xs shadow-sm transition-all dark:bg-emerald-600 dark:hover:bg-emerald-500"
            title="Unduh Formulir Permohonan Resmi (PDF)"
          >
            {downloading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileText className="w-4 h-4" />
            )}
            <span>{downloading ? 'Mengunduh Dokumen...' : 'Unduh Form Permohonan (PDF)'}</span>
          </button>
        </div>
      </div>

      {/* Main Details Card */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900 space-y-6">
        {/* Header Info */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-6 border-b border-slate-100 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="font-mono text-xs font-extrabold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 rounded">
                {booking.bookingCode || booking.id.slice(0, 8).toUpperCase()}
              </span>
              <StatusBadge status={booking.status} />
              {booking.jenisKegiatan && (
                <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300">
                  {booking.jenisKegiatan}
                </span>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-slate-100">
              {booking.title}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Diajukan pada: {formatDateIndo(booking.createdAt || booking.date)}
            </p>
          </div>
        </div>

        {/* Section 1: Rincian Jadwal & Ruangan */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 dark:bg-slate-800/50 dark:border-slate-700/60 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Jadwal Peminjaman</span>
            </h3>
            <div className="space-y-1.5 text-xs">
              <p className="font-bold text-slate-800 dark:text-slate-200">
                {formatDateIndo(booking.date)}
              </p>
              <p className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span>Pukul {booking.startTime} - {booking.endTime} WIB</span>
              </p>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 dark:bg-slate-800/50 dark:border-slate-700/60 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Ruangan Kampus</span>
            </h3>
            <div className="space-y-1.5 text-xs">
              <p className="font-bold text-slate-800 dark:text-slate-200">
                {roomNames}
              </p>
              {booking.building && (
                <p className="text-slate-600 dark:text-slate-400">
                  Gedung {booking.building} {booking.floor ? `• Lantai ${booking.floor}` : ''}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Section 2: Identitas Pemohon */}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 dark:bg-slate-800/50 dark:border-slate-700/60 space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <User className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>Identitas Pemohon</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            <div>
              <span className="text-slate-400 block text-[11px]">Nama Lengkap</span>
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {booking.userName || currentUser?.name || '-'}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block text-[11px]">Unit / Fakultas</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {booking.userOrganization || booking.department || currentUser?.department || currentUser?.organization || '-'}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block text-[11px]">Kategori Kegiatan</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {booking.category || booking.jenisKegiatan || '-'}
              </span>
            </div>
          </div>
        </div>

        {/* Section 3: Fasilitas, Logistik, Catatan & Lampiran */}
        <div className="space-y-4">
          {((booking.additionalFacilities && booking.additionalFacilities.length > 0) ||
            (booking.logistik && booking.logistik.length > 0)) && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 dark:bg-slate-800/50 dark:border-slate-700/60 space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Fasilitas & Logistik Tambahan</span>
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {booking.additionalFacilities?.map((f, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center px-2 py-1 rounded-md bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    {f}
                  </span>
                ))}
                {booking.logistik?.map((item, idx) => (
                  <span
                    key={`log-${idx}`}
                    className="inline-flex items-center px-2 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-800 dark:text-emerald-300"
                  >
                    {item.jenisItem} ({item.jumlah} unit{item.catatan ? ` - ${item.catatan}` : ''})
                  </span>
                ))}
              </div>
            </div>
          )}

          {(booking.notes || booking.catatan) && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 dark:bg-slate-800/50 dark:border-slate-700/60 space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Catatan / Keterangan
              </span>
              <p className="text-xs text-slate-700 dark:text-slate-300">
                {booking.notes || booking.catatan}
              </p>
            </div>
          )}

          {(booking.dokumenUrl || booking.documentUrl || booking.attachmentUrl) && (
            <div className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-850">
              <div className="flex items-center gap-2.5">
                <FileSpreadsheet className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Lampiran Berkas Pendukung Pengajuan
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Dokumen proposal / surat pengantar izin kegiatan
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={downloadingAttachment}
                onClick={handleDownloadAttachment}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                {downloadingAttachment ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>Unduh Lampiran</span>
              </button>
            </div>
          )}
        </div>

        {/* Section 4: Audit Trail Jejak Persetujuan (Task 38) */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Jejak Verifikasi & Persetujuan (Audit Trail)</span>
            </h3>
            <button
              type="button"
              disabled={downloading}
              onClick={handleDownloadForm}
              className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline flex items-center gap-1"
            >
              <Download className="w-3 h-3" />
              <span>Unduh Formulir Lengkap (PDF)</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* 1. Pemohon */}
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/60 dark:bg-slate-800/40 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase text-emerald-700 dark:text-emerald-400">
                  1. Pemohon
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                  Diajukan
                </span>
              </div>
              <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                {booking.userName || currentUser?.name || 'Pemohon Kegiatan'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {booking.userOrganization || booking.department || currentUser?.department || 'Civitas YARSI'}
              </p>
              <p className="text-[10px] text-slate-400 font-mono">
                {formatDateIndo(booking.createdAt || booking.date)}
              </p>
            </div>

            {/* 2. Verifikator */}
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/60 dark:bg-slate-800/40 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase text-blue-700 dark:text-blue-400">
                  2. Verifikator
                </span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                  booking.status === 'APPROVED' || booking.status === 'VERIFIED'
                    ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                }`}>
                  {booking.status === 'APPROVED' || booking.status === 'VERIFIED'
                    ? 'Terverifikasi'
                    : 'Menunggu'}
                </span>
              </div>
              <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                {booking.lpfApprovedBy || 'Tim Layanan Pengelolaan Fasilitas (LPF)'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {booking.lpfApprovedAt ? `Diverifikasi: ${formatDateIndo(booking.lpfApprovedAt)}` : 'Pemeriksaan Teknis & Kelayakan Ruangan'}
              </p>
              {booking.lpfNotes && (
                <p className="text-[10px] italic text-slate-600 dark:text-slate-400 border-l-2 border-blue-400 pl-1.5">
                  "{booking.lpfNotes}"
                </p>
              )}
            </div>

            {/* 3. Approver */}
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/60 dark:bg-slate-800/40 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase text-emerald-800 dark:text-emerald-300">
                  3. Approver
                </span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                  booking.status === 'APPROVED'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : booking.status === 'REJECTED'
                    ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                }`}>
                  {booking.status === 'APPROVED'
                    ? 'Disetujui'
                    : booking.status === 'REJECTED'
                    ? 'Ditolak'
                    : 'Menunggu'}
                </span>
              </div>
              <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                {booking.approvedByName || booking.yayasanApprovedBy || 'Pimpinan Universitas / Wadek II'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {booking.yayasanApprovedAt ? `Disetujui: ${formatDateIndo(booking.yayasanApprovedAt)}` : 'Persetujuan Final Hak Penggunaan Ruangan'}
              </p>
              {booking.yayasanNotes && (
                <p className="text-[10px] italic text-slate-600 dark:text-slate-400 border-l-2 border-emerald-400 pl-1.5">
                  "{booking.yayasanNotes}"
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* QR Modal for Approved Bookings */}
      {showQrModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-xl border border-slate-200 dark:border-slate-800 text-center">
            <h3 className="text-base font-black text-slate-900 dark:text-slate-100">
              QR Code Akses & Verifikasi Ruangan
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tunjukkan QR Code ini kepada petugas keamanan atau teknisi gedung saat memasuki ruangan.
            </p>
            <div className="flex justify-center p-4 bg-white rounded-2xl border border-slate-200 dark:border-slate-700 shadow-inner inline-block mx-auto">
              <QRCodeSVG
                value={verificationUrl}
                size={180}
                level="M"
                fgColor="#006A4E"
              />
            </div>
            <div className="text-center font-mono text-xs font-bold text-slate-600 dark:text-slate-300">
              {booking.bookingCode || booking.id}
            </div>
            <button
              type="button"
              onClick={() => setShowQrModal(false)}
              className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs transition-colors"
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
