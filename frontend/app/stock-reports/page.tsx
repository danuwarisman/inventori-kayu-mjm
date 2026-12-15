'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Eye,
  FileDown,
  ChevronDown,
  Inbox,
  X,
} from 'lucide-react';
import { formatDateID } from '@/lib/dates';
import { downloadCsv, downloadExcel, exportToPdf } from '@/lib/export';
import useSessionUser from '@/lib/useSessionUser';
import { useGlobalSearch } from '@/lib/useGlobalSearch';
import { stockReportsApi, getApiErrorMessage } from '@/lib/api';
import type { StockReportPlank } from '@/lib/api';
import Pagination from '@/components/Pagination';
import ErrorBanner from '@/components/ErrorBanner';
import { StockReportItem, StockStatus } from '@/types/stock-report';

const PAGE_SIZE = 10;

/** Format angka m³ gaya Indonesia: 1000 → "1.000", 2.5 → "2,5". */
const formatVolume = (value: number) =>
  Number(value || 0).toLocaleString('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  });

const getStockStatus = (available: number, total: number): StockStatus => {
  if (available <= 0) return 'Out of Stock';
  if (available < total) return 'Low Stock';
  return 'Available';
};

export default function StockReportsPage() {
  const user = useSessionUser();
  const globalSearch = useGlobalSearch();
  const isManager = user?.role === 'manager';

  const [stocks, setStocks] = useState<StockReportItem[]>([]);
  const [stockPlanks, setStockPlanks] = useState<StockReportPlank[]>([]);
  const [stockPlanksByPallet, setStockPlanksByPallet] = useState<
    Map<string, StockReportPlank[]>
  >(new Map());
  const [selectedPallet, setSelectedPallet] = useState<{
    id: string;
    volume: number;
    jumlahPlank: number;
    planks: StockReportPlank[];
  } | null>(null);
  const [summary, setSummary] = useState<
    Awaited<ReturnType<typeof stockReportsApi.summary>> | null
  >(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [isLoadingStocks, setIsLoadingStocks] = useState(false);

  const fetchStocks = useCallback(async () => {
    setIsLoadingStocks(true);
    try {
      const items = await stockReportsApi.list();

      const mapped: StockReportItem[] = items.map((palet) => {
        const readyPlanks = palet.detailPlank.filter((plank) => plank.siapJual);
        const dimensionPlanks = readyPlanks.length > 0
          ? readyPlanks
          : palet.detailPlank;

        const getRange = (values: number[]) => {
          if (values.length === 0) return '-';
          const min = Math.min(...values);
          const max = Math.max(...values);
          return min === max ? `${min} cm` : `${min}-${max} cm`;
        };

        const thicknessValues = dimensionPlanks.map((plank) => plank.ketebalan);
        const widthValues = dimensionPlanks.map((plank) => plank.lebar);
        const lengthValues = dimensionPlanks.map((plank) => plank.panjang);

        const thickness = thicknessValues[0] ?? 0;
        const width = widthValues[0] ?? 0;
        const length = lengthValues[0] ?? 0;

        return {
          id_palet: `PAL-${palet.idPalet}`,
          id_log: `PAL-${palet.idPalet}`,
          sortimen: palet.sortimen,
          grade: palet.grade,
          thickness,
          width,
          length,
          thicknessRange: getRange(thicknessValues),
          widthRange: getRange(widthValues),
          lengthRange: getRange(lengthValues),
          dimensions: `${thickness}cm x ${width}cm x ${length}cm`,
          volume: palet.totalVolumeSiapJual,
          availablePlanks: palet.jumlahSiapJual,
          totalPlanks: palet.jumlahPlank,
          status: getStockStatus(readyPlanks.length, palet.jumlahPlank),
          date: palet.tanggalSticking
            ? new Date(palet.tanggalSticking).toISOString().split('T')[0]
            : '',
        };
      });

      setStocks(mapped);
      setStockPlanks(items.flatMap((palet) => palet.detailPlank));
      setStockPlanksByPallet(
        new Map(
          items.map((palet) => [
            `PAL-${palet.idPalet}`,
            palet.detailPlank,
          ])
        )
      );

      try {
        const summaryData = await stockReportsApi.summary();
        setSummary(summaryData);
      } catch {
        setSummary(null);
      }
      setPageError(null);
    } catch (err) {
      setPageError(
        getApiErrorMessage(err, 'Gagal memuat laporan stok dari server.')
      );
    } finally {
      setIsLoadingStocks(false);
    }
  }, []);

  const [sortimenFilter, setSortimenFilter] = useState('All Sortimen');
  const [gradeFilter, setGradeFilter] = useState('All Grade');
  const gradeOptions = Array.from(
    new Set(stocks.map((item) => item.grade).filter(Boolean))
  ).sort();
  const sortimenOptions = Array.from(
    new Set(stocks.map((item) => item.sortimen).filter(Boolean))
  ).sort();

  const stockByThicknessGrade = Array.from(
    stockPlanks
      .filter((plank) => plank.siapJual)
      .reduce((groups, plank) => {
        const key = `${plank.ketebalan}-${plank.grade}`;
        const current = groups.get(key) ?? {
          ketebalan: plank.ketebalan,
          grade: plank.grade,
          jumlahPapan: 0,
          totalVolume: 0,
        };

        current.jumlahPapan += 1;
        current.totalVolume += Number(plank.volume) || 0;
        groups.set(key, current);

        return groups;
      }, new Map<string, {
        ketebalan: number;
        grade: string;
        jumlahPapan: number;
        totalVolume: number;
      }>())
      .values()
  ).sort(
    (a, b) =>
      a.ketebalan - b.ketebalan ||
      a.grade.localeCompare(b.grade)
  );

  const [dateFilter, setDateFilter] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    fetchStocks();
  }, [fetchStocks]);

  const handleRetryLoad = () => {
    setPageError(null);
    fetchStocks();
  };

  const getPlankCount = (item: StockReportItem) => {
    const total = item.totalPlanks ?? 0;
    const available = item.availablePlanks ?? 0;
    return `${available}/${total}`;
  };

  const filteredStocks = stocks.filter((item) => {
    const matchesSortimen =
      sortimenFilter === 'All Sortimen' || item.sortimen === sortimenFilter;
    const matchesGrade =
      gradeFilter === 'All Grade' || item.grade === gradeFilter;
    const matchesDate = !dateFilter || item.date === dateFilter;
    const q = globalSearch.trim().toLowerCase();
    const matchesGlobal =
      !q ||
      (item.id_palet ?? "").toLowerCase().includes(q) ||
      item.sortimen.toLowerCase().includes(q) ||
      item.grade.toLowerCase().includes(q) ||
      item.status.toLowerCase().includes(q);
    return matchesSortimen && matchesGrade && matchesDate && matchesGlobal;
  });

  const totalPages = Math.max(1, Math.ceil(filteredStocks.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedStocks = filteredStocks.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  const buildExportDocument = () => {
    const rows = filteredStocks.map((item) => [
      item.id_palet ?? '-',
      item.sortimen,
      item.thicknessRange,
      item.lengthRange,
      item.widthRange,
      item.grade,
      getPlankCount(item),
      `${Number(item.volume).toFixed(3)} m³`,
      item.status,
    ]);

    return {
      title: 'Laporan Stok Kayu',
      subtitle: `Tanggal: ${
        dateFilter ? formatDateID(dateFilter) : 'Semua'
      } | Sortimen: ${
        sortimenFilter === 'All Sortimen' ? 'Semua' : sortimenFilter
      } | Grade: ${gradeFilter === 'All Grade' ? 'Semua' : gradeFilter}`,
      sections: [
        {
          title: 'Rekap Tahapan Produksi',
          columns: ['Tahap', 'Jumlah', 'Volume (m³)'],
          rows: summary
            ? [
                [
                  'Log',
                  `${formatVolume(summary.subtotalLog.jumlah)} log`,
                  formatVolume(summary.subtotalLog.volume),
                ],
                [
                  'Pra Dry Kiln',
                  `${formatVolume(summary.subtotalPraDryKiln.jumlah)} papan`,
                  formatVolume(summary.subtotalPraDryKiln.volume),
                ],
                [
                  'Papan Kering (Siap Jual)',
                  `${formatVolume(summary.totalSiapJual)} papan`,
                  formatVolume(summary.totalVolumeSiapJual),
                ],
              ]
            : [],
        },
        {
          title: 'Data Stok Kayu',
          columns: [
            'ID Palet',
            'Sortimen',
            'Ketebalan',
            'Panjang',
            'Lebar',
            'Grade',
            'Jumlah Papan',
            'Volume Siap Jual',
            'Status Stok',
          ],
          rows,
        },
      ],
    };
  };

  const handleExportPdf = () => exportToPdf(buildExportDocument());
  const handleExportCsv = () => downloadCsv('laporan-stok-kayu', buildExportDocument());
  const handleExportExcel = () => downloadExcel('laporan-stok-kayu', buildExportDocument());

  const getStatusBadge = (status: StockStatus) => {
    switch (status) {
      case 'Available':
        return 'bg-green-700 text-white';
      case 'Low Stock':
        return 'bg-amber-600 text-white';
      case 'Out of Stock':
        return 'bg-red-700 text-white';
      default:
        return 'bg-stone-500 text-white';
    }
  };

  return (
    <div className="flex flex-col gap-5 p-6 max-w-[1440px] mx-auto font-sans">
      <section className="p-4 bg-white rounded-lg border border-stone-300 flex flex-wrap justify-between items-center gap-4 shadow-2xs">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-green-700 tracking-tight whitespace-nowrap">
              Search wood type...
            </span>
            <div className="relative">
              <select
                value={sortimenFilter}
                onChange={(e) => {
                  setSortimenFilter(e.target.value);
                  setPage(1);
                }}
                className="appearance-none pr-8 pl-3 py-1.5 text-xs text-green-700 font-medium bg-white rounded border border-stone-300 focus:outline-none focus:border-green-700 cursor-pointer"
              >
                <option value="All Sortimen">All Sortimen</option>
                {sortimenOptions.map((sortimen) => (
                  <option key={sortimen} value={sortimen}>
                    {sortimen}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-stone-500 absolute right-2.5 top-2.5 pointer-events-none" />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-green-700 tracking-tight whitespace-nowrap">
              Grade
            </span>
            <div className="relative">
              <select
                value={gradeFilter}
                onChange={(e) => {
                  setGradeFilter(e.target.value);
                  setPage(1);
                }}
                className="appearance-none pr-8 pl-3 py-1.5 text-xs text-green-700 font-medium bg-white rounded border border-stone-300 focus:outline-none focus:border-green-700 cursor-pointer"
              >
                <option value="All Grade">All Grade</option>
                {gradeOptions.map((grade) => (
                  <option key={grade} value={grade}>
                    {grade}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-stone-500 absolute right-2.5 top-2.5 pointer-events-none" />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-green-700 tracking-tight whitespace-nowrap">
              Date:
            </span>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => {
                setDateFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-1.5 text-xs text-green-700 font-medium bg-white rounded border border-stone-300 focus:outline-none focus:border-green-700"
            />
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
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-4 py-2 bg-white hover:bg-stone-100 border border-stone-300 rounded text-xs font-semibold text-green-700 flex items-center gap-2 transition-colors cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5 text-green-700" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="px-4 py-2 bg-white hover:bg-stone-100 border border-stone-300 rounded text-xs font-semibold text-green-700 flex items-center gap-2 transition-colors cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5 text-green-700" />
            <span>Export Excel</span>
          </button>
        </div>
      </section>

      {pageError && (
        <ErrorBanner
          title="Gagal memuat data stok"
          message={pageError}
          onRetry={handleRetryLoad}
          retryLabel="Muat Ulang"
        />
      )}

      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <div className="p-4 bg-white rounded-lg border border-stone-200 shadow-2xs">
          <p className="text-xs font-semibold text-stone-500 uppercase">Total Palet</p>
          <p className="mt-2 text-2xl font-bold text-green-700">
            {summary?.totalPalet ?? '-'}
          </p>
        </div>

        <div className="p-4 bg-white rounded-lg border border-stone-200 shadow-2xs">
          <p className="text-xs font-semibold text-stone-500 uppercase">Total Papan</p>
          <p className="mt-2 text-2xl font-bold text-green-700">
            {summary?.totalPlank ?? '-'}
          </p>
        </div>

        <div className="p-4 bg-white rounded-lg border border-stone-200 shadow-2xs">
          <p className="text-xs font-semibold text-stone-500 uppercase">Papan Siap Jual</p>
          <p className="mt-2 text-2xl font-bold text-green-700">
            {summary?.totalSiapJual ?? '-'}
          </p>
        </div>

        <div className="p-4 bg-white rounded-lg border border-stone-200 shadow-2xs">
          <p className="text-xs font-semibold text-stone-500 uppercase">Volume Siap Jual</p>
          <p className="mt-2 text-2xl font-bold text-green-700">
            {summary
              ? `${formatVolume(summary.totalVolumeSiapJual)} m³`
              : '-'}
          </p>
        </div>

        <div className="p-4 bg-white rounded-lg border border-stone-200 shadow-2xs">
          <p className="text-xs font-semibold text-stone-500 uppercase">Subtotal Log</p>
          <p className="mt-2 text-2xl font-bold text-green-700">
            {summary ? `${formatVolume(summary.subtotalLog.volume)} m³` : '-'}
          </p>
          <p className="mt-1 text-xs text-stone-500">
            {summary ? `${formatVolume(summary.subtotalLog.jumlah)} log` : ''}
          </p>
        </div>

        <div className="p-4 bg-white rounded-lg border border-stone-200 shadow-2xs">
          <p className="text-xs font-semibold text-stone-500 uppercase">Subtotal Pra Dry Kiln</p>
          <p className="mt-2 text-2xl font-bold text-green-700">
            {summary ? `${formatVolume(summary.subtotalPraDryKiln.volume)} m³` : '-'}
          </p>
          <p className="mt-1 text-xs text-stone-500">
            {summary ? `${formatVolume(summary.subtotalPraDryKiln.jumlah)} papan` : ''}
          </p>
        </div>
      </section>

      <section className="p-4 bg-white rounded-[10px] border border-stone-200 shadow-2xs flex flex-col gap-3">
        <div>
          <h2 className="text-sm font-bold text-green-700">
            Rekap Stok per Ketebalan dan Grade
          </h2>
          <p className="text-xs text-stone-500 mt-1">
            Ringkasan papan siap jual berdasarkan hasil Dry Kiln
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-green-700 text-green-700 font-bold uppercase tracking-wider">
                <th className="py-3 px-3 text-center">Ketebalan</th>
                <th className="py-3 px-3 text-center">Grade</th>
                <th className="py-3 px-3 text-center">Jumlah Papan</th>
                <th className="py-3 px-3 text-center">Total Volume</th>
              </tr>
            </thead>
            <tbody>
              {stockByThicknessGrade.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-stone-400">
                    Belum ada papan siap jual.
                  </td>
                </tr>
              ) : (
                stockByThicknessGrade.map((item) => (
                  <tr
                    key={`${item.ketebalan}-${item.grade}`}
                    className="border-b border-stone-100 text-green-700"
                  >
                    <td className="py-3 px-3 text-center">{item.ketebalan} cm</td>
                    <td className="py-3 px-3 text-center">{item.grade}</td>
                    <td className="py-3 px-3 text-center">{item.jumlahPapan}</td>
                    <td className="py-3 px-3 text-center">
                      {formatVolume(item.totalVolume)} m³
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="p-4 bg-white rounded-[10px] border border-stone-200 shadow-2xs flex flex-col gap-3">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-green-700 text-green-700 font-bold uppercase tracking-wider">
                <th className="py-3 px-3 text-center">ID PALET</th>
                <th className="py-3 px-3 text-center">KETEBALAN</th>
                <th className="py-3 px-3 text-center">PANJANG</th>
                <th className="py-3 px-3 text-center">LEBAR</th>
                <th className="py-3 px-3 text-center">TOTAL VOLUME</th>
                <th className="py-3 px-3 text-center">GRADE</th>
                <th className="py-3 px-3 text-center">STAGE</th>
                <th className="py-3 px-3 text-center">DETAIL</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {isLoadingStocks ? (
                <tr>
                  <td colSpan={8} className="py-14 text-center text-stone-400">
                    Memuat data stok...
                  </td>
                </tr>
              ) : filteredStocks.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-14 text-center">
                    <div className="flex flex-col items-center justify-center gap-2 text-stone-400">
                      <Inbox className="w-8 h-8 stroke-[1.5]" />
                      <p className="text-sm font-semibold text-stone-600">
                        Belum ada laporan stok kayu
                      </p>
                      <p className="text-xs text-stone-400">
                        Belum ada data stok dari proses Dry Kiln.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedStocks.map((item) => (
                  <tr
                    key={item.id_log}
                    className="text-green-700 hover:bg-stone-50 transition-colors"
                  >
                    <td className="py-3 px-3 text-center font-mono font-medium whitespace-nowrap">{item.id_palet ?? '-'}</td>
                    <td className="py-3 px-3 text-center whitespace-nowrap">{item.thicknessRange}</td>
                    <td className="py-3 px-3 text-center whitespace-nowrap">{item.lengthRange}</td>
                    <td className="py-3 px-3 text-center whitespace-nowrap">{item.widthRange}</td>
                    <td className="py-3 px-3 text-center font-medium whitespace-nowrap">{formatVolume(item.volume)} m³</td>
                    <td className="py-3 px-3 text-center">
                      <span className="inline-block px-2 py-0.5 border border-green-700 rounded-xs text-[11px] font-semibold">{item.grade}</span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
                        {item.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedPallet({
                            id: item.id_palet ?? '-',
                            volume: Number(item.volume),
                            jumlahPlank: (stockPlanksByPallet.get(item.id_palet ?? '') ?? []).length,
                            planks:
                              stockPlanksByPallet.get(item.id_palet ?? '') ?? [],
                          })
                        }
                        className="p-1 text-green-700 hover:bg-green-100/70 rounded inline-flex cursor-pointer"
                        title={`Lihat detail plank ${item.id_palet ?? ''}`}
                        aria-label={`Lihat detail plank ${item.id_palet ?? ''}`}
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          page={currentPage}
          pageSize={PAGE_SIZE}
          totalItems={filteredStocks.length}
          totalCount={stocks.length}
          onPageChange={setPage}
        />
      </section>

      {selectedPallet && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/40 backdrop-blur-xs">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="stock-pallet-detail-title"
            className="relative w-full max-w-[1000px] p-5 bg-orange-50 rounded-[10px] border border-stone-300 shadow-xl flex flex-col gap-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex justify-between items-center pb-2 border-b border-stone-300/60">
              <h2
                id="stock-pallet-detail-title"
                className="text-stone-800 text-xl font-bold"
              >
                Detail Palet Dry-Kiln ({selectedPallet.id})
              </h2>
              <button
                type="button"
                onClick={() => setSelectedPallet(null)}
                className="p-1 text-stone-500 hover:text-stone-900"
                aria-label="Tutup detail plank"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 bg-white/80 rounded-[10px] border border-stone-800/80 text-xs overflow-x-auto">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
                <div className="flex flex-col gap-1">
                  <label className="font-semibold text-green-700">ID PALET</label>
                  <div className="h-10 px-4 flex items-center bg-white border border-stone-900 rounded font-mono font-medium text-green-700">
                    {selectedPallet.id}
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="font-semibold text-green-700">JUMLAH PLANK</label>
                  <div className="h-10 px-4 flex items-center bg-white border border-stone-900 rounded font-medium text-green-700">
                    {selectedPallet.jumlahPlank}
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="font-semibold text-green-700">TOTAL VOLUME</label>
                  <div className="h-10 px-4 flex items-center bg-white border border-stone-900 rounded font-medium text-green-700">
                    {formatVolume(selectedPallet.volume)} m³
                  </div>
                </div>
              </div>

              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-green-700 text-green-700 font-bold uppercase tracking-wider whitespace-nowrap">
                    <th className="py-2.5 px-2 text-center">ID LOG</th>
                    <th className="py-2.5 px-2 text-center">ID PLANK</th>
                    <th className="py-2.5 px-2 text-center">DIMENSI</th>
                    <th className="py-2.5 px-2 text-center">VOLUME</th>
                    <th className="py-2.5 px-2 text-center">GRADE</th>
                    <th className="py-2.5 px-2 text-center">STATUS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {selectedPallet.planks.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-stone-500">
                        Detail plank tidak tersedia untuk palet ini.
                      </td>
                    </tr>
                  ) : (
                    selectedPallet.planks.map((plank) => (
                      <tr key={plank.idPlank} className="text-green-700">
                        <td className="py-2 px-2 text-center font-mono">
                          {plank.kodeLog ?? '-'}
                        </td>
                        <td className="py-2 px-2 text-center font-mono">
                          {plank.kodePlank}
                        </td>
                        <td className="py-2 px-2 text-center whitespace-nowrap">
                          {plank.ketebalan}cm x {plank.lebar}cm x {plank.panjang}cm
                        </td>
                        <td className="py-2 px-2 text-center font-medium">
                          {formatVolume(plank.volume)} m³
                        </td>
                        <td className="py-2 px-2 text-center">{plank.grade}</td>
                        <td className="py-2 px-2 text-center">
                          {plank.statusKelayakan
                            ? plank.statusKelayakan.replace(/_/g, ' ')
                            : plank.siapJual
                              ? 'SIAP JUAL'
                              : 'BELUM SIAP JUAL'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
