'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, X } from 'lucide-react';
import { sawmillApi, getApiErrorMessage } from '@/lib/api';
import { PlankItem } from '@/types/sawmill';
import { PraDryKilnCreatePayload } from '@/types/pra-dry-kiln';
import FormError from '@/components/FormError';

function getGolonganTebal(t: number): string {
  if (t <= 2.5) return 'III';
  if (t <= 4.5) return 'II';
  return 'I';
}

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
  const [grade, setGrade] = useState('');
  const [ketebalan, setKetebalan] = useState('');
  const [panjangMin, setPanjangMin] = useState('');
  const [panjangMax, setPanjangMax] = useState('');
  const [lebarMin, setLebarMin] = useState('');
  const [lebarMax, setLebarMax] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const loadPlanks = async () => {
      setLoading(true);
      setError(null);
      setSelectedIds([]);
      setGrade('');
      setKetebalan('');
      setPanjangMin('');
      setPanjangMax('');
      setLebarMin('');
      setLebarMax('');
      try {
        const data = await sawmillApi.listPlanks();
        if (active) {
          setPlanks(
            data.filter((item) => Number(item.idPlank) > 0 && item.stage === 'Sawmill' && !item.isUsed)
          );
        }
      } catch (err) {
        if (active) setError(getApiErrorMessage(err, 'Gagal memuat Plank dari Sawmill.'));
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

  const filteredPlanks = useMemo(() => {
    return planks.filter((p) => {
      if (grade && p.grade !== grade) return false;
      if (ketebalan && Number(p.tinggi) !== Number(ketebalan)) return false;
      if (panjangMin && Number(p.panjang) < Number(panjangMin)) return false;
      if (panjangMax && Number(p.panjang) > Number(panjangMax)) return false;
      if (lebarMin && Number(p.lebar) < Number(lebarMin)) return false;
      if (lebarMax && Number(p.lebar) > Number(lebarMax)) return false;
      return true;
    });
  }, [planks, grade, ketebalan, panjangMin, panjangMax, lebarMin, lebarMax]);

  const togglePlank = (item: PlankItem) => {
    const id = Number(item.idPlank);
    if (!id) return;
    setSelectedIds((current) => {
      if (current.includes(id)) {
        return current.filter((value) => value !== id);
      }
      if (reference) {
        if (item.grade !== reference.grade) {
          setError('Plank dalam satu Palet harus memiliki grade yang sama.');
          return current;
        }
        if (getGolonganTebal(Number(item.tinggi)) !== getGolonganTebal(Number(reference.tinggi))) {
          setError('Plank dalam satu Palet harus memiliki Golongan Tebal yang sama (Golongan III: <=2.5cm, Golongan II: 3.0-4.5cm, Golongan I: >=5.0cm).');
          return current;
        }
      } else {
        // kunci filter ke spesifikasi plank pertama agar mudah konsisten
        setGrade(item.grade || '');
        setKetebalan(String(item.tinggi ?? ''));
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
      <div className="w-full max-w-3xl max-h-[90vh] overflow-hidden rounded-xl border border-stone-200 bg-orange-50 shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-200 p-5">
          <div>
            <h2 className="text-lg font-bold text-stone-800">Buat Palet Pra Dry-Kiln</h2>
            <p className="mt-1 text-xs text-stone-500">Tentukan grade & ukuran, lalu pilih plank Sawmill yang sesuai.</p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-stone-500">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 p-5 border-b border-stone-200 bg-white/60">
          <label className="text-[11px] text-stone-600">Grade
            <select
              value={grade}
              onChange={(e) => { setGrade(e.target.value); setSelectedIds([]); }}
              className="mt-1 w-full rounded-md border border-stone-300 bg-white px-2 py-2 text-sm"
            >
              <option value="">Semua Grade</option>
              <option value="Grade A">Grade A</option>
              <option value="Grade B">Grade B</option>
              <option value="Grade C">Grade C</option>
            </select>
          </label>
          <label className="text-[11px] text-stone-600">Ketebalan (cm)
            <input
              type="number"
              step="0.1"
              value={ketebalan}
              onChange={(e) => { setKetebalan(e.target.value); setSelectedIds([]); }}
              placeholder="contoh: 4.5"
              className="mt-1 w-full rounded-md border border-stone-300 bg-white px-2 py-2 text-sm"
            />
          </label>
          <label className="text-[11px] text-stone-600">Panjang min (cm)
            <input type="number" value={panjangMin} onChange={(e) => setPanjangMin(e.target.value)} className="mt-1 w-full rounded-md border border-stone-300 bg-white px-2 py-2 text-sm" />
          </label>
          <label className="text-[11px] text-stone-600">Panjang max (cm)
            <input type="number" value={panjangMax} onChange={(e) => setPanjangMax(e.target.value)} className="mt-1 w-full rounded-md border border-stone-300 bg-white px-2 py-2 text-sm" />
          </label>
          <label className="text-[11px] text-stone-600">Lebar min (cm)
            <input type="number" value={lebarMin} onChange={(e) => setLebarMin(e.target.value)} className="mt-1 w-full rounded-md border border-stone-300 bg-white px-2 py-2 text-sm" />
          </label>
          <label className="text-[11px] text-stone-600">Lebar max (cm)
            <input type="number" value={lebarMax} onChange={(e) => setLebarMax(e.target.value)} className="mt-1 w-full rounded-md border border-stone-300 bg-white px-2 py-2 text-sm" />
          </label>
        </div>

        <div className="max-h-[45vh] space-y-3 overflow-y-auto p-5">
          {loading && <p className="text-sm text-stone-500">Memuat data Plank...</p>}
          {!loading && filteredPlanks.length === 0 && (
            <p className="rounded-lg border border-stone-200 bg-white p-4 text-sm text-stone-500">
              Tidak ada Plank Sawmill yang cocok dengan filter. Sesuaikan grade/ukuran.
            </p>
          )}

          {filteredPlanks.map((item) => {
            const id = Number(item.idPlank);
            const checked = selectedIds.includes(id);
            const incompatible = !!reference && (item.grade !== reference.grade || Number(item.tinggi) !== Number(reference.tinggi));
            const used = !!item.isUsed;

            return (
              <label
                key={id}
                className={`flex cursor-pointer items-start gap-3 rounded-lg border bg-white p-3 ${
                  checked ? 'border-green-700' : used ? 'border-amber-200 bg-amber-50/40' : 'border-stone-200'
                } ${incompatible || used ? 'opacity-70' : ''}`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={(incompatible && !checked) || used}
                  onChange={() => togglePlank(item)}
                  className="mt-1"
                />
                <span className="min-w-0 flex-1 text-xs text-stone-700">
                  <div className="flex items-center justify-between gap-2">
                    <strong className="block text-sm text-stone-800">
                      {item.kodePlank || item.id_plank || `P-${id}`}
                    </strong>
                    {used ? (
                      <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                        Sudah di {item.assignedPalet || 'Palet lain'}
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                        Tersedia
                      </span>
                    )}
                  </div>
                  <span>{item.sortimen} · {item.grade}</span>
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
            {reference && ` · ${reference.grade} · tebal ${reference.tinggi} cm`}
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
