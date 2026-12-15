'use client';

import { useEffect, useMemo, useState, type SubmitEvent } from 'react';
import { Check, ChevronDown, X } from 'lucide-react';
import { PraDryKilnBatch } from '@/types/pra-dry-kiln';
import FormError from '@/components/FormError';
import { required } from '@/lib/validation';

interface NewBatchModalProps {
  isOpen: boolean;
  batches: PraDryKilnBatch[];
  onClose: () => void;
  onSubmit: (batch: PraDryKilnBatch, selectedPlankIds: number[]) => void;
}

export default function NewBatchModal({ isOpen, batches, onClose, onSubmit }: NewBatchModalProps) {
  const pallets = useMemo(() => {
    return batches
      .filter((batch) => !batch.inDryKiln)
      .map((batch) => ({
      idPalet: batch.idPalet,
      label: batch.kodePalet || `PAL-${batch.idPalet}`,
      batch,
      totalVolume: batch.planks.reduce((sum, p) => sum + Number(p.volumePlank || 0), 0),
      thickness: range(batch.planks.map((p) => Number(p.tinggi || 0))),
      length: range(batch.planks.map((p) => Number(p.panjang || 0))),
      width: range(batch.planks.map((p) => Number(p.lebar || 0))),
      grade: batch.grade,
      plankCount: batch.planks.length,
      }));
  }, [batches]);

  const [selectedIdPalet, setSelectedIdPalet] = useState<number | ''>('');
const [selectedPlankIds, setSelectedPlankIds] = useState<number[]>([]);

const selected = pallets.find((pallet) => pallet.idPalet === selectedIdPalet);

useEffect(() => {
  if (!selected) {
    setSelectedPlankIds([]);
    return;
  }

  const availablePlankIds = selected.batch.planks
    .filter((plank) => plank.stage === 'Pra-Dry Kiln')
    .map((plank) => plank.idPlank);

  setSelectedPlankIds(availablePlankIds);
}, [selectedIdPalet, batches]);

const error = required(selectedIdPalet, 'ID Palet');

  if (!isOpen) return null;

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
  event.preventDefault();
  if (!selected || selectedPlankIds.length === 0) return;

  onSubmit(selected.batch, selectedPlankIds);
};

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/45 backdrop-blur-xs">
      <div className="w-full max-w-[560px] p-5 bg-orange-50 rounded-xl border border-stone-200 shadow-2xl">
        <div className="flex justify-between items-center pb-3 border-b border-stone-200">
          <div>
            <h2 className="text-lg font-bold text-stone-800">New Batch Dry-Kiln</h2>
            <p className="text-[11px] text-stone-500">Pilih palet dengan stage Pra-Dry Kiln untuk dimasukkan ke proses oven.</p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-stone-500"><X className="w-5 h-5" /></button>
        </div>
        <form onSubmit={submit} className="mt-4 p-5 bg-white rounded-xl border border-stone-200 flex flex-col gap-4 text-xs">
          <label className="flex flex-col gap-1.5 font-semibold text-green-800">
            ID PALET
            <div className="relative">
              <select
                required
                value={selectedIdPalet}
                onChange={(event) => setSelectedIdPalet(Number(event.target.value) || '')}
                className="w-full h-10 px-3 pr-9 bg-white border border-stone-300 rounded-md font-mono text-stone-800 appearance-none focus:outline-none focus:border-green-700"
              >
                <option value="">Pilih palet Pra Dry-Kiln</option>
                {pallets.map((pallet) => (
                    <option key={pallet.idPalet} value={pallet.idPalet}>
                      {pallet.label} ({pallet.plankCount} plank, {pallet.totalVolume.toFixed(3)} m³, {pallet.grade})
                    </option>
                  ))}
              </select>
              <ChevronDown className="absolute right-3 top-3 w-4 h-4 text-stone-500 pointer-events-none" />
            </div>
          </label>
          {selected ? (
            <>
              <div>
                <p className="mb-2 text-xs font-semibold text-green-800">Rentang Ukuran Papan</p>
                <div className="grid grid-cols-3 gap-3">
                  <ReadOnly label="Ketebalan" value={selected.thickness} />
                  <ReadOnly label="Panjang" value={selected.length} />
                  <ReadOnly label="Lebar" value={selected.width} />
                </div>
              </div>
              <ReadOnly label="Grade" value={selected.grade} />
              <ReadOnly label="Total Volume" value={`${selected.totalVolume.toFixed(3)} m³`} />
              <ReadOnly label="Jumlah Plank" value={String(selected.plankCount)} />
              <div className="border-t border-stone-200 pt-3">
              <div className="flex justify-between items-center mb-2">
                <p className="text-xs font-bold text-green-800">
                  Detail Plank yang Diproses
                </p>
                <span className="text-[11px] text-stone-500">
                  {selectedPlankIds.length} dipilih
                </span>
              </div>

              <div className="max-h-56 overflow-y-auto flex flex-col gap-2">
                {selected.batch.planks
                  .filter((plank) => plank.stage === 'Pra-Dry Kiln')
                  .map((plank) => (
                    <label
                      key={plank.idPlank}
                      className="flex gap-3 p-3 border border-stone-200 rounded-lg cursor-pointer hover:bg-orange-50"
                    >
                      <input
                        type="checkbox"
                        checked={selectedPlankIds.includes(plank.idPlank)}
                        onChange={(event) => {
                          setSelectedPlankIds((prev) =>
                            event.target.checked
                              ? [...prev, plank.idPlank]
                              : prev.filter((id) => id !== plank.idPlank)
                          );
                        }}
                        className="mt-1 accent-green-700"
                      />

                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between gap-2">
                          <span className="font-bold text-stone-800">
                            {plank.kodePlank || `P-${plank.idPlank}`}
                          </span>
                          <span className="text-green-800 font-semibold">
                            {plank.gradePapan}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-x-3 gap-y-1 mt-2 text-[11px] text-stone-600">
                          <span>ID Plank: {plank.idPlank}</span>
                          <span>ID Log: {plank.kodeLog || plank.idLogAsal || '-'}</span>
                          <span>Ketebalan: {plank.tinggi ?? '-'} cm</span>
                          <span>Panjang: {plank.panjang ?? '-'} cm</span>
                          <span>Lebar: {plank.lebar ?? '-'} cm</span>
                          <span>Volume: {Number(plank.volumePlank || 0).toFixed(3)} m³</span>
                        </div>
                      </div>
                    </label>
                  ))}

                {selected.batch.planks.filter(
                  (plank) => plank.stage === 'Pra-Dry Kiln'
                ).length === 0 && (
                  <p className="text-center text-stone-500 py-4">
                    Tidak ada Plank yang tersedia untuk diproses.
                  </p>
                )}
              </div>
            </div>
            </>
          ) : (
            <p className="text-stone-500">Pilih palet untuk melihat ukuran dan grade otomatis.</p>
          )}
          {error && !selected && <FormError message={error} />}
          <div className="flex justify-end gap-2 pt-3 border-t border-stone-200">
            <button type="button" onClick={onClose} className="h-10 px-4 border border-stone-300 rounded-md">
              Batal
            </button>
            <button
              type="submit"
              disabled={!selected || selectedPlankIds.length === 0}
              className="h-10 px-5 bg-green-700 hover:bg-green-800 disabled:opacity-50 text-white font-bold rounded-md flex items-center gap-2"
            >
              <Check className="w-3.5 h-3.5" />
              Simpan ke Dry-Kiln
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ReadOnly({ label, value }: { label: string; value: string }) {
  return (
    <label className="flex flex-col gap-1 text-[11px] font-medium text-stone-600">
      {label}
      <span className="h-10 px-3 flex items-center bg-stone-100 border border-stone-300 rounded-md font-mono text-stone-600">
        {value}
      </span>
    </label>
  );
}

function range(values: number[]) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  return min === max ? `${min} cm` : `${min}-${max} cm`;
}
