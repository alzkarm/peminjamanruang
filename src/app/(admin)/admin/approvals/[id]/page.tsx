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
  Users,
  FileText,
  Loader2,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  RotateCcw,
  PackageCheck,
  Phone,
  Mail,
  Download,
  AlertCircle,
  Eye,
} from 'lucide-react';

export default function AdminBookingDetailPage() {
  const params = useParams();
  const router = useRouter();
  const bookingId = params?.id as string;
  const { bookings, fetchBookings, currentUser, approveBookingLPF, rejectBooking, returnBooking } = useAppStore();

  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [actionNotes, setActionNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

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

  const handleApprove = async () => {
    if (!booking) return;
    try {
      setIsSubmitting(true);
      await approveBookingLPF(booking.id, actionNotes || 'Disetujui.');
      await fetchBookings();
      alert('Permohonan berhasil disetujui / diverifikasi.');
    } catch (err: any) {
      alert(err.message || 'Gagal memproses persetujuan.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReject = async () => {
    if (!booking) return;
    if (!actionNotes.trim()) {
      alert('Mohon isi alasan penolakan.');
      return;
    }
    try {
      setIsSubmitting(true);
      await rejectBooking(booking.id, actionNotes);
      await fetchBookings();
      alert('Permohonan telah ditolak.');
    } catch (err: any) {
      alert(err.message || 'Gagal memproses penolakan.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReturn = async () => {
    if (!booking) return;
    if (!actionNotes.trim()) {
      alert('Mohon isi catatan perbaikan/revisi.');
      return;
    }
    try {
      setIsSubmitting(true);
      await returnBooking(booking.id, actionNotes);
      await fetchBookings();
      alert('Permohonan dikembalikan ke pemohon untuk revisi.');
    } catch (err: any) {
      alert(err.message || 'Gagal mengembalikan permohonan.');
    } finally {
      setIsSubmitting(false);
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
      <div className="p-8 text-center space-y-4 bg-white rounded-2xl border border-slate-200 dark:bg-slate-900 dark:border-slate-800">
        <AlertCircle className="w-12 h-12 text-slate-400 mx-auto" />
        <h2 className="text-lg font-bold text-slate-800 dark:text-slate-200">
          Permohonan Peminjaman Tidak Ditemukan
        </h2>
        <p className="text-xs text-slate-500">
          ID peminjaman "{bookingId}" tidak ditemukan dalam sistem.
        </p>
        <Link
          href="/admin/approvals"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-yarsi-primary text-white text-xs font-bold shadow-sm hover:bg-yarsi-dark transition-all dark:bg-emerald-600 dark:hover:bg-emerald-500"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Antrean Approval</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Top Bar Navigation */}
      <div className="flex items-center justify-between gap-4">
        <Link
          href="/admin/approvals"
          className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-emerald-700 transition-colors dark:text-slate-300 dark:hover:text-emerald-400"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Antrean Approval</span>
        </Link>

        {/* Task 35 Action Button */}
        <button
          type="button"
          disabled={downloading}
          onClick={handleDownloadForm}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-emerald-300 bg-emerald-600 text-white hover:bg-emerald-700 font-bold text-xs shadow-sm transition-all dark:border-emerald-500/50 dark:bg-emerald-600 dark:hover:bg-emerald-500"
        >
          {downloading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <FileText className="w-4 h-4" />
          )}
          <span>{downloading ? 'Mengunduh Dokumen...' : 'Unduh Form Permohonan (PDF)'}</span>
        </button>
      </div>

      {/* Main Card Header */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-extrabold text-slate-400">
                {booking.bookingCode}
              </span>
              <StatusBadge status={booking.status} />
              {booking.jenisKegiatan && (
                <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-emerald-100 text-yarsi-primary border border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-200 dark:border-emerald-500/40">
                  {booking.jenisKegiatan}
                </span>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 mt-1 dark:text-slate-100">
              {booking.title}
            </h1>
          </div>

          <div className="text-right text-xs text-slate-500 dark:text-slate-400">
            <p>Diajukan pada:</p>
            <p className="font-semibold text-slate-700 dark:text-slate-300">
              {formatDateIndo(booking.date)}
            </p>
          </div>
        </div>

        {/* 2-Column Grid Details */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
          {/* Kolom Kiri: Identitas Pemohon */}
          <div className="space-y-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <User className="w-4 h-4 text-emerald-600" />
              <span>Identitas Pemohon</span>
            </h2>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5 text-xs dark:bg-slate-800/60 dark:border-slate-700">
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Nama Lengkap</span>
                <span className="font-bold text-slate-900 text-sm dark:text-slate-100">{booking.userName}</span>
              </div>

              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">NIM / NIP</span>
                <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">{booking.userNimNidn || '-'}</span>
              </div>

              {/* Task 33: Fakultas / Unit Standardization */}
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Fakultas / Unit</span>
                <span className="inline-block px-2.5 py-1 mt-0.5 rounded-lg bg-white border border-slate-200 font-bold text-slate-800 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-200">
                  {booking.userOrganization || '-'}
                </span>
              </div>

              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Kontak Pemohon</span>
                <div className="flex flex-col gap-1 mt-0.5 text-slate-700 dark:text-slate-300">
                  <span className="flex items-center gap-1.5 font-medium">
                    <Phone className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{booking.userPhone || '-'}</span>
                  </span>
                  <span className="flex items-center gap-1.5 font-medium">
                    <Mail className="w-3.5 h-3.5 text-slate-500" />
                    <span>{booking.userEmail || '-'}</span>
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Kolom Kanan: Rincian Ruangan & Jadwal */}
          <div className="space-y-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-emerald-600" />
              <span>Ruangan & Waktu Pelaksanaan</span>
            </h2>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3 text-xs dark:bg-slate-800/60 dark:border-slate-700">
              {/* Task 32: Multi-Room Details */}
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold mb-1">
                  Daftar Ruangan Terpilih:
                </span>
                {booking.rooms && booking.rooms.length > 0 ? (
                  <div className="space-y-1.5">
                    {booking.rooms.map((r) => (
                      <div
                        key={r.id}
                        className="flex items-center justify-between p-2 rounded-lg bg-white border border-slate-200 dark:bg-slate-900 dark:border-slate-700"
                      >
                        <div className="flex items-center gap-2">
                          <Building2 className="w-4 h-4 text-emerald-600" />
                          <div>
                            <span className="font-bold text-slate-900 dark:text-slate-100">{r.name}</span>
                            <span className="text-slate-400 text-[11px] ml-1.5">Lantai {r.floor || 1}</span>
                          </div>
                        </div>
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          Kapasitas: {r.capacity} kursi
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200">
                    <Building2 className="w-4 h-4 text-emerald-600" />
                    <span>{booking.roomName} (Lt. {booking.floor})</span>
                  </div>
                )}
              </div>

              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Waktu Kegiatan</span>
                <p className="font-bold text-emerald-800 flex items-center gap-1.5 mt-0.5 dark:text-emerald-300">
                  <Clock className="w-4 h-4 text-emerald-600" />
                  <span>{formatDateIndo(booking.date)} • {booking.startTime} - {booking.endTime} WIB</span>
                </p>
              </div>

              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Estimasi Peserta</span>
                <p className="font-semibold text-slate-700 flex items-center gap-1 mt-0.5 dark:text-slate-300">
                  <Users className="w-3.5 h-3.5" />
                  <span>~{booking.estimatedAttendees || 0} orang</span>
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Deskripsi & Keterangan Opsional (Task 34) */}
        <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Deskripsi Kegiatan & Keterangan (Opsional)
          </h2>
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 text-xs text-slate-700 leading-relaxed dark:bg-slate-800/60 dark:border-slate-800 dark:text-slate-300">
            <p><strong>Deskripsi / Tujuan:</strong> {booking.description || '-'}</p>
            {booking.notes && (
              <p className="mt-1 text-slate-500"><strong>Catatan Tambahan:</strong> {booking.notes}</p>
            )}
          </div>
        </div>

        {/* Kebutuhan Fasilitas & Logistik (Task 31) */}
        {booking.logistik && booking.logistik.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <PackageCheck className="w-4 h-4 text-emerald-600" />
              <span>Fasilitas & Logistik Sarpras yang Diajukan (Master Data)</span>
            </h2>
            <div className="flex flex-wrap gap-2">
              {booking.logistik.map((item, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-900 border border-emerald-200 text-xs font-medium dark:bg-emerald-500/10 dark:text-emerald-200 dark:border-emerald-500/30"
                >
                  <span className="font-bold">{item.jenisItem}</span>
                  <span className="text-emerald-700 dark:text-emerald-400">({item.jumlah} unit)</span>
                  {item.catatan && <span className="text-slate-500 italic">— {item.catatan}</span>}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Tabel Jejak Verifikasi & Persetujuan (Task 35) */}
        <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Jejak Verifikasi & Persetujuan (Audit Trail)</span>
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Kolom 1 - Pengaju */}
            <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-1.5 text-xs dark:bg-slate-900 dark:border-slate-800">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">1. Pengaju Permohonan</span>
              <p className="font-bold text-slate-900 dark:text-slate-100">{booking.userName}</p>
              <p className="text-[11px] text-slate-500">Diajukan: {formatDateIndo(booking.date)}</p>
              <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/40">
                Diajukan & Terverifikasi Akun
              </span>
            </div>

            {/* Kolom 2 - Verifikator LPF */}
            <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-1.5 text-xs dark:bg-slate-900 dark:border-slate-800">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">2. Pemeriksa / Verifikator LPF</span>
              {booking.status === 'VERIFIED' || booking.status === 'APPROVED' ? (
                <>
                  <p className="font-bold text-slate-900 dark:text-slate-100">
                    {booking.verifiedByName || booking.lpfApprovedBy || 'Staf Bagian Fasilitas (LPF)'}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Status: <strong className="text-emerald-600">Diverifikasi</strong>
                  </p>
                  {booking.lpfNotes && (
                    <p className="text-[11px] italic text-slate-500">"{booking.lpfNotes}"</p>
                  )}
                </>
              ) : (
                <div className="py-2 text-slate-400 italic">
                  Menunggu Verifikasi Administrasi LPF
                </div>
              )}
            </div>

            {/* Kolom 3 - Penyetujui Final */}
            <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-1.5 text-xs dark:bg-slate-900 dark:border-slate-800">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">3. Penyetujui Final</span>
              {booking.status === 'APPROVED' ? (
                <>
                  <p className="font-bold text-emerald-800 dark:text-emerald-300">
                    {booking.approvedByName || booking.yayasanApprovedBy || 'Kepala LPF / Pejabat Berwenang'}
                  </p>
                  <p className="text-[11px] text-emerald-600 font-bold">
                    STATUS: APPROVED
                  </p>
                  <p className="text-[10px] text-slate-400">Tanda Tangan & QR Stamp Valid</p>
                </>
              ) : (
                <div className="py-2 text-slate-400 italic">
                  Menunggu Keputusan / Belum Disetujui
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Tindakan Approval / Keputusan Admin */}
        {(booking.status === 'PENDING' || booking.status === 'VERIFIED') && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Keputusan & Catatan Verifikasi:
            </h2>

            <textarea
              rows={2}
              value={actionNotes}
              onChange={(e) => setActionNotes(e.target.value)}
              placeholder="Tambahkan catatan verifikasi atau alasan bila ditolak/dikembalikan..."
              className="w-full p-3 text-xs rounded-xl border border-slate-200 bg-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleApprove}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition-all disabled:opacity-60"
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>
                  {currentUser?.role === 'superadmin' ? 'Setujui Final (Approve)' : 'Verifikasi Permohonan'}
                </span>
              </button>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleReturn}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 font-bold text-xs transition-colors dark:bg-amber-500/15 dark:border-amber-500/30 dark:text-amber-300"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Kembalikan untuk Revisi</span>
              </button>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleReject}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-rose-50 text-rose-600 border border-rose-300 font-bold text-xs transition-colors dark:bg-slate-900 dark:hover:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/30"
              >
                <XCircle className="w-4 h-4" />
                <span>Tolak Permohonan</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
