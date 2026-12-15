'use client';

import React, { useCallback, useState, useEffect } from 'react';
import { FileDown, Plus, ChevronDown } from 'lucide-react';
import { DryKilnItem, DryKilnUpdatePayload, DryKilnHasilInput } from '@/types/dry-kiln';
import { PraDryKilnBatch } from '@/types/pra-dry-kiln';
import DryKilnTable from '@/components/dry-kiln/DryKilnTable';
import EditDryKilnModal from '@/components/dry-kiln/EditDryKilnModal';
import FinishDryKilnModal from '@/components/dry-kiln/FinishDryKilnModal';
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
      const batches = await praDryKilnApi.list();
      if (Array.isArray(batches)) {
        setPraBatches(
        batches.filter(
          (batch) =>
            batch.stage === 'Pra-Dry Kiln' && !batch.inDryKiln,
        ),
      );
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

  const [isNewBatchOpen, setIsNewBatchOpen] = useState(false);

  // Updated to accept a single palet (PraDryKilnBatch) and send it to dry kiln
  const handleNewBatchSubmit = async (
  selectedBatch: PraDryKilnBatch,
  selectedPlankIds: number[],
) => {
  setIsNewBatchOpen(false);
  setPageError(null);

  try {
    const saved = await dryKilnApi.create({
      idPalet: selectedBatch.idPalet,
      idPlanks: selectedPlankIds,
      date: toISODate(),
    });

    setItems((prev) => [saved, ...prev]);
    await fetchPraBatches();
  } catch (err) {
    setPageError(
      `Gagal memasukkan Palet ke Dry Kiln. ${getApiErrorMessage(
        err,
        'Silakan coba lagi.',
      )}`,
    );
  }
};
  
  const filteredItems = items.filter((item) => {
    const matchesSortimen =
      sortimenFilter === 'All Sortimen' || item.sortimen === sortimenFilter;
    const matchesDate = !dateFilter || item.date === dateFilter;
    const q = globalSearch.trim().toLowerCase();

    const matchesPlank =
      item.planks?.some(
        (plank) =>
          plank.kodePlank.toLowerCase().includes(q) ||
          (plank.kodeLog ?? '').toLowerCase().includes(q) ||
          String(plank.idPlank).includes(q),
      ) ?? false;

    const matchesGlobal =
      !q ||
      item.id_palet.toLowerCase().includes(q) ||
      item.sortimen.toLowerCase().includes(q) ||
      item.grade.toLowerCase().includes(q) ||
      item.stage.toLowerCase().includes(q) ||
      matchesPlank;

    return matchesSortimen && matchesDate && matchesGlobal;
  });

  const canEdit = can(user?.role, 'dry-kiln:update');
  const canDelete = can(user?.role, 'dry-kiln:delete');

  const [editingItem, setEditingItem] = useState<DryKilnItem | null>(null);
  const [finishingItem, setFinishingItem] = useState<DryKilnItem | null>(null);

  const handleUpdateItem = async (idOven: number, data: DryKilnUpdatePayload) => {
    setPageError(null);
    try {
      const saved = await dryKilnApi.update(idOven, data);
      setItems((prev) => prev.map((row) => (row.idOven === idOven ? saved : row)));
    } catch (err) {
      throw new Error(getApiErrorMessage(err, 'Gagal menyimpan perubahan.'));
    }
  };

  const handleFinishItem = (item: DryKilnItem) => {
    setFinishingItem(item);
  };

  const handleConfirmFinish = async (item: DryKilnItem, hasil: DryKilnHasilInput) => {
    setPageError(null);
    try {
      const saved = await dryKilnApi.update(item.idOven, {
        stage: 'finish drykiln',
        tanggalKeluar: toISODate(),
        kadarAir: hasil.kadarAir,
        statusKelayakan: hasil.statusKelayakan,
      });
      setItems((prev) => prev.map((row) => (row.idOven === item.idOven ? saved : row)));
      setFinishingItem(null);
    } catch (err) {
      setPageError(`Gagal menandai selesai. ${getApiErrorMessage(err, 'Silakan coba lagi.')}`);
    }
  };

  const handleDeleteItem = async (item: DryKilnItem) => {
    if (
      !window.confirm(
        `Hapus batch Dry-Kiln untuk ${item.id_palet}? Plank akan dikembalikan ke tahap Pra-Dry Kiln.`
      )
    ) {
      return;
    }
    setPageError(null);
    try {
      await dryKilnApi.delete(item.idOven);
      setItems((prev) => prev.filter((row) => row.idOven !== item.idOven));
      await fetchPraBatches();
    } catch (err) {
      setPageError(
        `Gagal menghapus batch Dry Kiln. ${getApiErrorMessage(err, 'Silakan coba lagi.')}`
      );
    }
  };

  const handleExportPdf = () => {
    const formatRange = (values: number[]) => {
      const valid = values.filter(
        (value) => Number.isFinite(value) && value > 0,
      );

      if (valid.length === 0) return '-';

      const min = Math.min(...valid);
      const max = Math.max(...valid);

      return min === max ? `${min} cm` : `${min}–${max} cm`;
    };

    const rows = filteredItems.map((item) => {
      const planks = item.planks ?? [];

      return [
        item.id_palet,
        item.sortimen,
        formatRange(planks.map((plank) => plank.tinggi)),
        formatRange(planks.map((plank) => plank.panjang)),
        formatRange(planks.map((plank) => plank.lebar)),
        Number(item.volume ?? 0).toFixed(3),
        item.grade,
        item.stage,
        String(item.jumlahPlank),
        formatDateID(item.date),
      ];
    });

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
            'ID Palet',
            'Sortimen',
            'Ketebalan',
            'Panjang',
            'Lebar',
            'Total Volume (m³)',
            'Grade',
            'Stage',
            'Jumlah Plank',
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
        canEdit={canEdit}
        onEdit={canEdit ? setEditingItem : undefined}
        onDelete={canDelete ? handleDeleteItem : undefined}
        onFinish={canEdit ? handleFinishItem : undefined}
      />

      <EditDryKilnModal
        isOpen={editingItem !== null}
        item={editingItem}
        onClose={() => setEditingItem(null)}
        onSubmit={handleUpdateItem}
      />

      <NewBatchModal
        isOpen={isNewBatchOpen}
        batches={praBatches}
        onClose={() => setIsNewBatchOpen(false)}
        onSubmit={handleNewBatchSubmit}
      />

      {finishingItem && (
        <FinishDryKilnModal
          item={finishingItem}
          onClose={() => setFinishingItem(null)}
          onSave={(hasil) => handleConfirmFinish(finishingItem, hasil)}
        />
      )}


    </div>
  );
}

