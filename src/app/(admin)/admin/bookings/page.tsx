'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useAppStore } from '@/lib/store';
import { bookingsApi } from '@/lib/api';
import { Booking } from '@/lib/types';
import { StatusBadge } from '@/components/common/StatusBadge';
import { formatDateIndo } from '@/lib/utils';
import {
  CalendarDays,
  Search,
  Building2,
  Clock,
  User,
  FileText,
  Loader2,
  ExternalLink,
  ChevronRight,
  Filter,
} from 'lucide-react';

export default function AdminBookingsPage() {
  const { bookings, fetchBookings } = useAppStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  useEffect(() => {
    fetchBookings().catch(() => undefined);
  }, [fetchBookings]);

  const handleDownloadForm = async (bookingId: string) => {
    try {
      setDownloadingId(bookingId);
      await bookingsApi.downloadForm(bookingId);
    } catch (err: any) {
      alert(err.message || 'Gagal mengunduh form permohonan.');
    } finally {
      setDownloadingId(null);
    }
  };

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      const matchesSearch =
        !searchQuery ||
        b.bookingCode.toLowerCase().includes(searchQuery.toLowerCase()) ||
        b.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        b.userName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (b.userOrganization && b.userOrganization.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (b.roomName && b.roomName.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchesStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'PENDING' && (b.status === 'PENDING' || b.status === 'PENDING_LPF')) ||
        b.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [bookings, searchQuery, statusFilter]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-emerald-100/70 text-emerald-800 rounded-xl dark:bg-emerald-500/20 dark:text-emerald-300">
              <CalendarDays className="w-5 h-5" />
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-slate-100">
              Data Peminjaman Ruangan
            </h1>
          </div>
          <p className="text-xs text-slate-500 mt-1 dark:text-slate-400">
            Daftar lengkap seluruh permohonan peminjaman ruangan dengan dukungan multi-ruang dan unduh form resmi.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
          <span className="px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 dark:bg-slate-800 dark:border-slate-700">
            Total: <strong>{bookings.length}</strong> Peminjaman
          </span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari kode, nama pemohon, fakultas/unit, kegiatan..."
            className="w-full pl-10 pr-4 py-2.5 text-xs rounded-xl border border-slate-200 bg-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'ALL', label: 'Semua' },
            { id: 'PENDING', label: 'Menunggu' },
            { id: 'VERIFIED', label: 'Diverifikasi' },
            { id: 'APPROVED', label: 'Disetujui' },
            { id: 'REJECTED', label: 'Ditolak' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-2 text-xs font-bold rounded-xl transition-all ${
                statusFilter === tab.id
                  ? 'bg-yarsi-primary text-white shadow-sm dark:bg-emerald-600'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Bookings Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200/90 bg-slate-50/80 font-bold uppercase tracking-wider text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
              <tr>
                <th className="py-3.5 px-4">Kode & Kegiatan</th>
                <th className="py-3.5 px-4">Pemohon</th>
                <th className="py-3.5 px-4">Fakultas / Unit</th>
                <th className="py-3.5 px-4">Ruangan</th>
                <th className="py-3.5 px-4">Jadwal (WIB)</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredBookings.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400 dark:text-slate-500">
                    Tidak ada data peminjaman yang cocok dengan kriteria filter.
                  </td>
                </tr>
              ) : (
                filteredBookings.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/60 transition-colors dark:hover:bg-slate-800/40">
                    {/* Kode & Kegiatan */}
                    <td className="py-3 px-4 min-w-[200px]">
                      <div className="space-y-0.5">
                        <span className="font-mono font-bold text-slate-800 text-[11px] dark:text-slate-200">
                          {b.bookingCode}
                        </span>
                        <p className="font-semibold text-slate-900 line-clamp-2 dark:text-slate-100 leading-snug">
                          {b.title}
                        </p>
                      </div>
                    </td>

                    {/* Pemohon */}
                    <td className="py-3 px-4 min-w-[160px]">
                      <div>
                        <p className="font-bold text-slate-800 dark:text-slate-200">{b.userName}</p>
                        <p className="text-[11px] text-slate-500 font-mono dark:text-slate-400">
                          {b.userNimNidn || '-'}
                        </p>
                      </div>
                    </td>

                    {/* Fakultas / Unit */}
                    <td className="py-3 px-4 min-w-[140px]">
                      <span className="inline-block px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-medium text-[11px] dark:bg-slate-800 dark:text-slate-200">
                        {b.userOrganization || '-'}
                      </span>
                    </td>

                    {/* Ruangan (Multi-Ruangan Support) */}
                    <td className="py-3 px-4 min-w-[180px]">
                      {b.rooms && b.rooms.length > 1 ? (
                        <div className="flex flex-col gap-1">
                          <span className="text-[10px] font-bold text-emerald-700 uppercase dark:text-emerald-400">
                            {b.rooms.length} Ruangan Terpilih:
                          </span>
                          <div className="flex flex-wrap gap-1">
                            {b.rooms.map((r) => (
                              <span
                                key={r.id}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-900 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-200 dark:border-emerald-500/40"
                              >
                                <span>{r.name}</span>
                                <span className="text-slate-400 font-normal">Lt.{r.floor || 1}</span>
                              </span>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                          <Building2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>{b.roomName}</span>
                          <span className="text-slate-400 text-[11px]">Lt.{b.floor}</span>
                        </div>
                      )}
                    </td>

                    {/* Jadwal */}
                    <td className="py-3 px-4 min-w-[160px]">
                      <div className="space-y-0.5">
                        <p className="font-semibold text-slate-800 dark:text-slate-200">
                          {formatDateIndo(b.date)}
                        </p>
                        <p className="text-[11px] text-emerald-700 font-bold dark:text-emerald-400 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>{b.startTime} - {b.endTime} WIB</span>
                        </p>
                      </div>
                    </td>

                    {/* Status */}
                    <td className="py-3 px-4">
                      <StatusBadge status={b.status} size="sm" />
                    </td>

                    {/* Aksi */}
                    <td className="py-3 px-4 text-center min-w-[150px]">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          disabled={downloadingId === b.id}
                          onClick={() => handleDownloadForm(b.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 font-bold text-[11px] shadow-xs transition-all dark:bg-emerald-950/40 dark:border-emerald-600/50 dark:text-emerald-300 dark:hover:bg-emerald-900/50"
                          title="Unduh Form Permohonan Resmi (PDF)"
                        >
                          {downloadingId === b.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <FileText className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                          )}
                          <span>Unduh Form</span>
                        </button>

                        <Link
                          href={`/admin/approvals/${b.id}`}
                          className="inline-flex items-center justify-center p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                          title="Lihat Detail Permohonan"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
