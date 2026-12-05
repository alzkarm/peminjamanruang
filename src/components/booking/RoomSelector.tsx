'use client';

import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Room } from '@/lib/types';
import {
  Building2,
  Check,
  ChevronDown,
  Search,
  Sparkles,
  Users,
  X,
  Layers,
  ShieldAlert,
  Lock,
} from 'lucide-react';

interface RoomSelectorProps {
  rooms: Room[];
  selectedRoomIds: string[];
  onChange: (roomIds: string[]) => void;
  disabled?: boolean;
  disabledMessage?: string;
  error?: boolean;
}

export function RoomSelector({
  rooms,
  selectedRoomIds,
  onChange,
  disabled = false,
  disabledMessage = 'Tentukan tanggal dan jam pelaksanaan terlebih dahulu untuk membuka pemilihan ruangan yang tersedia.',
  error = false,
}: RoomSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [floorFilter, setFloorFilter] = useState<string>('all');
  const containerRef = useRef<HTMLDivElement>(null);

  // Close dropdown on click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Selected room objects
  const selectedRooms = useMemo(() => {
    return rooms.filter((r) => selectedRoomIds.includes(r.id));
  }, [rooms, selectedRoomIds]);

  // Combined capacity of selected rooms
  const totalCapacity = useMemo(() => {
    return selectedRooms.reduce((acc, r) => acc + (r.capacity || 0), 0);
  }, [selectedRooms]);

  // Check if any selected room is special (Yayasan approval)
  const hasSpecialRoom = useMemo(() => {
    return selectedRooms.some((r) => r.isSpecialRoom);
  }, [selectedRooms]);

  // Distinct floors for filter tab
  const floorOptions = useMemo(() => {
    const floors = new Set<number>();
    rooms.forEach((r) => {
      if (typeof r.floor === 'number') floors.add(r.floor);
    });
    return Array.from(floors).sort((a, b) => a - b);
  }, [rooms]);

  // Filtered rooms list
  const filteredRooms = useMemo(() => {
    return rooms.filter((room) => {
      if (!room.isActive) return false;
      const matchSearch =
        room.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (room.code && room.code.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (room.building && room.building.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchFloor = floorFilter === 'all' || String(room.floor) === floorFilter;

      return matchSearch && matchFloor;
    });
  }, [rooms, searchQuery, floorFilter]);

  const toggleRoom = (roomId: string) => {
    if (disabled) return;
    if (selectedRoomIds.includes(roomId)) {
      onChange(selectedRoomIds.filter((id) => id !== roomId));
    } else {
      onChange([...selectedRoomIds, roomId]);
    }
  };

  const removeRoom = (roomId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (disabled) return;
    onChange(selectedRoomIds.filter((id) => id !== roomId));
  };

  const clearAll = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (disabled) return;
    onChange([]);
  };

  return (
    <div className="relative w-full" ref={containerRef}>
      {/* Header Label & Info */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
          Pilih Ruangan Kampus (Multi-Room) <span className="text-red-500">*</span>
        </label>

        {selectedRooms.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-[11px] font-semibold text-emerald-800 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/50">
              <Users className="w-3 h-3 text-emerald-600" />
              Total Kapasitas: {totalCapacity} Kursi
            </span>
            <button
              type="button"
              onClick={clearAll}
              className="text-[11px] font-medium text-slate-500 hover:text-red-600 transition-colors"
            >
              Reset ({selectedRooms.length})
            </button>
          </div>
        )}
      </div>

      {/* Main Selector Box */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => !disabled && setIsOpen((prev) => !prev)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            !disabled && setIsOpen((prev) => !prev);
          }
        }}
        className={`w-full min-h-[50px] p-2.5 rounded-2xl border transition-all text-left flex items-center justify-between gap-2 cursor-pointer ${
          error
            ? 'border-red-500 ring-2 ring-red-500/20 bg-red-50/20 dark:bg-rose-950/10'
            : isOpen
            ? 'border-yarsi-primary ring-2 ring-yarsi-primary/20 bg-white dark:bg-slate-900 shadow-sm'
            : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900'
        } ${disabled ? 'opacity-60 cursor-not-allowed bg-slate-100 dark:bg-slate-800' : ''}`}
      >
        <div className="flex-1 flex flex-wrap gap-1.5 items-center">
          {selectedRooms.length === 0 ? (
            disabled ? (
              <div className="flex items-center gap-2 text-slate-400 text-xs sm:text-sm px-1 py-0.5 italic">
                <Lock className="w-4 h-4 text-amber-500/80 shrink-0" />
                <span>{disabledMessage}</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-slate-400 text-xs sm:text-sm px-1 py-0.5">
                <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                <span>Klik untuk memilih satu atau beberapa ruangan sekaligus...</span>
              </div>
            )
          ) : (
            selectedRooms.map((room) => (
              <span
                key={room.id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-semibold bg-emerald-50 text-emerald-900 border border-emerald-200 shadow-xs dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800/60 transition-all hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
              >
                <span className="truncate max-w-[200px]">{room.name}</span>
                {room.capacity ? (
                  <span className="text-[10px] text-emerald-700 dark:text-emerald-300/80 font-normal">
                    ({room.capacity}p)
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={(e) => removeRoom(room.id, e)}
                  aria-label={`Hapus ${room.name}`}
                  className="rounded-full p-0.5 hover:bg-emerald-200/80 dark:hover:bg-emerald-800 text-emerald-800 dark:text-emerald-300 transition-colors"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0 pl-1 text-slate-400">
          {selectedRooms.length > 0 && (
            <span className="text-[11px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded-lg dark:bg-emerald-900/60 dark:text-emerald-300">
              {selectedRooms.length}
            </span>
          )}
          <ChevronDown
            className={`w-4 h-4 transition-transform duration-200 ${isOpen ? 'rotate-180 text-emerald-700' : ''}`}
          />
        </div>
      </div>

      {/* Special Room Notice if any special room selected */}
      {hasSpecialRoom && (
        <div className="mt-1.5 flex items-center gap-2 p-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] dark:bg-amber-950/30 dark:border-amber-800/40 dark:text-amber-300">
          <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Salah satu ruangan yang Anda pilih adalah <strong>Ruangan Khusus</strong> (Auditorium / Senat). Permohonan ini otomatis memerlukan rekomendasi verifikasi LPF dan persetujuan final Sekretariat Yayasan YARSI.
          </span>
        </div>
      )}

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="absolute z-50 left-0 right-0 mt-2 rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden dark:bg-slate-900 dark:border-slate-700 animate-in fade-in-50 zoom-in-95 duration-150">
          {/* Search & Floor Filters */}
          <div className="p-3 border-b border-slate-100 bg-slate-50/80 dark:bg-slate-800/50 dark:border-slate-800 space-y-2">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Ketik nama ruang, kode, atau gedung..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-yarsi-primary dark:bg-slate-900 dark:border-slate-700 dark:text-slate-100"
                autoFocus
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Quick floor filters */}
            {floorOptions.length > 0 && (
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5 text-[11px] scrollbar-none">
                <span className="text-slate-400 flex items-center gap-1 shrink-0 font-medium mr-1">
                  <Layers className="w-3 h-3" /> Lantai:
                </span>
                <button
                  type="button"
                  onClick={() => setFloorFilter('all')}
                  className={`px-2 py-0.5 rounded-lg font-medium transition-colors shrink-0 ${
                    floorFilter === 'all'
                      ? 'bg-yarsi-primary text-white shadow-xs'
                      : 'bg-white text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  Semua
                </button>
                {floorOptions.map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFloorFilter(String(f))}
                    className={`px-2 py-0.5 rounded-lg font-medium transition-colors shrink-0 ${
                      floorFilter === String(f)
                        ? 'bg-yarsi-primary text-white shadow-xs'
                        : 'bg-white text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    Lt. {f}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Rooms Grid / List */}
          <div className="max-h-64 overflow-y-auto p-2 space-y-1">
            {filteredRooms.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                Tidak ada ruangan yang cocok dengan filter.
              </div>
            ) : (
              filteredRooms.map((room) => {
                const isSelected = selectedRoomIds.includes(room.id);
                return (
                  <div
                    key={room.id}
                    onClick={() => toggleRoom(room.id)}
                    className={`flex items-center justify-between p-2.5 rounded-xl text-xs cursor-pointer transition-all ${
                      isSelected
                        ? 'bg-emerald-50 text-emerald-900 border border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-700/60'
                        : 'hover:bg-slate-50 text-slate-800 dark:hover:bg-slate-800/60 dark:text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          isSelected
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold truncate">{room.name}</span>
                          {room.code && (
                            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                              {room.code}
                            </span>
                          )}
                          {room.isSpecialRoom && (
                            <span className="inline-flex items-center gap-0.5 text-[9.5px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.2 rounded dark:bg-amber-950/60 dark:text-amber-300">
                              <Sparkles className="w-2.5 h-2.5" /> Ruang Khusus
                            </span>
                          )}
                        </div>
                        <p className="text-[10.5px] text-slate-400 mt-0.5">
                          Lantai {room.floor}
                          {room.building ? ` • Gedung ${room.building}` : ''}
                          {room.capacity ? ` • Kapasitas: ${room.capacity} orang` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 pl-2">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-lg ${
                          isSelected
                            ? 'bg-emerald-200/80 text-emerald-900 dark:bg-emerald-800/80 dark:text-emerald-100'
                            : 'text-slate-400'
                        }`}
                      >
                        {isSelected ? 'Dipilih' : '+ Pilih'}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer note inside dropdown */}
          <div className="p-2.5 bg-slate-50 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between dark:bg-slate-800/60 dark:border-slate-800">
            <span>
              Terpilih: <strong>{selectedRooms.length} ruangan</strong>
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="px-3 py-1 bg-yarsi-primary text-white rounded-lg text-xs font-bold hover:bg-emerald-700 transition-colors shadow-xs"
            >
              Selesai
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
