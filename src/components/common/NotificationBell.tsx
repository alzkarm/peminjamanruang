'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Bell, Clock, ArrowRight, CheckCheck, Inbox } from 'lucide-react';
import { useAppStore } from '@/lib/store';

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'baru saja';
  if (mins < 60) return `${mins} mnt lalu`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} jam lalu`;
  const days = Math.floor(hours / 24);
  return `${days} hari lalu`;
}

export function NotificationBell({ isHome = false }: { isHome?: boolean }) {
  const {
    currentUser,
    notifications,
    unreadNotifications,
    queuePending,
    queueAwaitingApproval,
    fetchNotifications,
    markNotificationRead,
    markNotificationsRead,
  } = useAppStore();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const isGuest = !currentUser || currentUser.role === 'guest';

  useEffect(() => {
    if (isGuest) return;
    fetchNotifications().catch(() => undefined);
    const t = setInterval(() => {
      fetchNotifications().catch(() => undefined);
    }, 60000);
    return () => clearInterval(t);
  }, [fetchNotifications, isGuest, currentUser?.id]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    if (open) document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  if (isGuest) return null;

  const staff = currentUser?.role === 'admin' || currentUser?.role === 'superadmin';
  const notifHref = (n: { bookingId?: string | null; title: string }) =>
    staff && /menunggu|antrean|approval|verifikasi/i.test(n.title) ? '/admin/approvals' : '/dashboard';

  const handleOpen = () => {
    setOpen((v) => !v);
  };

  const handleMarkAllRead = async () => {
    await markNotificationsRead();
  };

  const showActionCard = staff && (queuePending > 0 || queueAwaitingApproval > 0);

  return (
    <div ref={ref} className="relative">
      {/* Bell Trigger Button - Position & Icon Preserved */}
      <button
        type="button"
        onClick={handleOpen}
        aria-label="Notifikasi pengajuan"
        aria-expanded={open}
        className={`relative flex min-h-11 min-w-11 items-center justify-center rounded-xl border p-2.5 transition-colors ${
          isHome
            ? 'border-white/10 bg-white/[0.07] text-emerald-100 hover:bg-white/[0.12]'
            : 'border-slate-200 bg-white text-slate-600 shadow-sm hover:border-emerald-300 hover:text-yarsi-primary dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
        }`}
      >
        <Bell className="h-5 w-5" />
        {unreadNotifications > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white shadow-xs">
            {unreadNotifications > 9 ? '9+' : unreadNotifications}
          </span>
        )}
      </button>

      {/* Popover Dropdown */}
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-84 sm:w-96 max-w-[92vw] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
          {/* Header Popover: Clean single row with title + unread counter + mark all read button */}
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-900 dark:text-white">Notifikasi</span>
              {unreadNotifications > 0 ? (
                <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-600 border border-rose-200/80 dark:bg-rose-500/10 dark:border-rose-500/30 dark:text-rose-400">
                  {unreadNotifications} baru
                </span>
              ) : (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                  Semua terbaca
                </span>
              )}
            </div>

            {unreadNotifications > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300 transition-colors"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Tandai sudah dibaca</span>
              </button>
            )}
          </div>

          {/* Action Highlight Card (Separate Interactive Card for Pending Approvals) */}
          {showActionCard && (
            <div className="p-3 bg-slate-50/70 border-b border-slate-100 dark:bg-slate-800/40 dark:border-slate-800">
              <div className="rounded-xl border border-amber-200 bg-amber-50/90 p-3 shadow-2xs dark:border-amber-500/30 dark:bg-amber-500/10">
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <span className="flex h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
                      <p className="text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-400">
                        Perlu Tindakan
                      </p>
                    </div>
                    <p className="text-xs font-bold text-amber-950 dark:text-amber-100 leading-snug">
                      {currentUser?.role === 'superadmin'
                        ? `${queuePending} verifikasi · ${queueAwaitingApproval} approval final`
                        : `${queuePending} pengajuan menunggu verifikasi`}
                    </p>
                    <p className="text-[11px] text-amber-700 dark:text-amber-300/80 mt-0.5">
                      Segera proses permohonan antrean peminjaman
                    </p>
                  </div>
                  <Link
                    href="/admin/approvals"
                    onClick={() => setOpen(false)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1.5 text-[11px] font-bold text-white shadow-xs hover:bg-amber-700 transition-colors active:scale-95"
                  >
                    <span>Antrean</span>
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            </div>
          )}

          {/* Notification Items List with Scroll Container */}
          <div className="max-h-[380px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-slate-200 hover:[&::-webkit-scrollbar-thumb]:bg-slate-300 dark:[&::-webkit-scrollbar-thumb]:bg-slate-700 dark:hover:[&::-webkit-scrollbar-thumb]:bg-slate-600 [&::-webkit-scrollbar-thumb]:rounded-full">
            {notifications.length === 0 ? (
              <div className="px-4 py-10 text-center space-y-2">
                <Inbox className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600" />
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300">Belum Ada Notifikasi</p>
                <p className="text-[11px] text-slate-400 dark:text-slate-500 max-w-[240px] mx-auto leading-relaxed">
                  Status terbaru pengajuan (verifikasi, persetujuan, dan jadwal) akan muncul di sini.
                </p>
              </div>
            ) : (
              notifications.map((n) => {
                const isUnread = !n.isRead;

                return (
                  <Link
                    key={n.id}
                    href={notifHref(n)}
                    onClick={() => {
                      void markNotificationRead(n.id);
                      setOpen(false);
                    }}
                    className={`block p-3.5 sm:p-4 transition-colors cursor-pointer group ${
                      isUnread
                        ? 'bg-emerald-50/20 hover:bg-emerald-50/40 dark:bg-emerald-500/5 dark:hover:bg-slate-800/60'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      {/* Unread indicator dot */}
                      <div className="pt-1 shrink-0">
                        {isUnread ? (
                          <span className="block h-2 w-2 rounded-full bg-emerald-500 dark:bg-emerald-400 ring-4 ring-emerald-500/20" />
                        ) : (
                          <span className="block h-2 w-2 rounded-full bg-slate-300 dark:bg-slate-700" />
                        )}
                      </div>

                      {/* Content */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p
                            className={`text-xs leading-snug line-clamp-1 ${
                              isUnread
                                ? 'font-bold text-slate-900 dark:text-white'
                                : 'font-medium text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {n.title}
                          </p>
                          <span className="shrink-0 text-[10px] text-slate-400 dark:text-slate-500">
                            {timeAgo(n.createdAt)}
                          </span>
                        </div>

                        <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                          {n.message}
                        </p>
                      </div>
                    </div>
                  </Link>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
