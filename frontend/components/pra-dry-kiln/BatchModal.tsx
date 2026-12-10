'use client';

import React, { useState, useEffect, useRef } from 'react';
import { X, ChevronDown, Check, Plus } from 'lucide-react';
import {
  PraDryKilnItem,
  PraDryKilnFormData,
  PraDryKilnBatch,
  PlankGrade,
  PraDryKilnStage,
} from '@/types/pra-dry-kiln';
import FormError from '@/components/FormError';
import { logApi, sawmillApi } from '@/lib/api';
import { LogItem } from '@/types/log';
import { PlankItem } from '@/types/sawmill';
import {
  firstError,
  maxLength,
  positiveNumber,
  required,
} from '@/lib/validation';

interface BatchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: Omit<PraDryKilnItem, 'volume' | 'date'>) => void;
  initialData?: PraDryKilnItem | null;
  mode: 'input' | 'edit';
  nextBatchIndex: number;
  availableItems?: PraDryKilnItem[];
  selectedBatch?: PraDryKilnBatch | null;
}

interface SelectOption {
  value: string;
  label: string;
  meta?: string;
  dotClass?: string;
}

interface ModalSelectProps {
  id?: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  mono?: boolean;
  menuPlacement?: 'bottom' | 'top';
}

function ModalSelect({
  id,
  value,
  options,
  onChange,
  mono = false,
  menuPlacement = 'bottom',
}: ModalSelectProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const selected = options.find((opt) => opt.value === value) ?? options[0];

  return (
    <div ref={containerRef} className="relative">
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full h-10 px-3 bg-white border rounded-md flex items-center justify-between gap-2 text-left transition-all cursor-pointer ${
          open
            ? 'border-green-700 ring-2 ring-green-700/15'
            : 'border-stone-300 hover:border-green-600/70 focus:outline-none focus:border-green-700 focus:ring-2 focus:ring-green-700/15'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          {selected?.dotClass && (
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${selected.dotClass}`}
            />
          )}
          <span
            className={`truncate ${
              mono
                ? 'font-mono font-semibold text-green-800'
                : 'font-medium text-stone-800'
            }`}
          >
            {selected?.label ?? value}
          </span>
        </span>
        <ChevronDown
          className={`w-4 h-4 text-stone-500 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-green-700' : ''
          }`}
        />
      </button>

      {open && (
        <ul
          role="listbox"
          className={`absolute left-0 right-0 z-50 max-h-52 overflow-y-auto bg-white border border-stone-200 rounded-lg shadow-lg py-1 ${
            menuPlacement === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          }`}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <li key={opt.value} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left text-xs transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-green-50 text-green-800 font-semibold'
                      : 'text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    {opt.dotClass && (
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${opt.dotClass}`}
                      />
                    )}
                    <span className={`truncate ${mono ? 'font-mono' : ''}`}>
                      {opt.label}
                    </span>
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    {opt.meta && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-stone-100 text-stone-600 font-normal">
                        {opt.meta}
                      </span>
                    )}
                    {isSelected && (
                      <Check className="w-3.5 h-3.5 text-green-700 shrink-0" />
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

const SORTIMEN_OPTIONS: SelectOption[] = [
  { value: 'A4', label: 'A4' },
  { value: 'A3', label: 'A3' },
  { value: 'A2', label: 'A2' },
];

const GRADE_OPTIONS: SelectOption[] = [
  { value: 'Grade A', label: 'Grade A' },
  { value: 'Grade B', label: 'Grade B' },
  { value: 'Grade C', label: 'Grade C' },
];

const PRA_STAGE_OPTIONS: SelectOption[] = [
  {
    value: 'finish pra-drykiln',
    label: 'Finish (Selesai Penataan / Sticking)',
    dotClass: 'bg-emerald-600',
  },
  {
    value: 'pra-drykiln',
    label: 'In-Process (Proses Penataan Rak)',
    dotClass: 'bg-lime-500',
  },
];

function getGolonganTebal(t: number): string {
  if (t <= 2.5) return 'III';
  if (t <= 4.5) return 'II';
  return 'I';
}

export default function BatchModal(props: BatchModalProps) {
  if (!props.isOpen) return null;
  const formKey = `${props.mode}-${props.initialData?.id_plank ?? 'new'}-${props.nextBatchIndex}`;
  return <BatchModalContent key={formKey} {...props} />;
}

function BatchModalContent({
  onClose,
  onSubmit,
  initialData,
  mode,
  nextBatchIndex,
  availableItems = [],
  selectedBatch = null,
}: BatchModalProps) {
  const currentYear = new Date().getFullYear();
  const defaultLogId = `L-${currentYear}-3-A-${nextBatchIndex}`;
  const defaultPlankId = `P-${currentYear}-3-A-${nextBatchIndex}`;

  const [formData, setFormData] = useState<PraDryKilnFormData>(() =>
    initialData && mode === 'edit'
      ? {
          id_plank: initialData.id_plank,
          id_log: initialData.id_log,
          sortimen: initialData.sortimen,
          grade: initialData.grade,
          panjang: initialData.panjang,
          lebar: initialData.lebar,
          tinggi: initialData.tinggi,
          stage: initialData.stage,
        }
      : {
          id_plank: defaultPlankId,
          id_log: initialData?.id_log || defaultLogId,
          sortimen: initialData?.sortimen || 'A4',
          grade: initialData?.grade || 'Grade A',
          panjang: initialData?.panjang || 240,
          lebar: initialData?.lebar || 20,
          tinggi: initialData?.tinggi || 5,
          stage: initialData?.stage || 'finish pra-drykiln',
        }
  );
  const [logs, setLogs] = useState<LogItem[]>([]);
  const [planks, setPlanks] = useState<PlankItem[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    Promise.allSettled([logApi.list(), sawmillApi.listPlanks()]).then(
      ([logsRes, planksRes]) => {
        if (cancelled) return;
        const fetchedLogs =
          logsRes.status === 'fulfilled' && Array.isArray(logsRes.value)
            ? logsRes.value
            : [];
        const fetchedPlanks =
          planksRes.status === 'fulfilled' && Array.isArray(planksRes.value)
            ? planksRes.value
            : [];

        setLogs(fetchedLogs);
        setPlanks(fetchedPlanks);
      }
    );

    return () => {
      cancelled = true;
    };
  }, [mode, defaultLogId, defaultPlankId]);

  // Filter planks based on selected batch's grade and dimension ranges
  const getFilteredPlanks = () => {
    let filtered = [...planks];

    // Tambah plank ke palet: kunci ke GRADE + KETEBALAN saja.
    // Jangan dikunci ke id_log / rentang panjang-lebar — backend hanya mewajibkan
    // grade & ketebalan sama, jadi plank dari log/batch/sortimen berbeda tetap valid.
    if (mode === 'input' && selectedBatch) {
      filtered = filtered.filter((p) => p.grade === selectedBatch.grade);

      const anchorPlank = selectedBatch.planks?.[0];
      if (anchorPlank) {
        const anchorGol = getGolonganTebal(Number(anchorPlank.tinggi));
        filtered = filtered.filter(
          (p) => getGolonganTebal(Number(p.tinggi)) === anchorGol
        );
      } else {
        const minGol = getGolonganTebal(Number(selectedBatch.ketebalanMin));
        filtered = filtered.filter((p) => {
          return getGolonganTebal(Number(p.tinggi)) === minGol;
        });
      }
    }
    // Mode edit / tanpa batch terpilih: jangan paksa filter log; biarkan plank
    // tersedia dipilih selama lolos aturan dasar di bawah.

    // Hanya plank yang masih di Sawmill dan belum terdaftar di palet mana pun.
    // Backend menolak plank yang sudah dipakai, jadi jangan tawarkan di sini.
    filtered = filtered.filter((p) => p.stage === 'Sawmill' && !p.isUsed);

    return filtered;
  };

  const filteredPlanks = getFilteredPlanks();

  // Jaga pilihan tetap valid: kalau plank terpilih tidak ada di daftar kandidat,
  // pakai kandidat pertama supaya submit tidak ditolak backend.
  useEffect(() => {
    if (mode !== 'input' || filteredPlanks.length === 0) return;
    if (filteredPlanks.some((p) => p.id_plank === formData.id_plank)) return;

    const first = filteredPlanks[0];
    setFormData((prev) => ({
      ...prev,
      id_plank: first.id_plank,
      id_log: first.id_log || prev.id_log,
      sortimen: first.sortimen || prev.sortimen,
      grade: first.grade || prev.grade,
      panjang: first.panjang || prev.panjang,
      lebar: first.lebar || prev.lebar,
      tinggi: first.tinggi || prev.tinggi,
    }));
  }, [filteredPlanks, formData.id_plank, mode]);

  const logIds = Array.from(
    new Set(
      [
        ...filteredPlanks.map((p) => p.id_log),
        ...(mode === 'edit' ? [initialData?.id_log, formData.id_log] : []),
      ].filter((v): v is string => Boolean(v && v.trim()))
    )
  );

  // Untuk tambah plank ke palet: tampilkan SEMUA kandidat yang lolos grade/tebal
  // (boleh beda log/batch/sortimen). Mode edit tetap dibatasi ke log terpilih.
  const matchingPlanks =
    mode === 'input' ? filteredPlanks : filteredPlanks.filter((p) => p.id_log === formData.id_log);
  const plankIds = Array.from(
    new Set(
      [
        ...matchingPlanks.map((p) => p.id_plank),
        ...(mode === 'edit' ? [initialData?.id_plank, formData.id_plank] : []),
      ].filter((v): v is string => Boolean(v && v.trim()))
    )
  );

  const selectedPlank =
    filteredPlanks.find((p) => p.id_plank === formData.id_plank) ||
    planks.find((p) => p.id_plank === formData.id_plank);
  const dimensionOptions = Array.from(new Map(
    matchingPlanks.map((p) => [`${p.panjang}-${p.lebar}-${p.tinggi}`, p])
  ).values());
  const gradeOptions = Array.from(new Set(matchingPlanks.map((p) => p.grade)));

  const logSelectOptions: SelectOption[] = logIds.map((id) => {
    const match = logs.find((l) => l.id_log === id);
    return {
      value: id,
      label: id,
      meta: match?.sortimen,
    };
  });

  const plankSelectOptions: SelectOption[] = plankIds.map((id) => {
    const match = filteredPlanks.find((p) => p.id_plank === id);
    const dims =
      match?.panjang && match?.lebar && match?.tinggi
        ? ` · ${match.panjang}×${match.lebar}×${match.tinggi} cm`
        : '';
    return {
      value: id,
      label: id,
      meta: match ? `${match.grade}${dims}` : undefined,
    };
  });

  const updateForm = (patch: Partial<PraDryKilnFormData>) => {
    setFormData((prev) => ({ ...prev, ...patch }));
    if (formError) setFormError(null);
  };

  const handleLogChange = (newLogId: string) => {
    const matchedLog = logs.find((l) => l.id_log === newLogId);
    const matchingPlank = filteredPlanks.find((p) => p.id_log === newLogId);
    updateForm({
      id_log: newLogId,
      ...(matchingPlank
        ? {
            id_plank: matchingPlank.id_plank,
            sortimen:
              matchingPlank.sortimen || matchedLog?.sortimen || formData.sortimen,
            grade: matchingPlank.grade || formData.grade,
            panjang: matchingPlank.panjang || formData.panjang,
            lebar: matchingPlank.lebar || formData.lebar,
            tinggi: matchingPlank.tinggi || formData.tinggi,
          }
        : matchedLog
        ? { sortimen: matchedLog.sortimen || formData.sortimen }
        : {}),
    });
  };

  const handlePlankChange = (newPlankId: string) => {
    const matchedPlank = filteredPlanks.find((p) => p.id_plank === newPlankId);
    updateForm({
      id_plank: newPlankId,
      ...(matchedPlank
        ? {
            id_log: matchedPlank.id_log || formData.id_log,
            sortimen: matchedPlank.sortimen || formData.sortimen,
            grade: matchedPlank.grade || formData.grade,
            panjang: matchedPlank.panjang || formData.panjang,
            lebar: matchedPlank.lebar || formData.lebar,
            tinggi: matchedPlank.tinggi || formData.tinggi,
          }
        : {}),
    });
  };

  const handleClose = () => {
    setFormError(null);
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const validationError = firstError(
      required(formData.id_plank, 'ID Plank'),
      maxLength(formData.id_plank, 'ID Plank', 50),
      required(formData.id_log, 'ID Log'),
      maxLength(formData.id_log, 'ID Log', 50),
      positiveNumber(formData.panjang, 'Panjang'),
      positiveNumber(formData.lebar, 'Lebar'),
      positiveNumber(formData.tinggi, 'Tinggi')
    );

    if (validationError) {
      setFormError(validationError);
      return;
    }

    setFormError(null);
    const matched =
      filteredPlanks.find((p) => p.id_plank === formData.id_plank.trim()) ||
      planks.find((p) => p.id_plank === formData.id_plank.trim());
    if (!matched?.idPlank) {
      setFormError(
        'Plank belum dipilih atau tidak ditemukan di data Sawmill. Pilih plank dari daftar.'
      );
      return;
    }
    onSubmit({
      idPlank: matched.idPlank,
      id_plank: formData.id_plank.trim(),
      id_log: formData.id_log.trim(),
      sortimen: formData.sortimen,
      grade: formData.grade,
      panjang: Number(formData.panjang),
      lebar: Number(formData.lebar),
      tinggi: Number(formData.tinggi),
      stage: formData.stage,
    });
    onClose();
  };

  const estimatedVolume =
    ((Number(formData.panjang) || 0) *
      (Number(formData.lebar) || 0) *
      (Number(formData.tinggi) || 0)) /
    1_000_000;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/45 backdrop-blur-xs font-sans animate-in fade-in duration-150">
      <div className="relative w-full max-w-[580px] p-5 bg-orange-50 rounded-xl border border-stone-200 shadow-2xl flex flex-col gap-3.5 max-h-[92vh] overflow-y-auto">
        {/* Header Modal */}
        <div className="flex justify-between items-start gap-3 pb-2.5 border-b border-stone-200/90">
          <div>
            <h2 className="text-stone-800 text-lg font-bold tracking-tight">
              {mode === 'input'
                ? 'Tambah Plank ke Palet'
                : 'Edit Data Plank'}
            </h2>
            <p className="text-[11px] text-stone-500 mt-0.5">
              {mode === 'input' && selectedBatch
                ? 'Pilih plank Sawmill bebas (grade & tebal harus cocok; boleh beda log/sortimen). Ukuran terisi otomatis.'
                : 'Pilih log dan plank sumber untuk mengisi sortimen, grade, dan ukuran otomatis.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Tutup modal"
            className="p-1.5 text-stone-500 hover:text-stone-900 hover:bg-stone-200/60 rounded-md transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {selectedBatch && mode === 'input' && (
          <div className="p-3 bg-green-50 border border-green-200 rounded-lg text-xs">
            <p className="font-semibold text-green-800 mb-1">Filter Palet Aktif: {selectedBatch.kodePalet || `PAL-${selectedBatch.idPalet}`}</p>
            <div className="grid grid-cols-3 gap-2 text-[11px] text-green-700">
              <span>Grade: <span className="font-mono">{selectedBatch.grade}</span></span>
              <span>Tebal: <span className="font-mono">{selectedBatch.ketebalanMin}–{selectedBatch.ketebalanMax} cm</span></span>
              <span>Panjang: <span className="font-mono">{selectedBatch.panjangMin}–{selectedBatch.panjangMax} cm</span></span>
              <span>Lebar: <span className="font-mono">{selectedBatch.lebarMin}–{selectedBatch.lebarMax} cm</span></span>
              <span className="col-span-3 text-stone-500">Kandidat: plank Sawmill bebas dengan grade &amp; tebal cocok (boleh beda log/sortimen/batch).</span>
            </div>
          </div>
        )}

        {mode === 'input' && selectedBatch && filteredPlanks.length === 0 && (
          <div className="p-3 bg-amber-50 border border-amber-300 rounded-lg text-[11px] text-amber-800">
            Tidak ada plank Sawmill bebas yang cocok (grade <b>{selectedBatch.grade}</b>, tebal <b>{selectedBatch.planks?.[0]?.tinggi ?? `${selectedBatch.ketebalanMin}`} cm</b>).
            Buat plank baru di menu <b>Sawmill</b> dengan grade &amp; ketebalan yang sama, atau plank tersebut sudah terpakai di palet lain.
          </div>
        )}

        {selectedBatch && mode === 'input' && filteredPlanks.length === 0 && (
          <p className="px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg text-[11px] font-medium text-amber-800">
            Tidak ada plank Sawmill yang cocok dengan grade &amp; ketebalan palet ini
            {selectedBatch?.planks?.[0] ? ` (Grade ${selectedBatch.grade}, tebal ${Number(selectedBatch.planks[0].tinggi)} cm)` : ''}.
            Kandidat boleh dari log/sortimen berbeda selama grade &amp; tebal sama. Selesaikan potong plank di Sawmill dulu, atau buat palet baru.
          </p>
        )}

        <form
          onSubmit={handleSubmit}
          className="p-5 bg-white rounded-xl border border-stone-200 shadow-xs flex flex-col gap-4 text-xs"
        >
          {/* Baris 1: ID LOG & ID PLANK */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="pra-id-log"
                className="text-xs font-semibold text-green-800"
              >
                ID LOG
              </label>
              <ModalSelect
                id="pra-id-log"
                value={formData.id_log}
                options={logSelectOptions}
                onChange={handleLogChange}
                mono
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="pra-id-plank"
                className="text-xs font-semibold text-green-800"
              >
                ID PLANK
              </label>
              <ModalSelect
                id="pra-id-plank"
                value={formData.id_plank}
                options={plankSelectOptions}
                onChange={handlePlankChange}
                mono
              />
            </div>
          </div>

          {/* Baris 2: Grade */}
          <div className="grid grid-cols-1 gap-3.5">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="pra-grade"
                className="text-xs font-semibold text-green-800"
              >
                Grade
              </label>
              <div className="w-full h-10 px-3 flex items-center bg-stone-100 border border-stone-300 rounded-md font-mono text-stone-600 cursor-not-allowed">
                {formData.grade || '-'}
              </div>
            </div>
          </div>

          {/* Baris 3: Ukuran (Panjang, Lebar, Tinggi) */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-green-800">
                Ukuran Papan
              </span>
              <span className="text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 rounded-full font-mono">
                Estimasi Volume: {estimatedVolume.toFixed(4)} m³
              </span>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="pra-panjang"
                  className="text-[11px] font-medium text-stone-600"
                >
                  Panjang (cm)
                </label>
                <div className="w-full h-10 px-3 flex items-center bg-stone-100 border border-stone-300 rounded-md font-mono text-stone-600 cursor-not-allowed">
                  {formData.panjang || '-'} cm
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="pra-lebar"
                  className="text-[11px] font-medium text-stone-600"
                >
                  Lebar (cm)
                </label>
                <div className="w-full h-10 px-3 flex items-center bg-stone-100 border border-stone-300 rounded-md font-mono text-stone-600 cursor-not-allowed">
                  {formData.lebar || '-'} cm
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="pra-tinggi"
                  className="text-[11px] font-medium text-stone-600"
                >
                  Tinggi (cm)
                </label>
                <div className="w-full h-10 px-3 flex items-center bg-stone-100 border border-stone-300 rounded-md font-mono text-stone-600 cursor-not-allowed">
                  {formData.tinggi || '-'} cm
                </div>
              </div>
            </div>
          </div>

          {/* Baris 4: Status / Stage */}
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="pra-stage"
              className="text-xs font-semibold text-green-800"
            >
              Status Tahapan
            </label>
            <ModalSelect
              id="pra-stage"
              value={formData.stage}
              options={PRA_STAGE_OPTIONS}
              onChange={(val) => updateForm({ stage: val as PraDryKilnStage })}
              menuPlacement="top"
            />
          </div>

          <FormError message={formError} />

          {/* Footer Action Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-3.5 mt-0.5 border-t border-stone-200/80">
            <button
              type="button"
              onClick={handleClose}
              className="h-10 px-4 bg-white hover:bg-stone-100 text-stone-700 font-semibold border border-stone-300 rounded-md transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="h-10 px-5 bg-green-700 hover:bg-green-800 text-white font-bold rounded-md flex items-center gap-2 transition-colors cursor-pointer shadow-xs"
            >
              {mode === 'input' ? (
                <>
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Plank</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Save Batch</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
