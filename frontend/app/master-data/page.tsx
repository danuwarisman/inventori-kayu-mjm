'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  FileDown,
  Plus,
  Pencil,
  Trash2,
  X,
  ChevronDown,
  Check,
  Eye,
  Inbox,
  Factory,
  Flame,
  PackageCheck,
  ChevronRight,
  Loader2,
} from 'lucide-react';
import { toISODate, formatDateID } from '@/lib/dates';
import useSessionUser from '@/lib/useSessionUser';
import { useGlobalSearch } from '@/lib/useGlobalSearch';
import { can } from '@/lib/permissions';
import { getApiErrorMessage, logApi, sawmillApi, supplierApi } from '@/lib/api';
import { exportToPdf } from '@/lib/export';
import { LogItem } from '@/types/log';
import { PlankItem } from '@/types/sawmill';
import FormError from '@/components/FormError';
import ErrorBanner from '@/components/ErrorBanner';
import Pagination from '@/components/Pagination';
import { useConfirm } from '@/components/ConfirmModal';
import {
  firstError,
  maxLength,
  positiveNumber,
  required,
} from '@/lib/validation';

export { type LogItem };

const PAGE_SIZE = 10;

// Sortimen options with diameter validation ranges (cm)
const SORTIMEN_OPTIONS = [
  { value: 'A2', label: 'A2: 20–29 cm', minDiameter: 20, maxDiameter: 29 },
  { value: 'A3', label: 'A3: 30–39 cm', minDiameter: 30, maxDiameter: 39 },
  { value: 'A4', label: 'A4: 40–49 cm', minDiameter: 40, maxDiameter: 49 },
  { value: 'A5', label: 'A5: ≥50 cm', minDiameter: 50, maxDiameter: null },
] as const;

type SortimenValue = typeof SORTIMEN_OPTIONS[number]['value'];

