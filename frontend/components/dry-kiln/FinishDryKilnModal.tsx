'use client';

import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { DryKilnItem, DryKilnHasilInput } from '@/types/dry-kiln';

interface Props {
  item: DryKilnItem;
  onClose: () => void;
  onSave: (hasil: DryKilnHasilInput) => void;
}

const kelayakan: { value: DryKilnHasilInput['statusKelayakan']; label: string }[] = [
  { value: 'SIAP_JUAL', label: 'Siap Jual' },
  { value: 'PENGERINGAN_ULANG', label: 'Pengeringan Ulang' },
  { value: 'RUSAK', label: 'Rusak / Afkir' },
];

/** Kadar air + kelayakan wajib diisi: hasil oven dicatat ke HasilDryKiln. */
export default function FinishDryKilnModal({ item, onClose, onSave }: Props) {
  const [kadarAir, setKadarAir] = useState('');
  const [statusKelayakan, setStatusKelayakan] = useState<DryKilnHasilInput['statusKelayakan']>('SIAP_JUAL');
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const value = Number(kadarAir.replace(',', '.'));
    if (!kadarAir.trim() || !Number.isFinite(value) || value < 0 || value > 100) {
      setError('Kadar air wajib diisi (0-100%).');
      return;
    }
    onSave({ kadarAir: value, statusKelayakan });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/40 backdrop-blur-xs">
      <div className="w-full max-w-sm p-5 bg-orange-50 rounded-xl border border-stone-300 shadow-xl">
        <div className="flex justify-between items-center pb-3 border-b border-stone-300">
          <h2 className="text-lg font-bold text-stone-800">Selesaikan Pengeringan</h2>
          <button type="button" onClick={onClose} className="p-1 text-stone-500"><X className="w-5 h-5" /></button>
        </div>
        <div className="mt-4 flex flex-col gap-1.5 text-xs">
          <span className="font-semibold text-green-800">ID Palet</span>
          <span className="h-10 px-3 flex items-center bg-stone-100 border border-stone-300 rounded-md font-mono text-stone-600">
            {item.id_palet || `PAL-L-${new Date().getFullYear()}-${String(item.idOven || 0).padStart(3, '0')}`}
          </span>
          <label className="mt-3 flex flex-col gap-1.5 font-semibold text-green-800">Kadar Air Akhir (%)
            <input
              type="number"
              step="0.1"
              min={0}
              max={100}
              value={kadarAir}
              onChange={(e) => { setKadarAir(e.target.value); setError(null); }}
              placeholder="mis. 12.5"
              className="h-10 px-3 bg-white border border-stone-300 rounded-md font-normal text-stone-800"
            />
          </label>
          <label className="mt-3 flex flex-col gap-1.5 font-semibold text-green-800">Kelayakan Kayu
            <select
              value={statusKelayakan}
              onChange={(e) => setStatusKelayakan(e.target.value as DryKilnHasilInput['statusKelayakan'])}
              className="h-10 px-3 bg-white border border-stone-300 rounded-md font-normal text-stone-800"
            >
              {kelayakan.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <p className="mt-2 font-normal text-stone-600">
            Hanya kelayakan <strong>Siap Jual</strong> yang masuk stok siap jual.
          </p>
          {error && <p className="font-semibold text-red-700">{error}</p>}
        </div>
        <div className="flex justify-end gap-2 pt-4 mt-4 border-t border-stone-300">
          <button type="button" onClick={onClose} className="h-10 px-4 border border-stone-300 rounded-md">Batal</button>
          <button type="button" onClick={submit} className="h-10 px-4 bg-green-700 hover:bg-green-800 text-white font-bold rounded-md flex items-center gap-2"><Check className="w-3.5 h-3.5" />Simpan</button>
        </div>
      </div>
    </div>
  );
}
