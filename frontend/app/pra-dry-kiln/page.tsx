'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { FileDown, Plus, ChevronDown, CheckCircle2, X, ArrowRight } from 'lucide-react';
import { praDryKilnApi, sawmillApi, getApiErrorMessage } from '@/lib/api';
import { PraDryKilnItem, PraDryKilnBatch, PraDryKilnStage } from '@/types/pra-dry-kiln';
import PlankTable from '@/components/pra-dry-kiln/PlankTable';
import BatchModal from '@/components/pra-dry-kiln/BatchModal';
import NewBatchModal from '@/components/pra-dry-kiln/NewBatchModal';
import ErrorBanner from '@/components/ErrorBanner';
import { PraDryKilnBatchFormData, PraDryKilnCreatePayload } from '@/types/pra-dry-kiln';
import { toISODate, formatDateID } from '@/lib/dates';
import { exportToPdf } from '@/lib/export';
import useSessionUser from '@/lib/useSessionUser';
import { can } from '@/lib/permissions';

export default function PraDryKilnPage() {
  // Role asli dari sesi login (Manager & Admin Kantor read-only)
  const user = useSessionUser();
  const isManager = user?.role === 'manager';
  const canCreate = can(user?.role, 'pra-dry-kiln:create');
  const canUpdate = can(user?.role, 'pra-dry-kiln:update');

  // State Data - now using backend API
  const [batches, setBatches] = useState<PraDryKilnBatch[]>([]);
  const [items, setItems] = useState<PraDryKilnItem[]>([]);
  const [pageError, setPageError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [transferSuccess, setTransferSuccess] = useState<string | null>(null);

  // Filter States
  const [dateFilter, setDateFilter] = useState('');
  const [sortimenFilter, setSortimenFilter] = useState('All Sortimen');

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isNewBatchOpen, setIsNewBatchOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'input' | 'edit'>('input');
  const [selectedItem, setSelectedItem] = useState<PraDryKilnItem | null>(null);
  const [selectedBatch, setSelectedBatch] = useState<PraDryKilnBatch | null>(null);

  // Fetch batches from backend API
  const fetchBatches = useCallback(async () => {
    try {
      const data = await praDryKilnApi.list();
      if (Array.isArray(data)) {
        setBatches(data);
        // Flatten planks from all batches for display
        const flattenedItems: PraDryKilnItem[] = data.flatMap((batch) =>
          batch.planks.map((plank) => ({
            idPalet: batch.idPalet,
            idOven: batch.idPalet,
            inDryKiln: batch.inDryKiln ?? false,
            id_plank: plank.kodePlank || `P-${plank.idPlank}`, 
            id_log: plank.kodeLog || `L-${batch.idPalet}`,
            sortimen: plank.sortimen || batch.sortimen || '-',
            panjang: Number(plank.panjang || 0),
            lebar: Number(plank.lebar || 0),
            tinggi: Number(plank.tinggi || 0),
            volume: Number(plank.volumePlank || 0),
            grade: plank.gradePapan as PraDryKilnItem['grade'],
            stage: (plank.stage || 'pra-drykiln') as PraDryKilnStage,
            date: batch.tanggalSticking,
          }))
        );
        setItems(flattenedItems);
        setPageError(null);
      }
    } catch (err) {
      setBatches([]);
      setItems([]);
      setPageError(
        getApiErrorMessage(
          err,
          'Gagal memuat data pra dry-kiln dari server. Periksa koneksi backend.'
        )
      );
    }
  }, [sortimenFilter, refreshKey]);

  useEffect(() => {
    fetchBatches();
  }, [fetchBatches]);

  const handleRetryLoad = () => {
    setPageError(null);
    setRefreshKey((key) => key + 1);
  };

  // Volume Calculation: T(cm) * W(cm) * L(cm) / 1.000.000 (mÂ³)
  const calculateVolume = (t: number, w: number, l: number): number => {
    return Number(((t * w * l) / 1000000).toFixed(3));
  };

  const handleOpenInput = (palletItem?: PraDryKilnItem) => {
    setModalMode('input');
    setSelectedItem(palletItem ?? null);
    setIsModalOpen(true);
  };

  const handleNewBatchSubmit = async (payload: PraDryKilnCreatePayload) => {
    setPageError(null);
    setTransferSuccess(null);

    try {
      const newBatch = await praDryKilnApi.create(payload);
      setIsNewBatchOpen(false);
      setRefreshKey((key) => key + 1);
      setTransferSuccess(
        `Palet ${newBatch.idPalet} berhasil dibuat dengan ${payload.idPlanks.length} Plank.`
      );
    } catch (err) {
      setPageError(
        `Gagal membuat Palet Pra Dry-Kiln. ${getApiErrorMessage(
          err,
          'Silakan periksa pilihan Plank dan coba lagi.'
        )}`
      );
    }
  };
  const handleDeletePalet = async (item: PraDryKilnItem) => {
    if (!item.idPalet) return;
    if (
      !window.confirm(
        `Yakin ingin menghapus Palet PAL-${item.idPalet}? Plank akan dikembalikan ke stage Sawmill.`
      )
    ) {
      return;
    }
    setPageError(null);
    setTransferSuccess(null);
    try {
      await praDryKilnApi.remove(item.idPalet);
      setRefreshKey((k) => k + 1);
      setTransferSuccess(`Palet PAL-${item.idPalet} berhasil dihapus.`);
    } catch (err) {
      setPageError(
        `Gagal menghapus palet. ${getApiErrorMessage(err, 'Silakan coba lagi.')}`
      );
    }
  };

  const handleOpenEdit = (item: PraDryKilnItem) => {
    setModalMode('edit');
    setSelectedItem(item);
    setIsModalOpen(true);
  };

  const handleModalSubmit = async (
    data: Omit<PraDryKilnItem, 'volume' | 'date'>
  ) => {
    const vol = calculateVolume(data.tinggi, data.lebar, data.panjang);

    if (modalMode === 'input') {
      const newItem: PraDryKilnItem = {
        ...data,
        volume: vol,
        date: toISODate(),
      };
      try {
        // For adding individual planks, we need to add to an existing palet
        if (selectedBatch) {
          const idPlank =
            data.idPlank ??
            (await sawmillApi
              .listPlanks()
              .then((planks) =>
                planks.find((p) => p.id_plank === data.id_plank)?.idPlank
              )
              .catch(() => undefined));
          if (!idPlank) {
            setPageError(
              `Plank ${data.id_plank} tidak ditemukan di data Sawmill. Muat ulang halaman lalu pilih ulang plank.`
            );
            return;
          }
          await praDryKilnApi.addPlank(selectedBatch.idPalet, idPlank);
          setRefreshKey((key) => key + 1);
        }
      } catch (err) {
        setPageError(
          `Gagal menyimpan data pra dry-kiln ${newItem.id_plank} ke server. ${getApiErrorMessage(
            err,
            'Silakan coba lagi.'
          )}`
        );
        return;
      }
    } else if (modalMode === 'edit' && selectedItem) {
      try {
        const idPlank =
          selectedItem.idPlank ??
          (await sawmillApi
            .listPlanks()
            .then((planks) =>
              planks.find((p) => p.id_plank === selectedItem.id_plank)?.idPlank
            )
            .catch(() => undefined));

        if (!idPlank) {
          setPageError(`Plank ${selectedItem.id_plank} tidak ditemukan untuk diubah.`);
          return;
        }

        await sawmillApi.updatePlank(idPlank, {
          gradePapan: data.grade,
          panjang: data.panjang,
          lebar: data.lebar,
          tinggi: data.tinggi,
        });
        setRefreshKey((key) => key + 1);
        setTransferSuccess(`Plank ${selectedItem.id_plank} berhasil diperbarui.`);
      } catch (err) {
        setPageError(
          `Gagal memperbarui plank. ${getApiErrorMessage(err, 'Silakan coba lagi.')}`
        );
      }
    }
  };

  const filteredItems = items.filter((item) => {
    const matchesSortimen =
      sortimenFilter === 'All Sortimen' || item.sortimen === sortimenFilter;
    const matchesDate = !dateFilter || item.date === dateFilter;
    return matchesSortimen && matchesDate;
  });

  const handleExportPdf = () => {
    const rows = filteredItems.map((item) => [
      item.id_plank,
      item.id_log,
      item.sortimen,
      `${item.tinggi}cm x ${item.lebar}cm x ${item.panjang}cm`,
      item.volume.toFixed(3),
      item.grade,
      item.stage,
      formatDateID(item.date),
    ]);

    exportToPdf({
      title: 'Laporan Data Pra Dry-Kiln',
      subtitle: `Tanggal: ${
        dateFilter ? formatDateID(dateFilter) : 'Semua'
      } | Sortimen: ${
        sortimenFilter === 'All Sortimen' ? 'Semua' : sortimenFilter
      }`,
      sections: [
        {
          title: 'Data Pra Dry-Kiln',
          columns: [
            'ID Plank',
            'ID Log',
            'Sortimen',
            'Dimensi (T x W x L)',
            'Volume (mÂ³)',
            'Grade',
            'Stage',
            'Tanggal',
          ],
          rows,
        },
      ],
    });
  };

  return (
    <div className="flex flex-col gap-5 p-6 max-w-[1440px] mx-auto font-sans">
      {/* Filter & Action Toolbar */}
      <section className="p-4 bg-white rounded-lg border border-stone-300 flex flex-wrap justify-between items-center gap-4 shadow-2xs">
        <div className="flex flex-wrap items-center gap-4">
          {/* Date Filter */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-green-700 tracking-tight whitespace-nowrap">
              Filter by Date:
            </span>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="px-3 py-1.5 text-xs text-green-700 font-medium bg-white rounded border border-stone-300 focus:outline-none focus:border-green-700"
            />
          </div>

          {/* Sortimen Filter */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-green-700 tracking-tight whitespace-nowrap">
              Log Sortimen
            </span>
            <div className="relative">
              <select
                value={sortimenFilter}
                onChange={(e) => setSortimenFilter(e.target.value)}
                className="appearance-none pr-8 pl-3 py-1.5 text-xs text-green-700 font-medium bg-white rounded border border-stone-300 focus:outline-none focus:border-green-700 cursor-pointer"
              >
                <option value="All Sortimen">All Sortimen</option>
                <option value="A5">A5</option>
                <option value="A4">A4</option>
                <option value="A3">A3</option>
                <option value="A2">A2</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-stone-500 absolute right-2.5 top-2.5 pointer-events-none" />
            </div>
          </div>
        </div>

        {/* Top Buttons */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportPdf}
            className="px-4 py-2 bg-red-50 hover:bg-red-100/70 border border-stone-300 rounded text-xs font-semibold text-green-700 flex items-center gap-2 transition-colors cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5 text-green-700" />
            <span>Export PDF</span>
          </button>

          {canCreate && (
            <button
              type="button"
              onClick={() => {
                setSelectedBatch(null);
                setIsNewBatchOpen(true);
              }}
              className="px-4 py-2 bg-green-700 hover:bg-green-800 rounded text-xs font-bold text-white flex items-center gap-2 transition-colors cursor-pointer shadow-2xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Batch</span>
            </button>
          )}
        </div>
      </section>

      {/* Banner Notifikasi Sukses Transfer ke Oven */}
      {transferSuccess && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-300 rounded-lg flex flex-wrap items-center justify-between gap-3 text-emerald-800 text-xs animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span className="font-semibold">{transferSuccess}</span>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/dry-kiln"
              className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded inline-flex items-center gap-1 transition-colors"
            >
              <span>Buka Dry-Kiln</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <button
              type="button"
              onClick={() => setTransferSuccess(null)}
              className="text-emerald-700 hover:text-emerald-900 p-0.5 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {pageError && (
        <ErrorBanner
          title="Gagal memproses data pra dry-kiln"
          message={pageError}
          onRetry={handleRetryLoad}
          retryLabel="Muat Ulang"
        />
      )}

      {/* Main Table Component */}
      <PlankTable
        items={filteredItems}
        totalCount={items.length}
        isManager={isManager}
        canEdit={canUpdate}
        onEdit={handleOpenEdit}
        onDelete={canUpdate ? handleDeletePalet : undefined}
        onAddPlank={canCreate ? (item) => {
          const batch = batches.find(b => b.idPalet === item.idOven);
          if (!batch) return;
          if (batch.inDryKiln) {
            setPageError(
              `Palet ${batch.kodePalet || `PAL-${batch.idPalet}`} sudah masuk proses Dry Kiln, jadi plank tidak bisa ditambah.`
            );
            return;
          }
          setSelectedBatch(batch);
          handleOpenInput(item);
        } : undefined}
      />

      {/* New Batch - creates a new palet in backend */}
      <NewBatchModal
        isOpen={isNewBatchOpen}
        onClose={() => setIsNewBatchOpen(false)}
        onSubmit={handleNewBatchSubmit}
      />

      {/* Input / Edit Plank Modal */}
      <BatchModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleModalSubmit}
        initialData={selectedItem}
        mode={modalMode}
        nextBatchIndex={items.length + 1}
        availableItems={items}
        selectedBatch={selectedBatch}
      />
    </div>
  );
}

