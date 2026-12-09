'use client';

import React, { useMemo, useState } from 'react';
import { Inbox, Eye, X, Pencil, Trash2, CheckCircle2 } from 'lucide-react';
import { DryKilnItem } from '@/types/dry-kiln';
import { formatDateID } from '@/lib/dates';
import Pagination from '@/components/Pagination';

interface DryKilnTableProps {
  items: DryKilnItem[];
  totalCount: number;
  isManager?: boolean;
  canEdit?: boolean;
  onEdit?: (item: DryKilnItem) => void;
  onDelete?: (item: DryKilnItem) => void;
  onFinish?: (item: DryKilnItem) => void;
}

function formatDimensionRange(values: number[]): string {
  const valid = values.filter((value) => Number.isFinite(value) && value > 0);

  if (valid.length === 0) return '-';

  const min = Math.min(...valid);
  const max = Math.max(...valid);

  return min === max ? `${min}cm` : `${min}cm-${max}cm`;
}

export default function DryKilnTable({
  items,
  totalCount,
  isManager = false,
  canEdit = false,
  onEdit,
  onDelete,
  onFinish,
}: DryKilnTableProps) {
  const pageSize = 10;
  const [page, setPage] = useState(1);
  const [detailItem, setDetailItem] = useState<DryKilnItem | null>(null);

  // Satu record backend mewakili satu palet.
  const pallets = useMemo(
    () =>
      items.map((item) => {
        const planks = item.planks ?? [];

        return {
          item,
          palletId: item.id_palet || `PAL-${item.idPalet}`,
          thickness: formatDimensionRange(
            planks.length ? planks.map((plank) => plank.tinggi) : [item.tinggi],
          ),
          length: formatDimensionRange(
            planks.length ? planks.map((plank) => plank.panjang) : [item.panjang],
          ),
          width: formatDimensionRange(
            planks.length ? planks.map((plank) => plank.lebar) : [item.lebar],
          ),
        };
      }),
    [items],
  );

  const totalPages = Math.max(1, Math.ceil(pallets.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paginatedItems = pallets.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );

  return (
    <>
      <section className="p-4 bg-white rounded-[10px] border border-stone-200 shadow-2xs flex flex-col gap-3 font-sans">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-green-700 text-green-700 font-bold uppercase tracking-wider whitespace-nowrap">
                <th className="py-3 px-3 text-center">ID PALET</th>
                <th className="py-3 px-3 text-center">KETEBALAN</th>
                <th className="py-3 px-3 text-center">PANJANG</th>
                <th className="py-3 px-3 text-center">LEBAR</th>
                <th className="py-3 px-3 text-center">TOTAL VOLUME</th>
                <th className="py-3 px-3 text-center">GRADE</th>
                <th className="py-3 px-3 text-center">STAGE</th>
                <th className="py-3 px-3 text-center">DETAIL</th>
                {canEdit && <th className="py-3 px-3 text-center">AKSI</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {pallets.length === 0 ? (
                <tr>
                  <td colSpan={canEdit ? 9 : 8} className="py-14 text-center">
                    <div className="flex flex-col items-center justify-center gap-2 text-stone-400">
                      <Inbox className="w-8 h-8 stroke-[1.5]" />
                      <p className="text-sm font-semibold text-stone-600">
                        Belum ada palet di tahap Dry-Kiln
                      </p>
                      <p className="text-xs text-stone-400">
                        {isManager
                          ? 'Staf lapangan belum memasukkan palet ke proses oven.'
                          : 'Klik tombol "+ New Batch" untuk memasukkan palet ke proses oven.'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedItems.map(({ item, palletId, thickness, length, width }) => (
                  <tr
                    key={item.idOven}
                    className="text-green-700 hover:bg-stone-50 transition-colors"
                  >
                    <td className="py-3 px-3 text-center font-mono font-medium whitespace-nowrap">
                      {palletId}
                    </td>
                    <td className="py-3 px-3 text-center whitespace-nowrap">{thickness}</td>
                    <td className="py-3 px-3 text-center whitespace-nowrap">{length}</td>
                    <td className="py-3 px-3 text-center whitespace-nowrap">{width}</td>
                    <td className="py-3 px-3 text-center font-medium whitespace-nowrap">
                      {item.volume.toFixed(3)} m³
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className="inline-block px-2 py-0.5 border border-green-700 rounded-xs text-[11px] font-semibold">
                        {item.grade}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
                        {item.stage}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <button
                        type="button"
                        onClick={() => setDetailItem(item)}
                        className="p-1 text-green-700 hover:bg-green-100/70 rounded inline-flex cursor-pointer"
                        title="Lihat detail palet"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </td>
                    {canEdit && (
                      <td className="py-3 px-3 text-center">
                        <div className="inline-flex items-center justify-center gap-1.5">
                          {onEdit && (
                            <button
                              type="button"
                              onClick={() => onEdit(item)}
                              className="p-1 text-green-700 hover:bg-green-100/70 rounded inline-flex cursor-pointer"
                              title="Edit batch Dry Kiln"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {onFinish && String(item.stage).toLowerCase() !== 'finish drykiln' && (
                            <button
                              type="button"
                              onClick={() => onFinish(item)}
                              className="px-2 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded inline-flex items-center gap-1 cursor-pointer"
                              title="Selesaikan pengeringan (Finish Drykiln)"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Selesai</span>
                            </button>
                          )}
                          {onDelete && String(item.stage).toLowerCase() !== 'finish drykiln' && (
                            <button
                              type="button"
                              onClick={() => onDelete(item)}
                              className="p-1 text-red-600 hover:bg-red-100 rounded inline-flex cursor-pointer"
                              title="Hapus / Keluarkan dari Oven (hanya untuk koreksi, batch belum selesai)"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          page={currentPage}
          pageSize={pageSize}
          totalItems={pallets.length}
          totalCount={totalCount}
          onPageChange={setPage}
        />
      </section>

      {detailItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/40 backdrop-blur-xs">
          <div className="relative w-full max-w-[1000px] p-5 bg-orange-50 rounded-[10px] border border-stone-300 shadow-xl flex flex-col gap-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center pb-2 border-b border-stone-300/60">
              <h2 className="text-stone-800 text-xl font-bold">Detail Palet Dry-Kiln</h2>
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                className="p-1 text-stone-500 hover:text-stone-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 bg-white/80 rounded-[10px] border border-stone-800/80 text-xs overflow-x-auto">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
                <div className="flex flex-col gap-1">
                  <label className="font-semibold text-green-700">ID PALET</label>
                  <div className="h-10 px-4 flex items-center bg-white border border-stone-900 rounded font-mono font-medium text-green-700">
                    {detailItem.id_palet}
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="font-semibold text-green-700">JUMLAH PLANK</label>
                  <div className="h-10 px-4 flex items-center bg-white border border-stone-900 rounded font-medium text-green-700">
                    {detailItem.jumlahPlank}
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="font-semibold text-green-700">TOTAL VOLUME</label>
                  <div className="h-10 px-4 flex items-center bg-white border border-stone-900 rounded font-medium text-green-700">
                    {detailItem.volume.toFixed(3)} m³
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
                    <th className="py-2.5 px-2 text-center">STAGE</th>
                    <th className="py-2.5 px-2 text-center">TANGGAL</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {(detailItem.planks ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-stone-500">
                        Detail plank tidak tersedia.
                      </td>
                    </tr>
                  ) : (
                    detailItem.planks.map((plank) => (
                      <tr key={plank.idPlank} className="text-green-700">
                        <td className="py-2 px-2 text-center font-mono">
                          {plank.kodeLog ?? '-'}
                        </td>
                        <td className="py-2 px-2 text-center font-mono">
                          {plank.kodePlank}
                        </td>
                        <td className="py-2 px-2 text-center whitespace-nowrap">
                          {plank.tinggi}cm x {plank.lebar}cm x {plank.panjang}cm
                        </td>
                        <td className="py-2 px-2 text-center font-medium">
                          {plank.volume.toFixed(3)} m³
                        </td>
                        <td className="py-2 px-2 text-center">{plank.grade}</td>
                        <td className="py-2 px-2 text-center">{plank.stage}</td>
                        <td className="py-2 px-2 text-center text-stone-600">
                          {formatDateID(detailItem.date)}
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
    </>
  );
}
