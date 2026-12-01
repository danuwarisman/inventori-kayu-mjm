'use client';

import React, { useCallback, useState, useEffect } from 'react';
import { FileDown, Plus, ChevronDown } from 'lucide-react';
import { DryKilnItem } from '@/types/dry-kiln';
import { PraDryKilnBatch } from '@/types/pra-dry-kiln';
import DryKilnTable from '@/components/dry-kiln/DryKilnTable';
import DryKilnModal from '@/components/dry-kiln/DryKilnModal';
import StageEditModal from '@/components/dry-kiln/StageEditModal';
import NewBatchModal from '@/components/dry-kiln/NewBatchModal';
import { toISODate, formatDateID } from '@/lib/dates';
import { exportToPdf } from '@/lib/export';
import useSessionUser from '@/lib/useSessionUser';
import { useGlobalSearch } from '@/lib/useGlobalSearch';
import { can } from '@/lib/permissions';
import { dryKilnApi, praDryKilnApi, getApiErrorMessage } from '@/lib/api';
import ErrorBanner from '@/components/ErrorBanner';

export default function DryKilnPage() {
  const user = useSessionUser();
  const globalSearch = useGlobalSearch();
  const isManager = user?.role === 'manager';
  const canCreate = can(user?.role, 'dry-kiln:create');
  const canUpdate = can(user?.role, 'dry-kiln:update');

  const [items, setItems] = useState<DryKilnItem[]>([]);
  const [praBatches, setPraBatches] = useState<PraDryKilnBatch[]>([]);
  const [, setLoading] = useState(false);
  const [dateFilter, setDateFilter] = useState('');
  const [sortimenFilter, setSortimenFilter] = useState('All Sortimen');
  const [pageError, setPageError] = useState<string | null>(null);

  const fetchDryKiln = useCallback(() => {
    return dryKilnApi
      .list({ sortimen: sortimenFilter, date: dateFilter })
      .then((data) => {
        if (Array.isArray(data)) {
          setItems(data);
        }
        setPageError(null);
      })
      .catch((err) => {
        setItems([]);
        setPageError(
          getApiErrorMessage(
            err,
            'Gagal memuat data dry kiln dari server. Periksa koneksi backend.'
          )
        );
      })
      .finally(() => {
        setLoading(false);
      });
  }, [sortimenFilter, dateFilter]);

  useEffect(() => {
    fetchDryKiln();
  }, [fetchDryKiln]);

  // Fetch pra-dry-kiln batches that are ready for dry kiln (status = finish pra-drykiln)
  const fetchPraBatches = useCallback(async () => {
    try {
      const batches = await praDryKilnApi.list({ status: 'finish pra-drykiln' });
      if (Array.isArray(batches)) {
        setPraBatches(batches);
      }
    } catch (err) {
      setPraBatches([]);
    }
  }, []);

  useEffect(() => {
    fetchPraBatches();
  }, [fetchPraBatches]);

  const handleRetryLoad = () => {
    setLoading(true);
    setPageError(null);
    fetchDryKiln();
  };

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isNewBatchOpen, setIsNewBatchOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'input' | 'edit'>('input');
  const [selectedItem, setSelectedItem] = useState<DryKilnItem | null>(null);
  const [stageEditItem, setStageEditItem] = useState<DryKilnItem | null>(null);

  const calculateVolume = (t: number, w: number, l: number): number => {
    return Number(((t * w * l) / 1000000).toFixed(3));
  };

  const handleOpenInput = () => {
    setModalMode('input');
    setSelectedItem(null);
    setIsModalOpen(true);
  };

  // Updated to accept a single palet (PraDryKilnBatch) and send it to dry kiln
  const handleNewBatchSubmit = async (selectedBatch: PraDryKilnBatch) => {
    setIsNewBatchOpen(false);
    setPageError(null);
    try {
      // Create dry kiln entry with the entire palet (id_palet)
      // The backend will handle expanding the palet into individual planks
      const saved = await dryKilnApi.create({
        id_palet: `PAL-${selectedBatch.idPalet}`,
        id_log: selectedBatch.planks[0]?.kodeLog || `L-${selectedBatch.idPalet}`,
        id_plank: selectedBatch.planks[0]?.kodePlank || `P-${selectedBatch.planks[0]?.idPlank}`,
        sortimen: 'A4', // Will be determined by backend from palet planks
        panjang: Number(selectedBatch.planks[0]?.panjang || 0),
        lebar: Number(selectedBatch.planks[0]?.lebar || 0),
        tinggi: Number(selectedBatch.planks[0]?.tinggi || 0),
        volume: selectedBatch.planks.reduce((sum, p) => sum + Number(p.volumePlank || 0), 0),
        grade: selectedBatch.planks[0]?.gradePapan as DryKilnItem['grade'] || 'Grade A',
        stage: 'in-drykiln',
        date: toISODate(),
      });
      setItems((prev) => [saved, ...prev]);
      
      // Update the pra-dry-kiln batch status to in-drykiln
      await praDryKilnApi.update(selectedBatch.idPalet, { statusPalet: 'in-drykiln' });
      fetchPraBatches(); // Refresh
    } catch (err) {
      setPageError(`Gagal memasukkan palet ke Dry-Kiln. ${getApiErrorMessage(err, 'Silakan coba lagi.')}`);
    }
  };

  const handleOpenEdit = (item: DryKilnItem) => {
    setStageEditItem(item);
  };

  const handleStageSave = async (stage: DryKilnItem['stage']) => {
    if (!stageEditItem?.idOven) return;
    try {
      const saved = await dryKilnApi.update(stageEditItem.idOven, { stage });
      setItems((prev) => prev.map((item) => item.id_plank === stageEditItem.id_plank ? { ...item, ...saved, stage } : item));
      setStageEditItem(null);
    } catch (err) {
      setPageError(`Gagal mengubah stage. ${getApiErrorMessage(err, 'Silakan coba lagi.')}`);
    }
  };

  const handleModalSubmit = async (
    data: Omit<DryKilnItem, 'volume' | 'date'>
  ) => {
    const vol = calculateVolume(data.tinggi, data.lebar, data.panjang);
    setPageError(null);

    if (modalMode === 'input') {
      const newItemPayload: DryKilnItem = {
        ...data,
        volume: vol,
        date: toISODate(),
      };

      try {
        const saved = await dryKilnApi.create(newItemPayload);
        setItems((prev) => [saved, ...prev]);
      } catch (err) {
        setPageError(
          `Gagal menyimpan batch dry kiln ${data.id_plank} ke server. Data tidak ditambahkan. ${getApiErrorMessage(
            err,
            'Silakan coba lagi.'
          )}`
        );
        return;
      }
    } else if (modalMode === 'edit' && selectedItem) {
      const updatedPayload = {
        ...data,
        volume: vol,
      };

      if (!selectedItem.idOven) {
        setPageError(
          'Data dry kiln ini belum tersimpan di server sehingga tidak dapat diperbarui.'
        );
        return;
      }

      try {
        const saved = await dryKilnApi.update(
          selectedItem.idOven,
          updatedPayload
        );
        setItems((prev) =>
          prev.map((item) =>
            item.id_plank === selectedItem.id_plank
              ? { ...item, ...saved }
              : item
          )
        );
      } catch (err) {
        setPageError(
          `Gagal memperbarui batch dry kiln ${data.id_plank} di server. Perubahan tidak disimpan. ${getApiErrorMessage(
            err,
            'Silakan coba lagi.'
          )}`
        );
        return;
      }
    }
  };

  const filteredItems = items.filter((item) => {
    const matchesSortimen =
      sortimenFilter === 'All Sortimen' || item.sortimen === sortimenFilter;
    const matchesDate = !dateFilter || item.date === dateFilter;
    const q = globalSearch.trim().toLowerCase();
    const matchesGlobal =
      !q ||
      item.id_plank.toLowerCase().includes(q) ||
      item.id_log.toLowerCase().includes(q) ||
      item.sortimen.toLowerCase().includes(q) ||
      item.grade.toLowerCase().includes(q) ||
      item.stage.toLowerCase().includes(q);
    return matchesSortimen && matchesDate && matchesGlobal;
  });

  const handleExportPdf = () => {
    const rows = filteredItems.map((item) => [
      item.id_log,
      item.id_plank,
      item.sortimen,
      `${item.tinggi}cm x ${item.lebar}cm x ${item.panjang}cm`,
      item.volume.toFixed(3),
      item.grade,
      item.stage,
      formatDateID(item.date),
    ]);

    exportToPdf({
      title: 'Laporan Data Dry Kiln',
      subtitle: `Tanggal: ${
        dateFilter ? formatDateID(dateFilter) : 'Semua'
      } | Sortimen: ${
        sortimenFilter === 'All Sortimen' ? 'Semua' : sortimenFilter
      }`,
      sections: [
        {
          title: 'Data Dry Kiln',
          columns: [
            'ID Log',
            'ID Plank',
            'Sortimen',
            'Dimensi (T x W x L)',
            'Volume (m³)',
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
      <section className="p-4 bg-white rounded-lg border border-stone-300 flex flex-wrap justify-between items-center gap-4 shadow-2xs">
        <div className="flex flex-wrap items-center gap-4">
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
              onClick={() => setIsNewBatchOpen(true)}
              className="px-4 py-2 bg-green-700 hover:bg-green-800 rounded text-xs font-bold text-white flex items-center gap-2 transition-colors cursor-pointer shadow-2xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Batch</span>
            </button>
          )}
        </div>
      </section>

      {pageError && (
        <ErrorBanner
          title="Gagal memproses data dry kiln"
          message={pageError}
          onRetry={handleRetryLoad}
          retryLabel="Muat Ulang"
        />
      )}

      <DryKilnTable
        items={filteredItems}
        totalCount={items.length}
        isManager={isManager}
        canEdit={canUpdate}
        onEdit={handleOpenEdit}
      />

      {stageEditItem && (
        <StageEditModal
          item={stageEditItem}
          onClose={() => setStageEditItem(null)}
          onSave={handleStageSave}
        />
      )}

      <NewBatchModal
        isOpen={isNewBatchOpen}
        batches={praBatches}
        onClose={() => setIsNewBatchOpen(false)}
        onSubmit={handleNewBatchSubmit}
      />

      <DryKilnModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleModalSubmit}
        initialData={selectedItem}
        mode={modalMode}
        nextBatchIndex={items.length + 1}
        availableItems={praBatches.flatMap(b => b.planks.map(p => ({
          id_plank: p.kodePlank || `P-${p.idPlank}`,
          id_log: p.kodeLog || `L-${b.idPalet}`,
          sortimen: 'A4',
          tinggi: Number(p.tinggi || 0),
          lebar: Number(p.lebar || 0),
          panjang: Number(p.panjang || 0),
          volume: Number(p.volumePlank || 0),
          grade: p.gradePapan as DryKilnItem['grade'],
          stage: (p.stage || 'finish pra-drykiln') as DryKilnItem['stage'],
          date: b.tanggalSticking,
        })))}
      />
    </div>
  );
}