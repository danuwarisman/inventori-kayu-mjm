'use client';

import { useEffect, useMemo, useState } from 'react';
import { FileDown, RefreshCw, Search } from 'lucide-react';
import ErrorBanner from '@/components/ErrorBanner';
import { getApiErrorMessage, stockReportsApi } from '@/lib/api';
import type { StockReportPlank } from '@/lib/api';
import { exportToPdf } from '@/lib/export';
import { formatDateID, toISODate } from '@/lib/dates';

interface AvailablePlank extends StockReportPlank {
  idPalet: number;
  sortimen: string;
}

type RangeValue = number | '';

export default function PermintaanPerusahaanPage() {
  const [planks, setPlanks] = useState<AvailablePlank[]>([]);
  const [search, setSearch] = useState('');
  const [grade, setGrade] = useState('Semua');
  const [thicknessMin, setThicknessMin] = useState<RangeValue>('');
  const [thicknessMax, setThicknessMax] = useState<RangeValue>('');
  const [widthMin, setWidthMin] = useState<RangeValue>('');
  const [widthMax, setWidthMax] = useState<RangeValue>('');
  const [lengthMin, setLengthMin] = useState<RangeValue>('');
  const [lengthMax, setLengthMax] = useState<RangeValue>('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    stockReportsApi
      .list()
      .then((pallets) => {
        if (cancelled) return;
        const available = pallets.flatMap((pallet) =>
          pallet.detailPlank
            .filter((plank) => plank.siapJual)
            .map((plank) => ({
              ...plank,
              idPalet: pallet.idPalet,
              sortimen: pallet.sortimen,
            }))
        );
        setPlanks(available);
        setPageError(null);
      })
      .catch((error) => {
        if (!cancelled) {
          setPageError(
            getApiErrorMessage(error, 'Gagal memuat plank siap jual dari server.')
          );
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const gradeOptions = useMemo(
    () => ['Semua', ...Array.from(new Set(planks.map((plank) => plank.grade))).sort()],
    [planks]
  );

  const filteredPlanks = useMemo(() => {
    const query = search.trim().toLowerCase();
    return planks.filter((plank) => {
      const matchesSearch =
        !query ||
        plank.kodePlank.toLowerCase().includes(query) ||
        plank.sortimen.toLowerCase().includes(query);
      const matchesGrade = grade === 'Semua' || plank.grade === grade;
      const matchesThickness =
        (thicknessMin === '' || plank.ketebalan >= thicknessMin) &&
        (thicknessMax === '' || plank.ketebalan <= thicknessMax);
      const matchesWidth =
        (widthMin === '' || plank.lebar >= widthMin) &&
        (widthMax === '' || plank.lebar <= widthMax);
      const matchesLength =
        (lengthMin === '' || plank.panjang >= lengthMin) &&
        (lengthMax === '' || plank.panjang <= lengthMax);

      return (
        matchesSearch &&
        matchesGrade &&
        matchesThickness &&
        matchesWidth &&
        matchesLength
      );
    });
  }, [
    planks,
    search,
    grade,
    thicknessMin,
    thicknessMax,
    widthMin,
    widthMax,
    lengthMin,
    lengthMax,
  ]);

  const handleExport = () => {
    setExportError(null);
    try {
      exportToPdf({
        title: 'Permintaan Perusahaan - Ketersediaan Kayu',
        subtitle: `Filter tebal ${thicknessMin || 'bebas'}–${thicknessMax || 'bebas'} cm, lebar ${widthMin || 'bebas'}–${widthMax || 'bebas'} cm, panjang ${lengthMin || 'bebas'}–${lengthMax || 'bebas'} cm · ${formatDateID(toISODate())}`,
        sections: [
          {
            title: `Plank siap jual (${filteredPlanks.length} item)`,
            columns: ['Kode Plank', 'Palet', 'Sortimen', 'Grade', 'T x L x P (cm)', 'Volume (m³)'],
            rows: filteredPlanks.map((plank) => [
              plank.kodePlank,
              `PAL-${plank.idPalet}`,
              plank.sortimen,
              plank.grade,
              `${plank.ketebalan} x ${plank.lebar} x ${plank.panjang}`,
              plank.volume.toFixed(4),
            ]),
          },
        ],
      });
    } catch (error) {
      setExportError(
        error instanceof Error ? error.message : 'Gagal mengekspor data permintaan.'
      );
    }
  };

  const handleRangeChange = (
    value: string,
    setter: (next: RangeValue) => void
  ) => {
    setter(value === '' ? '' : Number(value));
  };

  const handleRetry = () => {
    setIsLoading(true);
    setRefreshKey((key) => key + 1);
  };

  return (
    <main className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 p-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-stone-900">Permintaan Perusahaan</h1>
          <p className="mt-1 text-sm text-stone-500">
            Cari plank siap jual sesuai ketebalan dan ukuran, lalu ekspor hasilnya.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleRetry}
            disabled={isLoading}
            className="inline-flex h-9 items-center gap-2 rounded border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-700 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Muat Ulang
          </button>
          <button
            type="button"
            onClick={handleExport}
            disabled={filteredPlanks.length === 0}
            className="inline-flex h-9 items-center gap-2 rounded bg-green-700 px-3 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FileDown className="h-3.5 w-3.5" />
            Ekspor PDF
          </button>
        </div>
      </header>

      {pageError && (
        <ErrorBanner
          title="Gagal memuat data permintaan"
          message={pageError}
          onRetry={handleRetry}
          retryLabel="Muat Ulang"
        />
      )}
      {exportError && (
        <p role="alert" className="rounded border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {exportError}
        </p>
      )}

      <section className="grid gap-3 rounded-lg border border-stone-200 bg-white p-4 md:grid-cols-3">
        <label className="flex flex-col gap-1 text-xs font-medium text-stone-600">
          <span className="inline-flex items-center gap-1"><Search className="h-3.5 w-3.5" />Kode plank / sortimen</span>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Cari plank..."
            className="h-9 rounded border border-stone-300 px-3 text-sm"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-stone-600">
          Grade
          <select
            value={grade}
            onChange={(event) => setGrade(event.target.value)}
            className="h-9 rounded border border-stone-300 px-3 text-sm"
          >
            {gradeOptions.map((option) => <option key={option}>{option}</option>)}
          </select>
        </label>
        {[
          ['Ketebalan (cm)', thicknessMin, setThicknessMin, thicknessMax, setThicknessMax],
          ['Lebar (cm)', widthMin, setWidthMin, widthMax, setWidthMax],
          ['Panjang (cm)', lengthMin, setLengthMin, lengthMax, setLengthMax],
        ].map(([label, minValue, setMin, maxValue, setMax]) => (
          <fieldset key={label as string} className="flex flex-col gap-1">
            <legend className="text-xs font-medium text-stone-600">{label as string}</legend>
            <div className="flex gap-2">
              <input
                type="number"
                min="0"
                step="0.1"
                aria-label={`${label} minimum`}
                placeholder="Min"
                value={minValue as RangeValue}
                onChange={(event) => handleRangeChange(event.target.value, setMin as (next: RangeValue) => void)}
                className="h-9 min-w-0 flex-1 rounded border border-stone-300 px-3 text-sm"
              />
              <input
                type="number"
                min="0"
                step="0.1"
                aria-label={`${label} maksimum`}
                placeholder="Maks"
                value={maxValue as RangeValue}
                onChange={(event) => handleRangeChange(event.target.value, setMax as (next: RangeValue) => void)}
                className="h-9 min-w-0 flex-1 rounded border border-stone-300 px-3 text-sm"
              />
            </div>
          </fieldset>
        ))}
      </section>

      <section className="overflow-x-auto rounded-lg border border-stone-200 bg-white">
        <table className="w-full min-w-[760px] text-left text-xs">
          <thead className="bg-stone-50 text-stone-600">
            <tr>
              <th className="px-3 py-3">Kode Plank</th>
              <th className="px-3 py-3">Palet</th>
              <th className="px-3 py-3">Sortimen</th>
              <th className="px-3 py-3">Grade</th>
              <th className="px-3 py-3 text-center">Tebal</th>
              <th className="px-3 py-3 text-center">Lebar</th>
              <th className="px-3 py-3 text-center">Panjang</th>
              <th className="px-3 py-3 text-right">Volume (m³)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {isLoading ? (
              <tr><td colSpan={8} className="px-3 py-10 text-center text-stone-500">Memuat plank siap jual...</td></tr>
            ) : filteredPlanks.length === 0 ? (
              <tr><td colSpan={8} className="px-3 py-10 text-center text-stone-500">Tidak ada plank yang cocok dengan filter.</td></tr>
            ) : filteredPlanks.map((plank) => (
              <tr key={plank.idPlank}>
                <td className="px-3 py-2 font-mono text-green-800">{plank.kodePlank}</td>
                <td className="px-3 py-2">PAL-{plank.idPalet}</td>
                <td className="px-3 py-2">{plank.sortimen}</td>
                <td className="px-3 py-2">{plank.grade}</td>
                <td className="px-3 py-2 text-center">{plank.ketebalan}</td>
                <td className="px-3 py-2 text-center">{plank.lebar}</td>
                <td className="px-3 py-2 text-center">{plank.panjang}</td>
                <td className="px-3 py-2 text-right">{plank.volume.toFixed(4)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <p className="text-xs text-stone-500">
        Menampilkan {filteredPlanks.length} dari {planks.length} plank siap jual.
      </p>
    </main>
  );
}
