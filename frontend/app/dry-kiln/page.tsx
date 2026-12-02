'use client';

import React, { useCallback, useState, useEffect } from 'react';
import { FileDown, Plus, ChevronDown } from 'lucide-react';
import { DryKilnItem } from '@/types/dry-kiln';
import { PraDryKilnBatch } from '@/types/pra-dry-kiln';
import DryKilnTable from '@/components/dry-kiln/DryKilnTable';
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
        setPraBatches(batches.filter((batch) => batch.stage === 'Pra-Dry Kiln'));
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
  const handleNewBatchSubmit = async (selectedBatch: PraDryKilnBatch) => {
    setIsNewBatchOpen(false);
    setPageError(null);

    try {
      const saved = await dryKilnApi.create({
        idPalet: selectedBatch.idPalet,
        date: toISODate(),
      });

      setItems((prev) => [saved, ...prev]);
      await fetchPraBatches();
    } catch (err) {
      setPageError(
        `Gagal memasukkan Palet ke Dry Kiln. ${getApiErrorMessage(
          err,
          'Silakan coba lagi.'
        )}`
      );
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
      />

      <NewBatchModal
        isOpen={isNewBatchOpen}
        batches={praBatches}
        onClose={() => setIsNewBatchOpen(false)}
        onSubmit={handleNewBatchSubmit}
      />


    </div>
  );
}

