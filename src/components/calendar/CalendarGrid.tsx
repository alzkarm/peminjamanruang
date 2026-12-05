'use client';

import React, { useState, useEffect } from 'react';
import { Room, Booking, AcademicBlock } from '@/lib/types';
import { EventDetailModal } from './EventDetailModal';
import { getJakartaDateString } from '@/lib/utils';
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  ArrowUpRight,
} from 'lucide-react';

interface CalendarGridProps {
  rooms: Room[];
  bookings: Booking[];
  academicBlocks?: AcademicBlock[];
  selectedDateStr?: string;
  hideHeader?: boolean;
  onSelectDate?: (dateStr: string) => void;
}

export function CalendarGrid({
  rooms,
  bookings,
  selectedDateStr,
  hideHeader = false,
  onSelectDate,
}: CalendarGridProps) {
  const todayStr = getJakartaDateString();
  const [todayYear, todayMonth] = todayStr.split('-').map(Number);
  const fallbackDate = new Date(`${todayStr}T00:00:00`);
  const initialDate = selectedDateStr ? new Date(`${selectedDateStr}T00:00:00`) : fallbackDate;
  const validInitialDate = !Number.isNaN(initialDate.getTime()) ? initialDate : fallbackDate;
  const [currentYear, setCurrentYear] = useState(validInitialDate.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(validInitialDate.getMonth());

  useEffect(() => {
    if (!selectedDateStr) return;
    const nextDate = new Date(`${selectedDateStr}T00:00:00`);
    if (!Number.isNaN(nextDate.getTime())) {
      setCurrentYear(nextDate.getFullYear());
      setCurrentMonth(nextDate.getMonth());
    }
  }, [selectedDateStr]);

  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const monthNames = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
  ];

  const handlePrevMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear(currentYear - 1);
    } else {
      setCurrentMonth(currentMonth - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear(currentYear + 1);
    } else {
      setCurrentMonth(currentMonth + 1);
    }
  };

  // Generate days in month
  const firstDayOfMonth = new Date(currentYear, currentMonth, 1).getDay(); // 0 is Sun
  const startingOffset = firstDayOfMonth === 0 ? 6 : firstDayOfMonth - 1; // 0 is Mon
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();

  const daysArray = [];
  for (let i = 0; i < startingOffset; i++) {
    daysArray.push(null);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    daysArray.push(d);
  }
  while (daysArray.length < 42) daysArray.push(null);

  const handleOpenBooking = (b: Booking) => {
    setSelectedBooking(b);
    setModalOpen(true);
  };

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-5 dark:border-slate-700 dark:bg-slate-900">
      {/* Month Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-yarsi-primary ring-1 ring-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-400 dark:ring-emerald-500/30">
            <CalendarIcon className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-yarsi-primary dark:text-emerald-400">Kalender bulanan</p>
            <h2 className="text-lg font-black tracking-tight text-slate-950 dark:text-slate-100">
              {monthNames[currentMonth]} {currentYear}
            </h2>
          </div>
        </div>

        <div className="grid grid-cols-[44px_1fr_44px] items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800">
          <button
            type="button"
            onClick={handlePrevMonth}
            aria-label="Bulan sebelumnya"
            className="flex min-h-11 items-center justify-center rounded-lg text-slate-700 hover:bg-white hover:text-yarsi-primary hover:shadow-sm dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-emerald-400"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setCurrentYear(todayYear);
              setCurrentMonth(todayMonth - 1);
            }}
            className="min-h-11 rounded-lg px-3 text-sm font-bold text-yarsi-primary hover:bg-white hover:shadow-sm dark:text-emerald-400 dark:hover:bg-slate-800"
          >
            Bulan Ini
          </button>
          <button
            type="button"
            onClick={handleNextMonth}
            aria-label="Bulan berikutnya"
            className="flex min-h-11 items-center justify-center rounded-lg text-slate-700 hover:bg-white hover:text-yarsi-primary hover:shadow-sm dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-emerald-400"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Week Header - Google Calendar Style */}
      <div className="grid grid-cols-7 border-b border-slate-200 pb-2.5 text-center text-xs font-bold uppercase tracking-wider text-slate-600 dark:border-slate-700 dark:text-slate-300">
        {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((day, index) => (
          <div key={day} className={index > 4 ? 'text-amber-700 dark:text-amber-400' : ''}>
            {day}
          </div>
        ))}
      </div>

      {/* Calendar Month Grid - Google Calendar Style */}
      <div className="grid grid-cols-7 gap-px bg-slate-200 rounded-xl overflow-hidden border border-slate-200 dark:bg-slate-700 dark:border-slate-700">
        {daysArray.map((day, idx) => {
          if (day === null) {
            return (
              <div
                key={`empty-${idx}`}
                className="min-h-16 bg-slate-50/60 p-2 sm:min-h-[130px] dark:bg-slate-800/40"
              />
            );
          }

          const dateStr = `${currentYear}-${(currentMonth + 1)
            .toString()
            .padStart(2, '0')}-${day.toString().padStart(2, '0')}`;

          const isToday = dateStr === todayStr;
          const isPast = dateStr < todayStr;

          const dayBookings = bookings.filter(
            (b) =>
              b.date === dateStr &&
              // PENDING/APPROVED aktif; alias lama display-only ikut tampil sebagai antrean
              ['APPROVED', 'PENDING', 'PENDING_LPF', 'RECOMMENDED', 'RECOMMENDED_YAYASAN'].includes(b.status)
          );

          return (
            <div
              key={dateStr}
              onClick={() => onSelectDate?.(dateStr)}
              className={`flex min-h-16 flex-col justify-between p-2 sm:p-2.5 cursor-pointer transition-colors sm:min-h-[130px] ${
                isToday
                  ? 'bg-emerald-50/40 hover:bg-emerald-50/70 dark:bg-emerald-500/10 dark:hover:bg-emerald-500/20'
                  : isPast
                  ? 'bg-white/80 hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800/80'
                  : 'bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800/80'
              }`}
            >
              {/* Day Header with Google Calendar Circle */}
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectDate?.(dateStr);
                  }}
                  aria-label={`Lihat jadwal ${dateStr}, ${dayBookings.length} agenda`}
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                    isToday
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'text-slate-700 font-bold hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  {day}
                </button>

                {dayBookings.length > 0 && (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {dayBookings.length}
                  </span>
                )}
              </div>

              {/* Event Chips */}
              <div className="hidden sm:block space-y-1.5 my-1 overflow-hidden">
                {dayBookings.slice(0, 3).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenBooking(b);
                    }}
                    className={`block w-full truncate rounded-md px-2 py-1 text-left text-[11px] font-semibold border-l-2 shadow-2xs transition-colors ${
                      b.status === 'APPROVED'
                        ? 'border-emerald-600 bg-emerald-50 hover:bg-emerald-100 text-emerald-950 dark:bg-emerald-500/10 dark:hover:bg-emerald-500/20 dark:text-emerald-200'
                        : 'border-amber-500 bg-amber-50 hover:bg-amber-100 text-amber-950 dark:bg-amber-500/10 dark:hover:bg-amber-500/20 dark:text-amber-200'
                    }`}
                  >
                    <span className="font-mono font-bold">{b.startTime}</span>{' '}
                    <span>{b.roomName || 'Terjadwal'}</span>
                  </button>
                ))}

                {dayBookings.length > 3 && (
                  <span className="block text-left text-[10px] font-bold text-emerald-700 hover:underline pl-1 dark:text-emerald-400">
                    +{dayBookings.length - 3} lainnya
                  </span>
                )}
              </div>

              <div className="sm:hidden flex items-center justify-center">
                {dayBookings.length > 0 && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 inline-block" />
                )}
              </div>
            </div>
          );
        })}
      </div>

      <EventDetailModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        booking={selectedBooking}
      />
    </div>
  );
}
