'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { X, Check, Plus, Trash2, Search } from 'lucide-react';
import { SalesCreatePayload, SalesPlankDetail } from '@/types/sales';
import { CustomerItem } from '@/types/customer';
import { toISODate } from '@/lib/dates';
import FormError from '@/components/FormError';
import { customerApi, stockApi } from '@/lib/api';

interface SalesDetailRow {
  idPlank?: number;
  referensiBarang: string;
  grade: string;
  thickness: string;
  length: string;
  width: string;
  randomant: string;
  kuantitasTerjual: string;
  hargaSatuan: string;
}

interface SalesModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: SalesCreatePayload) => void | Promise<void>;
  nextIndex: number;
}

const DEFAULT_ROW: SalesDetailRow = {
  referensiBarang: '',
  grade: 'Grade A',
  thickness: '3',
  length: '240',
  width: '20',
  randomant: '45',
  kuantitasTerjual: '1',
  hargaSatuan: '0',
};

export default function SalesModal({
  isOpen,
  onClose,
  onSubmit,
}: SalesModalProps) {
  const [idCustomer, setIdCustomer] = useState<string>('');
  const [tanggalJual, setTanggalJual] = useState<string>(toISODate());
  const [detailRows, setDetailRows] = useState<SalesDetailRow[]>([{ ...DEFAULT_ROW }]);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [customers, setCustomers] = useState<CustomerItem[]>([]);
  const [isLoadingCustomers, setIsLoadingCustomers] = useState(false);

  const [availablePlanks, setAvailablePlanks] = useState<SalesPlankDetail[]>([]);
  const [isLoadingPlanks, setIsLoadingPlanks] = useState(false);
  const [showPickerForIndex, setShowPickerForIndex] = useState<number | null>(null);
  const [plankSearch, setPlankSearch] = useState('');

  const fetchCustomers = useCallback(async () => {
    setIsLoadingCustomers(true);
    try {
      const data = await customerApi.list();
      setCustomers(data);
    } catch (err) {
      console.error('[SalesModal] Gagal memuat customer:', err);
    } finally {
      setIsLoadingCustomers(false);
    }
  }, []);

  const fetchAvailablePlanks = useCallback(async () => {
    setIsLoadingPlanks(true);
    try {
      const stockItems = await stockApi.list({ stage: 'ready-to-sale' });
      const mapped: SalesPlankDetail[] = stockItems.map((item) => ({
        idPlank: item.idPlank,
        kodePlank: item.kodePlank ?? `PLK-${item.idPlank}`,
        idLogAsal: item.idLogAsal,
        kodeLog: item.kodeLog ?? `LOG-${item.idLogAsal}`,
        sortimen: item.sortimen,
        grade: item.grade || 'Grade A',
        thickness: item.tinggi ?? 3,
        width: item.lebar ?? 20,
        length: item.panjang ?? 240,
        volume: item.volume ?? 0.1,
        quantity: 1,
        pricePerPiece: 0,
      }));
      setAvailablePlanks(mapped);
    } catch (err) {
      console.debug('[SalesModal] Stok backend belum tersedia');
      setAvailablePlanks([]);
    } finally {
      setIsLoadingPlanks(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      fetchCustomers();
      fetchAvailablePlanks();
      setIdCustomer(customers.length > 0 ? String(customers[0].id_backend) : '');
      setTanggalJual(toISODate());
      setDetailRows([{ ...DEFAULT_ROW }]);
      setFormError(null);
    }
  }, [isOpen, fetchCustomers, fetchAvailablePlanks]);

  const calculateAutoPriceLocal = (grade: string, thicknessStr: string, randomantStr: string) => {
    const t = parseFloat(thicknessStr) || 3;
    const r = parseFloat(randomantStr) || 45;
    let base = 3500000;
    if (grade === 'Grade A') base = 4500000;
    else if (grade === 'Grade B') base = 3500000;
    else if (grade === 'Grade C') base = 2500000;

    const factor = 1 + Math.max(0, r - 40) / 200;
    return Math.round(base * factor * (t / 100));
  };

  const handleAddRow = () => {
    setDetailRows((prev) => [...prev, { ...DEFAULT_ROW }]);
  };

  const handleRemoveRow = (index: number) => {
    if (detailRows.length <= 1) return;
    setDetailRows((prev) => prev.filter((_, i) => i !== index));
  };

  const handleUpdateRow = (index: number, field: keyof SalesDetailRow, value: string) => {
    setDetailRows((prev) =>
      prev.map((row, i) => {
        if (i !== index) return row;
        const updated = { ...row, [field]: value };
        if (['grade', 'thickness', 'randomant'].includes(field)) {
          updated.hargaSatuan = String(
            calculateAutoPriceLocal(updated.grade, updated.thickness, updated.randomant)
          );
        }
        return updated;
      })
    );
    if (formError) setFormError(null);
  };

  const handleSelectPlankForRow = (index: number, plank: SalesPlankDetail) => {
    setDetailRows((prev) =>
      prev.map((row, i) => {
        if (i !== index) return row;
        const grade = plank.grade || 'Grade A';
        const thickness = String(plank.thickness);
        const length = String(plank.length);
        const width = String(plank.width);
        const randomant = '45';
        const harga = String(calculateAutoPriceLocal(grade, thickness, randomant));
        return {
          ...row,
          idPlank: plank.idPlank,
          referensiBarang: plank.kodePlank,
          grade,
          thickness,
          length,
          width,
          randomant,
          hargaSatuan: harga,
        };
      })
    );
    setShowPickerForIndex(null);
  };

  const totalCost = detailRows.reduce(
    (sum, row) => sum + (parseFloat(row.kuantitasTerjual) || 0) * (parseFloat(row.hargaSatuan) || 0),
    0
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    if (!idCustomer || Number(idCustomer) <= 0) {
      setFormError('Customer wajib dipilih');
      return;
    }

    for (let i = 0; i < detailRows.length; i++) {
      const row = detailRows[i];
      if (!row.referensiBarang.trim()) {
        setFormError(`Baris #${i + 1}: Referensi barang / kode plank wajib diisi`);
        return;
      }
      if (Number(row.kuantitasTerjual) <= 0) {
        setFormError(`Baris #${i + 1}: Kuantitas terjual harus lebih dari 0`);
        return;
      }
    }

    setIsSaving(true);
    setFormError(null);

    try {
      const detailPenjualan = detailRows.map((row) => ({
        referensiBarang: row.referensiBarang,
        idPlank: row.idPlank,
        kuantitasTerjual: Number(row.kuantitasTerjual),
        hargaSatuan: Number(row.hargaSatuan) || 0,
      }));

      const payload: SalesCreatePayload = {
        idCustomer: Number(idCustomer),
        tanggalJual,
        detailPenjualan,
      };

      await onSubmit(payload);
      onClose();
    } catch (err: any) {
      setFormError(err?.message || 'Gagal menyimpan transaksi penjualan');
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/40 backdrop-blur-xs font-sans animate-in fade-in duration-150">
      <div className="relative w-full max-w-[950px] p-5 bg-orange-50 rounded-[10px] border border-stone-300 shadow-xl flex flex-col gap-3 max-h-[92vh] overflow-y-auto">
        <div className="flex justify-between items-center pb-2 border-b border-stone-300/60">
          <h2 className="text-stone-800 text-xl font-bold font-sans">Add New Sales Order (Penjualan)</h2>
          <button type="button" onClick={onClose} className="p-1 text-stone-500 hover:text-stone-900 rounded transition-colors cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 bg-white/90 rounded-[10px] border border-stone-800 flex flex-col gap-4 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="font-semibold text-green-700">Customer <span className="text-red-500">*</span></label>
              <div className="relative">
                {isLoadingCustomers ? (
                  <div className="w-full h-10 px-3 bg-white border border-stone-300 rounded flex items-center text-stone-500 text-xs">Memuat customer...</div>
                ) : (
                  <select
                    required
                    value={idCustomer}
                    onChange={(e) => setIdCustomer(e.target.value)}
                    className="w-full h-10 pl-3 pr-10 bg-white border border-stone-300 rounded text-stone-900 font-medium focus:outline-none focus:border-green-700 cursor-pointer"
                  >
                    <option value="">Pilih Customer</option>
                    {customers.map((c) => (
                      <option key={c.id_backend} value={String(c.id_backend)}>
                        {c.nama} ({c.id_customer})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className="font-semibold text-green-700">Tanggal Jual <span className="text-red-500">*</span></label>
              <input
                type="date"
                required
                value={tanggalJual}
                onChange={(e) => setTanggalJual(e.target.value)}
                className="w-full h-10 px-3 bg-white border border-stone-300 rounded text-stone-900 focus:outline-none focus:border-green-700"
              />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex justify-between items-center">
              <label className="font-semibold text-green-700 text-sm">Detail Item Penjualan</label>
              <button
                type="button"
                onClick={handleAddRow}
                className="px-3 py-1.5 bg-green-700 hover:bg-green-800 text-white rounded font-medium flex items-center gap-1.5 transition-colors cursor-pointer text-xs shadow-2xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Baris</span>
              </button>
            </div>

            <div className="border border-stone-300 rounded overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-stone-100 border-b border-stone-300 text-stone-700 font-semibold">
                    <th className="py-2.5 px-2 text-left w-36">Kode / Ref Barang</th>
                    <th className="py-2.5 px-2 text-center w-24">Grade</th>
                    <th className="py-2.5 px-2 text-center w-16">Tebal</th>
                    <th className="py-2.5 px-2 text-center w-16">Panjang</th>
                    <th className="py-2.5 px-2 text-center w-16">Lebar</th>
                    <th className="py-2.5 px-2 text-center w-16">Rand%</th>
                    <th className="py-2.5 px-2 text-center w-16">Qty</th>
                    <th className="py-2.5 px-2 text-right w-28">Harga Satuan (Rp)</th>
                    <th className="py-2.5 px-2 text-right w-28">Subtotal (Rp)</th>
                    <th className="py-2.5 px-2 text-center w-12">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200 bg-white">
                  {detailRows.map((row, index) => {
                    const subtotal = (parseFloat(row.kuantitasTerjual) || 0) * (parseFloat(row.hargaSatuan) || 0);
                    return (
                      <tr key={index} className="hover:bg-stone-50/80">
                        <td className="p-2 relative">
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              required
                              placeholder="Ketik / Pilih SKU"
                              value={row.referensiBarang}
                              onChange={(e) => handleUpdateRow(index, 'referensiBarang', e.target.value)}
                              className="w-full h-8 px-2 bg-white border border-stone-300 rounded font-mono text-green-700 focus:outline-none focus:border-green-700"
                            />
                            <button
                              type="button"
                              title="Ambil dari Stok"
                              onClick={() => setShowPickerForIndex(showPickerForIndex === index ? null : index)}
                              className="h-8 px-2 bg-stone-100 hover:bg-stone-200 border border-stone-300 rounded text-stone-700 flex items-center justify-center cursor-pointer"
                            >
                              <Search className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {showPickerForIndex === index && (
                            <div className="absolute left-0 top-full mt-1 z-30 w-80 bg-white border border-stone-300 rounded shadow-xl p-2 flex flex-col gap-2">
                              <div className="flex justify-between items-center text-xs font-semibold text-stone-700 border-b pb-1">
                                <span>Pilih dari Stok Siap Jual</span>
                                <button type="button" onClick={() => setShowPickerForIndex(null)} className="text-stone-400 hover:text-stone-700">
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <input
                                type="text"
                                placeholder="Cari kode..."
                                value={plankSearch}
                                onChange={(e) => setPlankSearch(e.target.value)}
                                className="w-full h-7 px-2 text-xs border rounded"
                              />
                              <div className="max-h-44 overflow-y-auto divide-y">
                                {availablePlanks
                                  .filter((p) => p.kodePlank.toLowerCase().includes(plankSearch.toLowerCase()))
                                  .map((p) => (
                                    <div
                                      key={p.idPlank}
                                      onClick={() => handleSelectPlankForRow(index, p)}
                                      className="py-1.5 px-2 hover:bg-green-50 cursor-pointer flex justify-between items-center text-[11px]"
                                    >
                                      <span className="font-mono text-green-700 font-semibold">{p.kodePlank}</span>
                                      <span className="text-stone-500">{p.grade} | T:{p.thickness}</span>
                                    </div>
                                  ))}
                              </div>
                            </div>
                          )}
                        </td>

                        <td className="p-2">
                          <select
                            value={row.grade}
                            onChange={(e) => handleUpdateRow(index, 'grade', e.target.value)}
                            className="w-full h-8 px-1 bg-white border border-stone-300 rounded text-green-700 font-semibold focus:outline-none focus:border-green-700 cursor-pointer"
                          >
                            <option value="Grade A">Grade A</option>
                            <option value="Grade B">Grade B</option>
                            <option value="Grade C">Grade C</option>
                          </select>
                        </td>

                        <td className="p-2">
                          <input
                            type="number"
                            step="0.1"
                            value={row.thickness}
                            onChange={(e) => handleUpdateRow(index, 'thickness', e.target.value)}
                            className="w-full h-8 px-1 text-center bg-white border border-stone-300 rounded font-mono focus:outline-none focus:border-green-700"
                          />
                        </td>

                        <td className="p-2">
                          <input
                            type="number"
                            step="0.1"
                            value={row.length}
                            onChange={(e) => handleUpdateRow(index, 'length', e.target.value)}
                            className="w-full h-8 px-1 text-center bg-white border border-stone-300 rounded font-mono focus:outline-none focus:border-green-700"
                          />
                        </td>

                        <td className="p-2">
                          <input
                            type="number"
                            step="0.1"
                            value={row.width}
                            onChange={(e) => handleUpdateRow(index, 'width', e.target.value)}
                            className="w-full h-8 px-1 text-center bg-white border border-stone-300 rounded font-mono focus:outline-none focus:border-green-700"
                          />
                        </td>

                        <td className="p-2">
                          <input
                            type="number"
                            step="1"
                            value={row.randomant}
                            onChange={(e) => handleUpdateRow(index, 'randomant', e.target.value)}
                            className="w-full h-8 px-1 text-center bg-white border border-stone-300 rounded font-mono focus:outline-none focus:border-green-700"
                          />
                        </td>

                        <td className="p-2">
                          <input
                            type="number"
                            min="1"
                            step="1"
                            required
                            value={row.kuantitasTerjual}
                            onChange={(e) => handleUpdateRow(index, 'kuantitasTerjual', e.target.value)}
                            className="w-full h-8 px-1 text-center bg-white border border-stone-300 rounded font-mono focus:outline-none focus:border-green-700"
                          />
                        </td>

                        <td className="p-2">
                          <input
                            type="number"
                            step="1000"
                            required
                            value={row.hargaSatuan}
                            onChange={(e) => handleUpdateRow(index, 'hargaSatuan', e.target.value)}
                            className="w-full h-8 px-2 text-right bg-stone-50 border border-stone-300 rounded font-mono text-stone-900 focus:outline-none focus:border-green-700"
                          />
                        </td>

                        <td className="p-2 text-right font-mono font-semibold text-green-700">
                          Rp {subtotal.toLocaleString('id-ID')}
                        </td>

                        <td className="p-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveRow(index)}
                            disabled={detailRows.length <= 1}
                            className="p-1.5 text-red-600 hover:bg-red-50 rounded disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end items-center gap-4 p-3 bg-green-50 border border-green-200 rounded">
              <span className="text-xs font-semibold text-green-800">Total Keseluruhan Order:</span>
              <span className="text-base font-bold font-mono text-green-900">
                Rp {totalCost.toLocaleString('id-ID')}
              </span>
            </div>
          </div>

          <FormError message={formError} />

          <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded font-medium transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="h-9 px-5 bg-green-700 hover:bg-green-800 text-white font-bold rounded flex items-center gap-2 transition-colors cursor-pointer shadow-2xs disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              <span>{isSaving ? 'Menyimpan...' : 'Simpan Sales Order'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
