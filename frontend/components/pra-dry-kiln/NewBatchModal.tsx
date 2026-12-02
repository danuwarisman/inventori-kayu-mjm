'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, X } from 'lucide-react';
import { sawmillApi, getApiErrorMessage } from '@/lib/api';
import { PlankItem } from '@/types/sawmill';
import { PraDryKilnCreatePayload } from '@/types/pra-dry-kiln';
import FormError from '@/components/FormError';

interface NewBatchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: PraDryKilnCreatePayload) => void;
}

export default function NewBatchModal({
  isOpen,
  onClose,
  onSubmit,
}: NewBatchModalProps) {
  const [planks, setPlanks] = useState<PlankItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    let active = true;

    const loadPlanks = async () => {
      setLoading(true);
      setError(null);
      setSelectedIds([]);

      try {
        const data = await sawmillApi.listPlanks();
        if (active) {
          setPlanks(data.filter((item) =>
            item.stage === 'Sawmill' && Number(item.idPlank) > 0
          ));
        }
      } catch (err) {
        if (active) {
          setError(getApiErrorMessage(err, 'Gagal memuat Plank dari Sawmill.'));
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadPlanks();

    return () => {
      active = false;
    };
  }, [isOpen]);

  const selectedPlanks = useMemo(
    () => planks.filter((item) => selectedIds.includes(Number(item.idPlank))),
    [planks, selectedIds]
  );

  const reference = selectedPlanks[0];

  const togglePlank = (item: PlankItem) => {
    const id = Number(item.idPlank);
    if (!id) return;

    setSelectedIds((current) => {
      if (current.includes(id)) {
        return current.filter((value) => value !== id);
      }

      if (reference) {
        if (item.grade !== reference.grade || item.sortimen !== reference.sortimen) {
          setError('Plank dalam satu Palet harus memiliki grade dan sortimen yang sama.');
          return current;
        }
      }

      setError(null);
      return [...current, id];
    });
  };

  const submit = () => {
    if (selectedIds.length === 0) {
      setError('Pilih minimal satu Plank.');
      return;
    }

    onSubmit({
      tanggalSticking: new Date().toISOString(),
      idPlanks: selectedIds,
    });
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/45">
      <div className="w-full max-w-2xl max-h-[85vh] overflow-hidden rounded-xl border border-stone-200 bg-orange-50 shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-200 p-5">
          <div>
            <h2 className="text-lg font-bold text-stone-800">Buat Palet Pra Dry-Kiln</h2>
            <p className="mt-1 text-xs text-stone-500">Pilih Plank yang tersedia dari proses Sawmill.</p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-stone-500">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[60vh] space-y-3 overflow-y-auto p-5">
          {loading && <p className="text-sm text-stone-500">Memuat data Plank...</p>}

          {!loading && planks.length === 0 && !error && (
            <p className="rounded-lg border border-stone-200 bg-white p-4 text-sm text-stone-500">
              Tidak ada Plank berstatus Sawmill yang tersedia.
            </p>
          )}

          {planks.map((item) => {
            const id = Number(item.idPlank);
            const checked = selectedIds.includes(id);
            const incompatible = !!reference &&
              (item.grade !== reference.grade || item.sortimen !== reference.sortimen);

            return (
              <label
                key={id}
                className={`flex cursor-pointer items-start gap-3 rounded-lg border bg-white p-3 ${
                  checked ? 'border-green-700' : 'border-stone-200'
                } ${incompatible ? 'opacity-40' : ''}`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={incompatible && !checked}
                  onChange={() => togglePlank(item)}
                  className="mt-1"
                />
                <span className="min-w-0 flex-1 text-xs text-stone-700">
                  <strong className="block text-sm text-stone-800">
                    {item.kodePlank || item.id_plank || `P-${id}`}
                  </strong>
                  <span>
                    {item.sortimen} · {item.grade}
                  </span>
                  <span className="mt-1 block text-stone-500">
                    {item.tinggi} × {item.lebar} × {item.panjang} cm
                    {' · '}
                    {Number(item.volumePlank ?? item.volume ?? 0).toFixed(3)} m³
                  </span>
                </span>
              </label>
            );
          })}
        </div>

        <div className="space-y-3 border-t border-stone-200 bg-white p-5">
          <p className="text-xs text-stone-600">
            Terpilih: <strong>{selectedIds.length} Plank</strong>
            {reference && ` · ${reference.sortimen} · ${reference.grade}`}
          </p>
          <FormError message={error} />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="h-10 rounded-md border border-stone-300 px-4 text-sm">
              Batal
            </button>
            <button
              type="button"
              disabled={loading || selectedIds.length === 0}
              onClick={submit}
              className="flex h-10 items-center gap-2 rounded-md bg-green-700 px-5 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Check className="h-4 w-4" />
              Buat Palet
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
