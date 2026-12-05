'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useAppStore } from '@/lib/store';
import {
  Database,
  Building2,
  GraduationCap,
  PackageCheck,
  ShieldAlert,
  Layers,
} from 'lucide-react';
import { AdminRoomsView } from '@/components/admin/AdminRoomsView';
import { AdminFacultiesView } from '@/components/admin/AdminFacultiesView';
import { AdminFacilitiesView } from '@/components/admin/AdminFacilitiesView';

type MasterTab = 'rooms' | 'faculties' | 'facilities';

interface TabDefinition {
  id: MasterTab;
  label: string;
  shortLabel: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

const TABS: TabDefinition[] = [
  {
    id: 'rooms',
    label: 'Master Ruangan',
    shortLabel: 'Ruangan',
    description: 'Kapasitas, Tipe Ruang & Status Ketersediaan',
    icon: Building2,
  },
  {
    id: 'faculties',
    label: 'Master Fakultas',
    shortLabel: 'Fakultas',
    description: 'Kode Unit, Fakultas, & Palet Denah CBT',
    icon: GraduationCap,
  },
  {
    id: 'facilities',
    label: 'Master Fasilitas',
    shortLabel: 'Fasilitas',
    description: 'Katalog Sarpras, Audio-Visual & Logistik',
    icon: PackageCheck,
  },
];

function MasterDataContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { currentUser } = useAppStore();
  const isSuperadmin = currentUser?.role === 'superadmin';

  const tabParam = searchParams.get('tab') as MasterTab | null;
  const initialTab: MasterTab =
    tabParam === 'faculties' || tabParam === 'facilities' ? tabParam : 'rooms';

  const [activeTab, setActiveTab] = useState<MasterTab>(initialTab);

  useEffect(() => {
    if (tabParam && ['rooms', 'faculties', 'facilities'].includes(tabParam)) {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  const handleSelectTab = (tabId: MasterTab) => {
    setActiveTab(tabId);
    const params = new URLSearchParams(window.location.search);
    params.set('tab', tabId);
    router.replace(`/admin/master-data?${params.toString()}`);
  };

  if (!isSuperadmin) {
    return (
      <div className="rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-white dark:bg-slate-900 p-8 text-center space-y-4">
        <ShieldAlert className="h-12 w-12 text-rose-500 dark:text-rose-400 mx-auto" />
        <h2 className="text-xl font-bold text-slate-800 dark:text-slate-200">Akses Dibatasi</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Konsolidasi Master Data hanya dapat diakses oleh akun dengan role <strong>Superadmin</strong>.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-[18px_4px_18px_18px] border border-slate-200/90 dark:border-slate-700 border-l-4 border-l-yarsi-primary bg-white dark:bg-slate-900 p-6 shadow-sm">
        <div>
          <div className="mb-2 inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-yarsi-primary dark:text-emerald-400">
            <Database className="w-4 h-4 text-yarsi-primary dark:text-emerald-400" />
            <span>Master Data Management · Superadmin</span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100">
            Konsolidasi Master Data Kampus
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Kelola master data referensi ruangan, fakultas, dan fasilitas sarpras secara terpusat melalui navigasi tab.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/30">
            <Layers className="w-3.5 h-3.5" />
            3 Modul Terpadu
          </span>
        </div>
      </div>

      {/* Segmented Tabs Navigation */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-700 p-2 shadow-sm">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectTab(tab.id)}
                className={`flex items-center gap-3 p-3.5 rounded-xl transition-all text-left ${
                  isActive
                    ? 'bg-yarsi-primary text-white shadow-md shadow-emerald-900/20 dark:bg-emerald-600'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-200'
                }`}
              >
                <div
                  className={`p-2 rounded-xl shrink-0 ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold uppercase tracking-wider truncate">
                    {tab.label}
                  </p>
                  <p
                    className={`text-[11px] truncate mt-0.5 ${
                      isActive
                        ? 'text-white/80'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {tab.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Panels */}
      <div className="tab-content transition-opacity duration-200">
        {activeTab === 'rooms' && (
          <div key="tab-rooms">
            <AdminRoomsView hideHeader={true} />
          </div>
        )}
        {activeTab === 'faculties' && (
          <div key="tab-faculties">
            <AdminFacultiesView hideHeader={true} />
          </div>
        )}
        {activeTab === 'facilities' && (
          <div key="tab-facilities">
            <AdminFacilitiesView hideHeader={true} />
          </div>
        )}
      </div>
    </div>
  );
}

export default function MasterDataPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-xs text-slate-500">
          Memuat modul Master Data...
        </div>
      }
    >
      <MasterDataContent />
    </Suspense>
  );
}