export default function DataLogPage() {
  const [logs, setLogs] = useState<LogItem[]>([]);

  // State Filter & Pencarian
  const [dateFilter, setDateFilter] = useState('');
  const [sortimenFilter, setSortimenFilter] = useState<SortimenValue | 'All Sortimen'>('All Sortimen');
  const [page, setPage] = useState(1);
  const [pageError, setPageError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [processingLogId, setProcessingLogId] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  // Fetch logs from API
  useEffect(() => {
    let cancelled = false;

    logApi
      .list({ sortimen: sortimenFilter === 'All Sortimen' ? undefined : sortimenFilter })
      .then((data) => {
        if (!cancelled && Array.isArray(data)) {
          // Sort newest first by tanggal_masuk
          const sorted = [...data].sort((a, b) =>
            new Date(b.tanggal_masuk).getTime() - new Date(a.tanggal_masuk).getTime()
          );
          setLogs(sorted);
          setPageError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLogs([]);
          setPageError(
            getApiErrorMessage(
              err,
              'Gagal memuat data log dari server. Periksa koneksi backend.'
            )
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [sortimenFilter, refreshKey]);

  const handleRetryLoad = () => {
    setPageError(null);
    setRefreshKey((key) => key + 1);
  };

  // State Modal Form
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'batch' | 'log' | 'edit' | 'edit-kavling'>('batch');
  const [selectedLogId, setSelectedLogId] = useState<string | null>(null);
  const [selectedKavling, setSelectedKavling] = useState<LogItem | null>(null);
  const [selectedKavlingGroup, setSelectedKavlingGroup] = useState<any>(null);
  const [kavlingLogs, setKavlingLogs] = useState<LogItem[]>([]);
  const { confirm, ConfirmDialog } = useConfirm();

  // Daftar Supplier dari Master Supplier Backend
  const [suppliersList, setSuppliersList] = useState<string[]>([]);
  const [supplierSelect, setSupplierSelect] = useState<string>('__others__');
  const [customSupplier, setCustomSupplier] = useState<string>('');

  // Form State
  const [formIdLog, setFormIdLog] = useState('');
  const [formSortimen, setFormSortimen] = useState<SortimenValue>('A2');
  const [formPanjang, setFormPanjang] = useState<number | ''>('');
  const [formDiameter, setFormDiameter] = useState<number | ''>('');
  const [formVolume, setFormVolume] = useState<number | ''>('');
  const [formHarga, setFormHarga] = useState<number | ''>('');
  const [formError, setFormError] = useState<string | null>(null);

  // Muat supplier riil dari database backend
  useEffect(() => {
    let cancelled = false;
    supplierApi
      .list()
      .then((data) => {
        if (!cancelled && Array.isArray(data) && data.length > 0) {
          const names = Array.from(
            new Set(data.map((s) => s.nama_supplier).filter(Boolean))
          );
          setSuppliersList(names);
          if (names.length > 0) {
            setSupplierSelect(names[0]);
          }
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const user = useSessionUser();
  const globalSearch = useGlobalSearch();
  const isManager = user?.role === 'manager';
  const canCreate = can(user?.role, 'log:create');
  const canUpdate = can(user?.role, 'log:update');
  const canDelete = can(user?.role, 'log:delete');
  const canAct = canUpdate || canDelete;

  // Diameter validation helper
  const getSortimenRange = (sortimen: SortimenValue) => {
    return SORTIMEN_OPTIONS.find((s) => s.value === sortimen);
  };

  const validateDiameter = (diameter: number, sortimen: SortimenValue): string | null => {
    const range = getSortimenRange(sortimen);
    if (!range) return null;
    if (diameter < range.minDiameter) {
      return `Diameter minimal untuk ${sortimen} adalah ${range.minDiameter} cm`;
    }
    if (range.maxDiameter !== null && diameter > range.maxDiameter) {
      return `Diameter maksimal untuk ${sortimen} adalah ${range.maxDiameter} cm`;
    }
    return null;
  };

  const calculateVolume = (panjangCm: number, diameterCm: number): number => {
    if (!panjangCm || !diameterCm) return 0;
    const radiusM = diameterCm / 200;
    const lengthM = panjangCm / 100;
    return Number((Math.PI * Math.pow(radiusM, 2) * lengthM).toFixed(3));
  };

  // Group logs by Kavling for main table
  const kavlingGroups = useMemo(() => {
    const groups = new Map<string, LogItem[]>();
    logs.forEach((log) => {
      const kavlingKey = log.kodeKavling || log.kode_kavling || `NO-KAV-${log.id_log}`;
      if (!groups.has(kavlingKey)) {
        groups.set(kavlingKey, []);
      }
      groups.get(kavlingKey)!.push(log);
    });
    return Array.from(groups.entries()).map(([kodeKavling, groupLogs]) => {
      const totalVolume = groupLogs.reduce((sum, l) => sum + (l.volume || 0), 0);
      const firstLog = groupLogs[0];
      const latestDate = groupLogs.reduce((latest, l) =>
        new Date(l.tanggal_masuk) > new Date(latest.tanggal_masuk) ? l : latest
      , groupLogs[0]);
      return {
        kodeKavling,
        sortimen: firstLog.sortimen,
        totalVolume,
        tanggalMasuk: latestDate.tanggal_masuk,
        suplier: firstLog.suplier,
        idPembelian: firstLog.idPembelian,
        stage: groupLogs.some(l => l.stage !== 'Log') ? 'Processed' : 'Log',
        logs: groupLogs,
        canEdit: groupLogs.every(l => l.stage === 'Log') && canUpdate,
        canDelete: groupLogs.every(l => l.stage === 'Log') && canDelete,
        canSendToSawmill: groupLogs.every(l => l.stage === 'Log') && canCreate,
      };
    }).sort((a, b) => 
      new Date(b.tanggalMasuk).getTime() - new Date(a.tanggalMasuk).getTime()
    );
  }, [logs, canUpdate, canDelete, canCreate]);

  const handleOpenInput = (kavlingCode?: string, kavlingSortimen?: SortimenValue) => {
    setModalMode(kavlingCode ? 'log' : 'batch');
    setSelectedLogId(null);
    if (kavlingCode) {
      setFormIdLog(`${kavlingCode}.${kavlingLogs.length + 1}`);
      if (kavlingSortimen) setFormSortimen(kavlingSortimen);
    } else {
      setFormIdLog(`KAV-${new Date().getFullYear()}-${kavlingGroups.length + 1}`);
      setFormSortimen('A2');
    }
    setFormPanjang('');
    setFormDiameter('');
    setFormVolume('');
    setFormHarga('');
    setSupplierSelect(suppliersList[0] || '__others__');
    setCustomSupplier('');
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleOpenKavlingDetail = (kavling: (typeof kavlingGroups)[number]) => {
    setSelectedKavling({
      ...kavling.logs[0],
      kodeKavling: kavling.kodeKavling,
    } as LogItem);
    setKavlingLogs(kavling.logs.sort((a: LogItem, b: LogItem) => 
      new Date(b.tanggal_masuk).getTime() - new Date(a.tanggal_masuk).getTime()
    ));
  };

  const handleOpenEdit = (item: LogItem) => {
    setModalMode('edit');
    setSelectedLogId(item.id_log);
    setSelectedKavlingGroup(null);
    setFormIdLog(item.id_log);
    setFormSortimen(item.sortimen as SortimenValue);
    setFormPanjang(item.panjang);
    setFormDiameter(item.diameter);
    setFormVolume(item.volume);
    setFormHarga(item.harga ? item.harga : '');
    const existing = suppliersList.find(
      (s) => s.toLowerCase() === (item.suplier || '').toLowerCase()
    );
    if (existing) {
      setSupplierSelect(existing);
      setCustomSupplier('');
    } else {
      setSupplierSelect('__others__');
      setCustomSupplier(item.suplier || '');
    }
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleOpenEditKavling = (kavling: (typeof kavlingGroups)[number]) => {
    setModalMode('edit-kavling');
    setSelectedLogId(null);
    setSelectedKavlingGroup(kavling);
    setFormIdLog(kavling.kodeKavling);
    setFormSortimen(kavling.sortimen as SortimenValue);
    setFormPanjang('');
    setFormDiameter('');
    setFormVolume(kavling.totalVolume);
    setFormHarga('');
    const existing = suppliersList.find(
      (s) => s.toLowerCase() === (kavling.suplier || '').toLowerCase()
    );
    if (existing) {
      setSupplierSelect(existing);
      setCustomSupplier('');
    } else {
      setSupplierSelect('__others__');
      setCustomSupplier(kavling.suplier || '');
    }
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const idLog = formIdLog.trim();
    const suplier = (supplierSelect === '__others__' ? customSupplier : supplierSelect).trim();

    if (modalMode === 'edit-kavling' && selectedKavlingGroup) {
      const validationError = firstError(
        required(idLog, 'Kode Kavling'),
        maxLength(idLog, 'Kode Kavling', 50),
        required(suplier, 'Supplier'),
        maxLength(suplier, 'Supplier', 100)
      );
      if (validationError) {
        setFormError(validationError);
        return;
      }

      setFormError(null);
      setPageError(null);

      try {
        for (const log of selectedKavlingGroup.logs) {
          if (log.idLog) {
            await logApi.update(log.idLog, {
              id_log: log.id_log,
              sortimen: formSortimen,
              panjang: log.panjang,
              diameter: log.diameter,
              volume: log.volume,
              suplier,
              harga: log.harga || 0,
            });
          }
        }
        setLogs((prev) =>
          prev.map((l) =>
            selectedKavlingGroup.logs.some((kl: LogItem) => kl.id_log === l.id_log)
              ? { ...l, kodeKavling: idLog, sortimen: formSortimen, suplier }
              : l
          )
        );
      } catch (err) {
        setFormError(
          `Gagal memperbarui Kavling ${selectedKavlingGroup.kodeKavling}. ${getApiErrorMessage(
            err,
            'Silakan coba lagi.'
          )}`
        );
        return;
      }
      setIsModalOpen(false);
      return;
    }

    const validationError = firstError(
      required(idLog, 'ID Log'),
      maxLength(idLog, 'ID Log', 50),
      modalMode === 'batch'
        ? positiveNumber(formVolume, 'Volume kubikasi')
        : firstError(
            positiveNumber(formPanjang, 'Panjang'),
            positiveNumber(formDiameter, 'Diameter')
          ),
      required(suplier, 'Supplier'),
      maxLength(suplier, 'Supplier', 100)
    );

    if (validationError) {
      setFormError(validationError);
      return;
    }

    // Validate diameter against sortimen for log mode
    if (modalMode === 'log' || modalMode === 'edit') {
      const diameterError = validateDiameter(Number(formDiameter), formSortimen);
      if (diameterError) {
        setFormError(diameterError);
        return;
      }
    }

    // Batch (kubikasi kavling): hanya volume total yang diketahui, tanpa dimensi fisik per-batang.
    // Jangan kirim panjang/diameter palsu (1/1) — itu memicu validasi sawmill & merusak data.
    const isBatch = modalMode === 'batch';
    const p = isBatch ? 0 : Number(formPanjang) || 0;
    const d = isBatch ? 0 : Number(formDiameter) || 0;
    const volumeValue = isBatch
      ? Number(formVolume)
      : calculateVolume(p, d);
    const hargaValue = formHarga === '' ? 0 : Math.max(0, Number(formHarga));
    const calculatedVol = Number(volumeValue.toFixed(3));

    setFormError(null);
    setPageError(null);

    if (modalMode === 'batch' || modalMode === 'log') {
      const newLogPayload: Partial<LogItem> = {
        id_log: idLog,
        sortimen: formSortimen,
        // panjang/diameter hanya untuk log fisik; batch kubikasi dikosongkan.
        ...(isBatch ? {} : { panjang: p, diameter: d }),
        // Log fisik: volume dihitung backend pakai tabel kubikasi DKB (bisa beda
        // dengan rumus silinder). Jangan kirim angka versi FE.
        ...(isBatch ? { volume: calculatedVol } : {}),
        stage: 'Log',
        tanggal_masuk: toISODate(),
        suplier,
        harga: hargaValue,
        kodeKavling: modalMode === 'log' ? selectedKavling?.kodeKavling : undefined,
      };

      try {
        const saved = await logApi.create(newLogPayload);
        setLogs((prev) => [saved, ...prev]);
        if (modalMode === 'log' && selectedKavling) {
          setKavlingLogs((prev) => [saved, ...prev]);
        }
        setPage(1);
      } catch (err) {
        setFormError(
          `Gagal menyimpan log ${idLog} ke server. Data tidak ditambahkan. ${getApiErrorMessage(
            err,
            'Silakan coba lagi.'
          )}`
        );
        return;
      }
    } else if (modalMode === 'edit' && selectedLogId) {
      const current = logs.find((l) => l.id_log === selectedLogId);
      const updatePayload: Partial<LogItem> = {
        id_log: idLog,
        sortimen: formSortimen,
        panjang: p,
        diameter: d,
        volume: calculatedVol,
        suplier,
        harga: hargaValue,
      };

      if (!current?.idLog) {
        setFormError(
          'Data log ini belum tersimpan di server sehingga tidak dapat diperbarui.'
        );
        return;
      }

      try {
        const saved = await logApi.update(current.idLog, updatePayload);
        setLogs((prev) =>
          prev.map((item) =>
            item.id_log === selectedLogId ? { ...item, ...saved } : item
          )
        );
        if (selectedKavling) {
          setKavlingLogs((prev) =>
            prev.map((item) =>
              item.id_log === selectedLogId ? { ...item, ...saved } : item
            )
          );
        }
      } catch (err) {
        setFormError(
          `Gagal memperbarui log ${idLog} di server. Perubahan tidak disimpan. ${getApiErrorMessage(
            err,
            'Silakan coba lagi.'
          )}`
        );
        return;
      }
    }

    setIsModalOpen(false);
  };

  const handleSendKavlingToSawmill = async (kavling: (typeof kavlingGroups)[number]) => {
    const ok = await confirm({
      title: 'Kirim Kavling ke Sawmill',
      message: `Kirim seluruh kayu log di Kavling ${kavling.kodeKavling} (${kavling.logs.length} batang, ${kavling.totalVolume.toLocaleString('id-ID', {minimumFractionDigits: 0, maximumFractionDigits: 3})} m³) ke proses Sawmill?`,
      confirmLabel: 'Ya, Kirim ke Sawmill',
      variant: 'warning',
    });
    if (!ok) return;

    setProcessingLogId(kavling.kodeKavling);
    setPageError(null);
    setSuccessBanner(null);

    try {
      for (const log of kavling.logs) {
        await sawmillApi.create({
          idLog: log.idLog,
          id_log_asal: log.id_log,
          sortimen: log.sortimen,
          panjang: log.panjang,
          diameter: log.diameter,
          volume_total: log.volume,
          stage: 'Sawmill',
          suplier: log.suplier,
          harga: log.harga || 0,
          tanggal: toISODate(),
          planks: [],
        });
      }

      setLogs((prev) =>
        prev.map((l) =>
          kavling.logs.some((kl: LogItem) => kl.id_log === l.id_log)
            ? { ...l, stage: 'Sawmill', statusLog: 'Sawmill' }
            : l
        )
      );

      setSuccessBanner(
        `Kavling ${kavling.kodeKavling} berhasil dialihkan ke antrean proses Sawmill!`
      );
      if (selectedKavling?.kodeKavling === kavling.kodeKavling) {
        setKavlingLogs((prev) =>
          prev.map((l) => ({ ...l, stage: 'Sawmill', statusLog: 'Sawmill' }))
        );
      }
    } catch (err) {
      setPageError(
        `Gagal memproses Kavling ${kavling.kodeKavling} ke Sawmill: ${getApiErrorMessage(
          err,
          'Silakan periksa koneksi backend dan coba lagi.'
        )}`
      );
    } finally {
      setProcessingLogId(null);
    }
  };

  const handleDeleteLog = async (item: LogItem) => {
    const ok = await confirm({
      title: 'Hapus Stok Log',
      message: `Apakah Anda yakin ingin menghapus kayu log ${item.id_log} (${item.sortimen}) dari stok inventori?`,
      confirmLabel: 'Ya, Hapus Log',
      variant: 'danger',
    });
    if (!ok) return;

    setPageError(null);
    try {
      if (item.idLog) {
        await logApi.delete(item.idLog);
      }
      setLogs((prev) => prev.filter((l) => l.id_log !== item.id_log));
      if (selectedKavling) {
        setKavlingLogs((prev) => prev.filter((l) => l.id_log !== item.id_log));
      }
    } catch (err) {
      setPageError(
        `Gagal menghapus log ${item.id_log} dari server. ${getApiErrorMessage(
          err,
          'Data tidak dihapus agar tidak berbeda dengan server.'
        )}`
      );
    }
  };

  const filteredKavlingGroups = kavlingGroups.filter((kavling) => {
    const matchesSortimen =
      sortimenFilter === 'All Sortimen' || kavling.sortimen === sortimenFilter;
    const matchesDate = !dateFilter || kavling.tanggalMasuk === dateFilter;
    const q = globalSearch.trim().toLowerCase();
    const matchesGlobal =
      !q ||
      kavling.kodeKavling.toLowerCase().includes(q) ||
      kavling.sortimen.toLowerCase().includes(q) ||
      kavling.suplier.toLowerCase().includes(q) ||
      kavling.logs.some(l => l.id_log.toLowerCase().includes(q));
    return matchesSortimen && matchesDate && matchesGlobal;
  });

  const totalPages = Math.max(1, Math.ceil(filteredKavlingGroups.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedKavling = filteredKavlingGroups.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  const capacityStats = [
    { title: 'Sawmill', stage: 'Sawmill' as const, icon: Factory, capacity: 15 },
    {
      title: 'Pra Dry-Kiln',
      stage: 'Pra Dry Kiln' as const,
      icon: Flame,
      capacity: 15,
    },
    {
      title: 'Dry-KILN Process',
      stage: 'Dry Kiln' as const,
      icon: Flame,
      capacity: 15,
    },
    {
      title: 'Ready To Sale',
      stage: 'Ready To Sale' as const,
      icon: PackageCheck,
      capacity: 15,
    },
  ].map((stat) => {
    const count = logs.filter((log) => log.stage === stat.stage).length;
    return {
      ...stat,
      ratio: `${count}/${stat.capacity}`,
      pct: Math.min(100, Math.round((count / stat.capacity) * 100)),
    };
  });

  const handleExportPdf = () => {
    const columns = ['ID Kavling', 'Sortimen', 'Total Volume (m³)', 'Tanggal', 'Jumlah Log', 'Supplier'];
    const rows = filteredKavlingGroups.map((item) => [
      item.kodeKavling,
      item.sortimen,
      item.totalVolume.toLocaleString('id-ID', {minimumFractionDigits: 0, maximumFractionDigits: 3}),
      formatDateID(item.tanggalMasuk),
      item.logs.length.toString(),
      item.suplier,
    ]);

    exportToPdf({
      title: 'Laporan Data Kavling',
      subtitle: `Tanggal: ${dateFilter ? formatDateID(dateFilter) : 'Semua'} | Sortimen: ${
        sortimenFilter === 'All Sortimen' ? 'Semua' : sortimenFilter
      }`,
      sections: [
        {
          title: 'Data Kavling',
          columns,
          rows,
        },
      ],
    });
  };

  const currentSortimenRange = getSortimenRange(formSortimen);
  const diameterError = modalMode !== 'batch' && formDiameter !== ''
    ? validateDiameter(Number(formDiameter), formSortimen)
    : null;

  return (
    <div className="flex flex-col gap-5 p-6 max-w-[1440px] mx-auto font-sans">
      {/* 1. Filter Header Bar */}
      <section className="p-4 bg-white rounded-lg border border-stone-300 flex flex-wrap justify-between items-center gap-4 shadow-2xs">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-green-700 tracking-tight whitespace-nowrap">
              Filter by Date:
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

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-green-700 tracking-tight whitespace-nowrap">
              Sortimen
            </span>
            <div className="relative">
              <select
                value={sortimenFilter}
                onChange={(e) => {
                  setSortimenFilter(e.target.value as SortimenValue | 'All Sortimen');
                  setPage(1);
                }}
                className="appearance-none pr-8 pl-3 py-1.5 text-xs text-green-700 font-medium bg-white rounded border border-stone-300 focus:outline-none focus:border-green-700 cursor-pointer"
              >
                <option value="All Sortimen">All Sortimen</option>
                {SORTIMEN_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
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
              onClick={() => handleOpenInput()}
              className="px-4 py-2 bg-green-700 hover:bg-green-800 rounded text-xs font-bold text-white flex items-center gap-2 transition-colors cursor-pointer shadow-2xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Kavling</span>
            </button>
          )}
        </div>
      </section>

      {successBanner && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 rounded text-emerald-800 text-xs flex justify-between items-center animate-in fade-in">
          <span className="font-medium flex items-center gap-1.5">
            <Check className="w-4 h-4 text-emerald-700" />
            {successBanner}
          </span>
          <button
            type="button"
            onClick={() => setSuccessBanner(null)}
            className="text-emerald-700 hover:text-emerald-900 p-0.5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {pageError && (
        <ErrorBanner
          title="Gagal memproses data log"
          message={pageError}
          onRetry={handleRetryLoad}
          retryLabel="Muat Ulang"
        />
      )}

      {/* 2. Main Kavling Table */}
      <section className="p-4 bg-white rounded-[10px] border border-stone-200 shadow-2xs flex flex-col gap-3">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-green-700 text-green-700 font-bold uppercase tracking-wider">
                <th className="py-3 px-3 text-center">ID KAVLING</th>
                <th className="py-3 px-3 text-center">SORTIMEN</th>
                <th className="py-3 px-3 text-center">TOTAL VOLUME</th>
                <th className="py-3 px-3 text-center">TANGGAL</th>
                <th className="py-3 px-3 text-center">JML LOG</th>
                <th className="py-3 px-3 text-center">SUPPLIER</th>
                <th className="py-3 px-3 text-center w-12">DETAIL</th>

                {/* Kolom Aksi sesuai izin role */}
                {canAct && (
                  <th className="py-3 px-3 text-center w-12">ACTION</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filteredKavlingGroups.length === 0 ? (
                <tr>
                  <td
                    colSpan={7 + (canAct ? 1 : 0)}
                    className="py-14 text-center"
                  >
                    <div className="flex flex-col items-center justify-center gap-2 text-stone-400">
                      <Inbox className="w-8 h-8 stroke-[1.5]" />
                      <p className="text-sm font-semibold text-stone-600">
                        Belum ada data Kavling
                      </p>
                      <p className="text-xs text-stone-400">
                        {isManager
                          ? 'Belum ada data Kavling kayu yang dimasukkan oleh staf lapangan.'
                          : canCreate
                          ? 'Gunakan tombol "+ New Kavling" untuk meregistrasikan Kavling kayu gelondongan pertama.'
                          : 'Belum ada data Kavling yang dapat ditampilkan.'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedKavling.map((kavling) => (
                  <tr
                    key={kavling.kodeKavling}
                    className="text-green-700 hover:bg-stone-50 transition-colors"
                  >
                    <td className="py-3 px-3 text-center font-mono font-medium">
                      <span className="inline-flex items-center gap-1.5">
                        <span>{kavling.kodeKavling}</span>
                        {kavling.idPembelian != null && (
                          <span
                            className="px-1.5 py-0.2 rounded text-[10px] font-sans font-bold bg-blue-100 text-blue-700 border border-blue-200"
                            title="Kavling berasal dari transaksi Pembelian (PO)"
                          >
                            PO
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center font-normal">
                      {kavling.sortimen}
                    </td>
                    <td className="py-3 px-3 text-center font-medium">
                      {kavling.totalVolume.toLocaleString('id-ID', {minimumFractionDigits: 0, maximumFractionDigits: 3})} m³
                    </td>
                    <td className="py-3 px-3 text-center font-normal text-stone-600">
                      {formatDateID(kavling.tanggalMasuk)}
                    </td>
                    <td className="py-3 px-3 text-center font-mono text-green-700">
                      {kavling.logs.length}
                    </td>
                    <td className="py-3 px-3 text-center font-normal text-stone-600">
                      {kavling.suplier}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <button
                        type="button"
                        onClick={() => handleOpenKavlingDetail(kavling)}
                        className="p-1 text-green-700 hover:bg-green-100/70 rounded transition-colors inline-flex items-center justify-center cursor-pointer"
                        title="Lihat detail log dalam Kavling"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </td>

                    {canAct && (
                      <td className="py-3 px-3 text-center">
                        <div className="inline-flex items-center gap-1.5">
                          {kavling.stage === 'Log' && kavling.canSendToSawmill ? (
                            <button
                              type="button"
                              onClick={() => handleSendKavlingToSawmill(kavling)}
                              disabled={processingLogId === kavling.kodeKavling}
                              className="px-2.5 py-1 text-xs font-semibold rounded bg-amber-600 hover:bg-amber-700 text-white shadow-xs inline-flex items-center gap-1 cursor-pointer transition disabled:opacity-50"
                              title="Kirim seluruh Kavling ke proses Sawmill"
                            >
                              <Factory className="w-3.5 h-3.5" />
                              <span>{processingLogId === kavling.kodeKavling ? 'Memproses...' : 'Ke Sawmill'}</span>
                            </button>
                          ) : kavling.stage !== 'Log' ? (
                            <span className="px-2 py-0.5 text-[10px] font-medium text-amber-800 bg-amber-100 rounded border border-amber-300 inline-flex items-center gap-1">
                              <Factory className="w-2.5 h-2.5 text-amber-700" />
                              Sawmill
                            </span>
                          ) : null}

                          {kavling.canEdit && (
                            <button
                              type="button"
                              onClick={() => handleOpenInput(kavling.kodeKavling, kavling.sortimen as SortimenValue)}
                              className="p-1 text-green-700 hover:bg-green-100/70 rounded transition-colors inline-flex items-center justify-center cursor-pointer"
                              title="Tambah Log ke Kavling ini"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {kavling.canEdit && (
                            <button
                              type="button"
                              onClick={() => handleOpenEditKavling(kavling)}
                              className="p-1 text-blue-700 hover:bg-blue-100/70 rounded transition-colors inline-flex items-center justify-center cursor-pointer"
                              title="Edit Kavling"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {kavling.canDelete && kavling.logs.length === 1 && (
                            <button
                              type="button"
                              onClick={() => handleDeleteLog(kavling.logs[0])}
                              className="p-1 text-red-600 hover:bg-red-100/70 rounded transition-colors inline-flex items-center justify-center cursor-pointer"
                              title="Hapus Log tunggal"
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
          pageSize={PAGE_SIZE}
          totalItems={filteredKavlingGroups.length}
          totalCount={kavlingGroups.length}
          onPageChange={setPage}
        />
      </section>

      {/* 3. Bottom Capacity Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {capacityStats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.title}
              className="p-3 bg-white rounded border border-stone-200 shadow-2xs flex flex-col gap-2"
            >
              <div className="flex justify-between items-center">
                <span className="text-sm font-semibold text-green-700">
                  {stat.title}
                </span>
                <Icon className="w-5 h-5 text-green-700" />
              </div>
              <div className="flex justify-between items-center text-sm font-semibold text-green-700">
                <span>{stat.ratio}</span>
                <span>{stat.pct}%</span>
              </div>
              <div className="w-full h-2 bg-stone-100 rounded-full border border-green-700 overflow-hidden">
                <div
                  className="h-full bg-green-700 rounded-full transition-all"
                  style={{ width: `${stat.pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </section>

      {/* 4. Modal: Kavling Detail (with Log list + Add Log) */}
      {selectedKavling && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/40 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="relative w-full max-w-[800px] p-5 bg-orange-50 rounded-[10px] border border-stone-300 shadow-xl flex flex-col gap-4 max-h-[85vh] overflow-hidden">
            <div className="flex justify-between items-center pb-2 border-b border-stone-300/60 flex-shrink-0">
              <h2 className="text-stone-800 text-xl font-bold font-sans">
                Detail Kavling: {selectedKavling.kodeKavling}
              </h2>
              <button type="button" onClick={() => { setSelectedKavling(null); setKavlingLogs([]); }} className="p-1 text-stone-500 hover:text-stone-900 rounded">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 bg-white/80 rounded-[10px] border border-stone-800/80 text-xs flex flex-col flex-1 overflow-hidden">
              {/* Kavling Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4 p-3 bg-green-50 rounded border border-green-200">
                <div>
                  <p className="text-xs font-semibold text-green-700">Sortimen</p>
                  <p className="font-mono text-green-800">{selectedKavling.sortimen}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-green-700">Total Volume</p>
                  <p className="font-mono text-green-800">{kavlingLogs.reduce((s, l) => s + l.volume, 0).toLocaleString('id-ID', {minimumFractionDigits: 0, maximumFractionDigits: 3})} m³</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-green-700">Jumlah Log</p>
                  <p className="font-mono text-green-800">{kavlingLogs.length}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-green-700">Supplier</p>
                  <p className="font-mono text-green-800">{selectedKavling.suplier}</p>
                </div>
              </div>

              {/* Log List Table */}
              <div className="flex-1 overflow-auto">
                {kavlingLogs.length === 0 ? (
                  <div className="py-8 text-center text-stone-400">
                    <p className="font-semibold">Belum ada log dalam Kavling ini</p>
                    <p className="text-xs">Klik tombol "+ Log" untuk menambah batang log</p>
                  </div>
                ) : (
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-green-700 text-green-700 font-bold uppercase tracking-wider sticky top-0 bg-white/90 backdrop-blur-sm z-10">
                        <th className="py-2.5 px-2 text-center">ID LOG</th>
                        <th className="py-2.5 px-2 text-center">PANJANG (cm)</th>
                        <th className="py-2.5 px-2 text-center">DIAMETER (cm)</th>
                        <th className="py-2.5 px-2 text-center">VOLUME (m³)</th>
                        <th className="py-2.5 px-2 text-center">RENDEMEN (%)</th>
                        <th className="py-2.5 px-2 text-center">STATUS</th>
                        {(canUpdate || canDelete) && (
                          <th className="py-2.5 px-2 text-center w-16">ACTION</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {kavlingLogs.map((log) => (
                        <tr key={log.id_log} className="text-green-700 hover:bg-stone-50 transition-colors">
                          <td className="py-2 px-2 text-center font-mono font-medium">{log.id_log}</td>
                          <td className="py-2 px-2 text-center">{log.panjang ? log.panjang : <span className="text-stone-400">-</span>}</td>
                          <td className="py-2 px-2 text-center">{log.diameter ? log.diameter : <span className="text-stone-400">-</span>}</td>
                          <td className="py-2 px-2 text-center font-medium">{log.volume.toLocaleString('id-ID', {minimumFractionDigits: 0, maximumFractionDigits: 3})}</td>
                          <td className="py-2 px-2 text-center font-semibold">
                            {log.rendemen !== undefined ? `${log.rendemen.toFixed(2)}%` : '-'}
                          </td>
                          <td className="py-2 px-2 text-center">
                            {log.stage === 'Log' ? (
                              <span className="px-2 py-0.5 text-[10px] font-medium text-green-800 bg-green-100 rounded border border-green-300">Log</span>
                            ) : (
                              <span className="px-2 py-0.5 text-[10px] font-medium text-amber-800 bg-amber-100 rounded border border-amber-300">
                                {log.stage}
                              </span>
                            )}
                          </td>
                          {(canUpdate || canDelete) && (
                            <td className="py-2 px-2 text-center">
                              <div className="inline-flex items-center gap-1">
                                {canUpdate && log.stage === 'Log' && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEdit(log)}
                                    className="p-1 text-blue-700 hover:bg-blue-100/70 rounded transition-colors cursor-pointer"
                                    title="Edit Log"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {canDelete && log.stage === 'Log' && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteLog(log)}
                                    className="p-1 text-red-600 hover:bg-red-100/70 rounded transition-colors cursor-pointer"
                                    title="Hapus Log"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Add Log Button */}
              {canCreate && kavlingLogs.every(l => l.stage === 'Log') && (
                <div className="flex justify-end pt-3 border-t border-stone-200">
                  <button
                    type="button"
                    onClick={() => handleOpenInput(selectedKavling.kodeKavling!, selectedKavling.sortimen as SortimenValue)}
                    className="h-9 px-4 bg-green-700 hover:bg-green-800 text-white font-bold rounded flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Tambah Log</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 5. Modal: Input Batch / Log / Edit Log */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/40 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="relative w-full max-w-[560px] p-5 bg-orange-50 rounded-[10px] border border-stone-300 shadow-xl flex flex-col gap-3 max-h-[90vh] overflow-auto">
            <div className="flex justify-between items-center pb-2 border-b border-stone-300/60 flex-shrink-0">
              <h2 className="text-stone-800 text-xl font-bold font-sans">
                {modalMode === 'batch'
                  ? 'Input Kavling Baru'
                  : modalMode === 'log'
                  ? 'Tambah Log ke Kavling'
                  : modalMode === 'edit-kavling'
                  ? 'Edit Kavling'
                  : 'Edit Log'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setFormError(null);
                  setIsModalOpen(false);
                }}
                className="p-1 text-stone-500 hover:text-stone-900 rounded"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleFormSubmit}
              onInput={() => {
                if (formError) setFormError(null);
              }}
              className="p-4 bg-white/80 rounded-[10px] border border-stone-800/80 flex flex-col gap-3 text-xs flex-shrink-0"
            >
              {/* ID LOG / Kode Kavling */}
              <div className="flex flex-col gap-1">
                <label className="font-semibold text-green-700">
                  {modalMode === 'edit-kavling' ? 'Kode Kavling' : 'ID LOG'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={50}
                  placeholder={modalMode === 'batch' ? 'KAV-2026-X' : 'KAV-2026-X.1'}
                  value={formIdLog}
                  onChange={(e) => setFormIdLog(e.target.value)}
                  className="w-full h-10 px-3 bg-white border border-stone-800 rounded font-mono text-green-700 focus:outline-none focus:border-green-700"
                />
              </div>

              {/* Sortimen */}
              <div className="flex flex-col gap-1">
                <label className="font-semibold text-green-700">Sortimen</label>
                <div className="relative">
                  <select
                    value={formSortimen}
                    onChange={(e) => {
                      setFormSortimen(e.target.value as SortimenValue);
                      // Reset diameter when sortimen changes
                      setFormDiameter('');
                    }}
                    className="w-full h-10 pl-3 pr-8 bg-white border border-stone-300 rounded text-green-700 font-medium appearance-none focus:outline-none focus:border-green-700 cursor-pointer"
                  >
                    {SORTIMEN_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-stone-500 absolute right-2.5 top-3 pointer-events-none" />
                </div>
                {/* Diameter range hint */}
                {currentSortimenRange && modalMode !== 'edit-kavling' && (
                  <p className="text-[10px] text-stone-500 mt-1">
                    Diameter valid: {currentSortimenRange.minDiameter}–{currentSortimenRange.maxDiameter ? currentSortimenRange.maxDiameter : '∞'} cm
                  </p>
                )}
              </div>

              {/* Ukuran batch memakai kubikasi; input log memakai dimensi fisik */}
              {modalMode === 'edit-kavling' ? (
                <div className="p-3 bg-stone-100 rounded text-[11px] text-stone-600">
                  Mengubah Kode Kavling, Sortimen, atau Supplier akan memperbarui seluruh data log di dalam kavling ini.
                </div>
              ) : modalMode === 'batch' ? (
                <div className="flex flex-col gap-1">
                  <label className="font-semibold text-green-700" htmlFor="volume-kubikasi">
                    Volume Kubikasi (m³)
                  </label>
                  <input
                    id="volume-kubikasi"
                    type="number"
                    required
                    min={0.001}
                    step="0.001"
                    placeholder="Contoh: 2.5 (artinya 2,5 m³)"
                    value={formVolume}
                    onChange={(e) =>
                      setFormVolume(e.target.value === '' ? '' : Number(e.target.value))
                    }
                    className="w-full h-9 px-3 bg-white border border-stone-300 rounded text-green-700 focus:outline-none focus:border-green-700"
                  />
                  {formVolume !== '' && (
                    <p className="text-[10px] text-stone-500">
                      Tersimpan sebagai: <span className="font-semibold text-green-800">{Number(formVolume).toLocaleString('id-ID', {minimumFractionDigits: 0, maximumFractionDigits: 3})} m³</span> (pakai titik untuk desimal, contoh 2.5 = dua setengah)
                    </p>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-0.5">
                    <label className="text-[11px] text-green-700" htmlFor="panjang-log">Panjang (cm)</label>
                    <input
                      id="panjang-log"
                      type="number"
                      required
                      min={0.1}
                      step="any"
                      placeholder="100"
                      value={formPanjang}
                      onChange={(e) => setFormPanjang(e.target.value === '' ? '' : Number(e.target.value))}
                      className="w-full h-9 px-3 bg-white border border-stone-300 rounded text-green-700 focus:outline-none focus:border-green-700"
                    />
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <label className="text-[11px] text-green-700" htmlFor="diameter-log">Diameter (cm)</label>
                    <input
                      id="diameter-log"
                      type="number"
                      required
                      min={0.1}
                      step="any"
                      placeholder={currentSortimenRange ? String(currentSortimenRange.minDiameter) : '20'}
                      value={formDiameter}
                      onChange={(e) => setFormDiameter(e.target.value === '' ? '' : Number(e.target.value))}
                      className={`w-full h-9 px-3 bg-white rounded text-green-700 focus:outline-none focus:border-green-700 ${
                        diameterError ? 'border-red-500' : 'border-stone-300'
                      }`}
                    />
                    {diameterError && (
                      <p className="text-[10px] text-red-600 mt-0.5">{diameterError}</p>
                    )}
                  </div>
                </div>
              )}

              {/* Harga hanya untuk batch/edit, bukan input log */}
              {modalMode !== 'log' && (
                <div className="flex flex-col gap-1">
                  <label className="font-semibold text-green-700">
                    Harga Satuan (Rp){' '}
                    <span className="font-normal text-stone-500 text-[11px]">
                      (Opsional)
                    </span>
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    placeholder="Contoh: 1500000 (kosongkan jika 0)"
                    value={formHarga}
                    onChange={(e) =>
                      setFormHarga(
                        e.target.value === '' ? '' : Number(e.target.value)
                      )
                    }
                    className="w-full h-9 px-3 bg-white border border-stone-300 rounded text-green-700 focus:outline-none focus:border-green-700"
                  />
                </div>
              )}

              {/* Suplier Dropdown & Aksi Submit */}
              <div className="flex flex-col gap-1.5">
                <label className="font-semibold text-green-700">Suplier</label>
                <div className="flex items-center gap-3">
                  <div className="relative flex-1">
                    <select
                      value={supplierSelect}
                      onChange={(e) => setSupplierSelect(e.target.value)}
                      className="w-full h-10 pl-3 pr-8 bg-white border border-stone-300 rounded text-green-700 font-semibold appearance-none focus:outline-none focus:border-green-700 cursor-pointer"
                    >
                      {suppliersList.map((sup) => (
                        <option key={sup} value={sup}>
                          {sup}
                        </option>
                      ))}
                      <option value="__others__">Others (Lainnya...)</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-stone-500 absolute right-2.5 top-3 pointer-events-none" />
                  </div>

                  <button
                    type="submit"
                    className="h-10 px-4 bg-green-700 hover:bg-green-800 text-white font-bold rounded flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer shadow-2xs"
                  >
                    {modalMode === 'batch' ? (
                      <>
                        <Plus className="w-3.5 h-3.5" />
                        <span>Simpan Kavling</span>
                      </>
                    ) : modalMode === 'log' ? (
                      <>
                        <Plus className="w-3.5 h-3.5" />
                        <span>Simpan Log</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Simpan Perubahan</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Input teks khusus jika memilih Others */}
                {supplierSelect === '__others__' && (
                  <div className="mt-1 animate-in fade-in duration-150">
                    <input
                      type="text"
                      required
                      maxLength={100}
                      placeholder="Masukkan nama supplier lainnya..."
                      value={customSupplier}
                      onChange={(e) => setCustomSupplier(e.target.value)}
                      className="w-full h-9 px-3 bg-white border border-stone-300 rounded text-green-700 font-semibold focus:outline-none focus:border-green-700"
                      autoFocus
                    />
                  </div>
                )}
              </div>

              <FormError message={formError} />
            </form>
          </div>
        </div>
      )}

      {ConfirmDialog}
    </div>
  );
}