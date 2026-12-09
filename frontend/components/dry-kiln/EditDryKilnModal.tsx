'use client';

import React, { useState } from 'react';
import { X, Check } from 'lucide-react';
import { DryKilnItem, DryKilnUpdatePayload } from '@/types/dry-kiln';

interface EditDryKilnModalProps {
  isOpen: boolean;
  item: DryKilnItem | null;
  onClose: () => void;
  onSubmit: (idOven: number, data: DryKilnUpdatePayload) => Promise<void> | void;
}

type EditStage = 'in-drykiln' | 'finish drykiln';

/** Ubah tanggal masuk/keluar dan status pengeringan satu batch Dry Kiln. */
export default function EditDryKilnModal({
  isOpen,
  item,
  onClose,
  onSubmit,
}: EditDryKilnModalProps) {
  if (!isOpen || !item) return null;

  return (
    <EditDryKilnForm
      key={`${item.idOven}-${item.date}-${item.tanggalKeluar ?? ''}-${item.stage}`}
      item={item}
      onClose={onClose}
      onSubmit={onSubmit}
    />
  );
}

function EditDryKilnForm({
  item,
  onClose,
  onSubmit,
}: {
  item: DryKilnItem;
  onClose: () => void;
  onSubmit: (idOven: number, data: DryKilnUpdatePayload) => Promise<void> | void;
}) {
  const [tanggalMasuk, setTanggalMasuk] = useState(item.date ?? '');
  const [tanggalKeluar, setTanggalKeluar] = useState(item.tanggalKeluar ?? '');
  const [stage, setStage] = useState<EditStage>(
    item.stage === 'finish drykiln' ? 'finish drykiln' : 'in-drykiln'
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!tanggalMasuk) {
      setError('Tanggal masuk oven wajib diisi.');
      return;
    }
    if (tanggalKeluar && tanggalKeluar < tanggalMasuk) {
      setError('Tanggal keluar tidak boleh lebih awal dari tanggal masuk.');
      return;
    }
    if (stage === 'finish drykiln' && !tanggalKeluar) {
      setError('Isi tanggal keluar untuk menandai pengeringan selesai.');
      return;
    }

    setError(null);
    setSaving(true);
    try {
      await onSubmit(item.idOven, {
        date: tanggalMasuk,
        tanggalKeluar: tanggalKeluar || null,
        stage,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan perubahan.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/45 backdrop-blur-xs font-sans">
      <div className="w-full max-w-[480px] p-5 bg-orange-50 rounded-xl border border-stone-200 shadow-2xl flex flex-col gap-3.5">
        <div className="flex justify-between items-start gap-3 pb-2.5 border-b border-stone-200/90">
          <div>
            <h2 className="text-stone-800 text-lg font-bold tracking-tight">
              Edit Batch Dry Kiln
            </h2>
            <p className="text-[11px] text-stone-500 mt-0.5">
              {item.id_palet} · {item.jumlahPlank} plank · {item.volume.toFixed(3)} m³ ·{' '}
              {item.grade}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="p-1.5 text-stone-500 hover:text-stone-900 hover:bg-stone-200/60 rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-5 bg-white rounded-xl border border-stone-200 flex flex-col gap-4 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-green-800">Tanggal Masuk Oven</span>
              <input
                type="date"
                required
                value={tanggalMasuk}
                onChange={(e) => setTanggalMasuk(e.target.value)}
                className="h-10 px-3 bg-white border border-stone-300 rounded-md font-mono text-stone-800 focus:outline-none focus:border-green-700 focus:ring-2 focus:ring-green-700/15"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-green-800">Tanggal Keluar Oven</span>
              <input
                type="date"
                value={tanggalKeluar}
                onChange={(e) => setTanggalKeluar(e.target.value)}
                className="h-10 px-3 bg-white border border-stone-300 rounded-md font-mono text-stone-800 focus:outline-none focus:border-green-700 focus:ring-2 focus:ring-green-700/15"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-green-800">Status Pengeringan</span>
            <select
              value={stage}
              onChange={(e) => setStage(e.target.value as EditStage)}
              className="h-10 px-3 bg-white border border-stone-300 rounded-md text-stone-800 focus:outline-none focus:border-green-700 focus:ring-2 focus:ring-green-700/15 cursor-pointer"
            >
              <option value="in-drykiln">In-Drykiln (masih di oven)</option>
              <option value="finish drykiln">Finish Drykiln (selesai pengeringan)</option>
            </select>
          </label>

          {error && (
            <p className="px-3 py-2 bg-red-50 border border-red-200 rounded-md text-red-700 text-[11px] font-medium">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-3.5 border-t border-stone-200/80">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 bg-white hover:bg-stone-100 text-stone-700 font-semibold border border-stone-300 rounded-md cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-10 px-5 bg-green-700 hover:bg-green-800 disabled:opacity-60 text-white font-bold rounded-md flex items-center gap-2 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{saving ? 'Menyimpan...' : 'Simpan'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
