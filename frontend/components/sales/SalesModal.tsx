'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { X, Check, ChevronDown, Search, Filter, Package } from 'lucide-react';
import { SalesModalFormData, SalesPlankDetail } from '@/types/sales';
import { CustomerItem } from '@/types/customer';
import { toISODate } from '@/lib/dates';
import FormError from '@/components/FormError';
import { firstError, required, positiveNumber, positiveInteger, maxLength } from '@/lib/validation';
import { customerApi, stockApi } from '@/lib/api';

interface SalesModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: SalesModalFormData) => void;
  nextIndex: number;
}

export default function SalesModal({
  isOpen,
  onClose,
  onSubmit,
  nextIndex,
}: SalesModalProps) {
  // Form state
  const [formData, setFormData] = useState<SalesModalFormData>({
    id_transaksi: '',
    idCustomer: '',
    nama_customer: '',
    tanggal: toISODate(),
    grade: 'Grade A',
    thickness: '',
    length: '',
    width: '',
    kuantitas: '',
    harga_total: '',
    selectedPlanks: [],
  });
  const [formError, setFormError] = useState<string | null>(null);

  // Customer dropdown
  const [customers, setCustomers] = useState<CustomerItem[]>([]);
  const [isLoadingCustomers, setIsLoadingCustomers] = useState(false);

  // Stock/plank checklist
  const [availablePlanks, setAvailablePlanks] = useState<SalesPlankDetail[]>([]);
  const [isLoadingPlanks, setIsLoadingPlanks] = useState(false);
  const [plankSearch, setPlankSearch] = useState('');
  const [plankGradeFilter, setPlankGradeFilter] = useState('All Grade');
  const [showOnlyMatching, setShowOnlyMatching] = useState(true);

  // Fetch customers on open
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

  // Fetch available planks from stock (ready to sale)
  const fetchAvailablePlanks = useCallback(async () => {
    setIsLoadingPlanks(true);
    try {
      // Get stock with stage 'ready-to-sale' or similar
      const stockItems = await stockApi.list({ stage: 'ready-to-sale' });
      // Map to SalesPlankDetail format
      const mapped: SalesPlankDetail[] = stockItems.map((item) => ({
        idPlank: item.idPlank,
        kodePlank: item.kodePlank ?? `PLK-${item.idPlank}`,
        idLogAsal: item.idLogAsal,
        kodeLog: item.kodeLog ?? `LOG-${item.idLogAsal}`,
        sortimen: item.sortimen,
        grade: item.grade,
        thickness: item.tinggi,
        width: item.lebar,
        length: item.panjang,
        volume: item.volume,
        quantity: 1,
        pricePerPiece: 0,
      }));
      setAvailablePlanks(mapped);
    } catch (err) {
      // Backend /stock belum siap - fallback ke data kosong
      console.debug('[SalesModal] Backend /stock belum tersedia, checklist plank kosong');
      setAvailablePlanks([]);
    } finally {
      setIsLoadingPlanks(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      fetchCustomers();
      fetchAvailablePlanks();
      setFormData({
        id_transaksi: `TRX-${String(nextIndex).padStart(3, '0')}`,
        idCustomer: '',
        nama_customer: '',
        tanggal: toISODate(),
        grade: 'Grade A',
        thickness: '',
        length: '',
        width: '',
        kuantitas: '',
        harga_total: '',
        selectedPlanks: [],
      });
    }
  }, [isOpen, nextIndex, fetchCustomers, fetchAvailablePlanks]);

  const updateForm = (patch: Partial<SalesModalFormData>) => {
    setFormData((prev) => ({ ...prev, ...patch }));
    if (formError) setFormError(null);
  };

  // Handle customer selection
  const handleCustomerChange = (customerId: string) => {
    const selected = customers.find((c) => String(c.id_backend) === customerId);
    updateForm({
      idCustomer: customerId ? Number(customerId) : '',
      nama_customer: selected?.nama ?? '',
    });
  };

  // Filter planks based on form criteria
  const filteredPlanks = useMemo(() => {
    let result = availablePlanks;

    // Search filter
    if (plankSearch.trim()) {
      const q = plankSearch.toLowerCase();
      result = result.filter(
        (p) =>
          p.kodePlank.toLowerCase().includes(q) ||
          p.kodeLog.toLowerCase().includes(q) ||
          p.sortimen.toLowerCase().includes(q) ||
          p.grade.toLowerCase().includes(q)
      );
    }

    // Grade filter
    if (plankGradeFilter !== 'All Grade') {
      result = result.filter((p) => p.grade === plankGradeFilter);
    }

    // Match form criteria (grade + dimensions)
    if (showOnlyMatching) {
      const grade = formData.grade;
      const thickness = formData.thickness ? Number(formData.thickness) : null;
      const length = formData.length ? Number(formData.length) : null;
      const width = formData.width ? Number(formData.width) : null;

      result = result.filter((p) => {
        let match = true;
        if (grade) match = match && p.grade === grade;
        if (thickness !== null) match = match && p.thickness === thickness;
        if (length !== null) match = match && p.length === length;
        if (width !== null) match = match && p.width === width;
        return match;
      });
    }

    return result;
  }, [availablePlanks, plankSearch, plankGradeFilter, showOnlyMatching, formData]);

  // Handle plank checkbox toggle
  const togglePlank = (plank: SalesPlankDetail) => {
    const isSelected = formData.selectedPlanks.some((p) => p.idPlank === plank.idPlank);
    if (isSelected) {
      updateForm({
        selectedPlanks: formData.selectedPlanks.filter((p) => p.idPlank !== plank.idPlank),
      });
    } else {
      // Add with default quantity 1
      updateForm({
        selectedPlanks: [...formData.selectedPlanks, { ...plank, quantity: 1, pricePerPiece: 0 }],
      });
    }
  };

  // Update selected plank quantity
  const updatePlankQuantity = (plankId: number, qty: number) => {
    updateForm({
      selectedPlanks: formData.selectedPlanks.map((p) =>
        p.idPlank === plankId ? { ...p, quantity: Math.max(1, qty) } : p
      ),
    });
  };

  // Quantity taken for a given plank (0 if not selected)
  const getPlankQty = (plankId: number) =>
    formData.selectedPlanks.find((p) => p.idPlank === plankId)?.quantity ?? 0;

  // Auto-calculate total quantity from selected planks
  const totalSelectedQty = formData.selectedPlanks.reduce((sum, p) => sum + p.quantity, 0);

  // Auto-calculate unit price from total price / total qty
  const unitPrice = formData.harga_total && totalSelectedQty > 0
    ? Math.round(Number(formData.harga_total) / totalSelectedQty)
    : 0;

  const handleClose = () => {
    setFormError(null);
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const validationError = firstError(
      required(formData.id_transaksi, 'ID Transaksi'),
      maxLength(formData.id_transaksi, 'ID Transaksi', 50),
      required(formData.idCustomer, 'Customer'),
      required(formData.tanggal, 'Tanggal'),
      required(formData.grade, 'Grade'),
      positiveNumber(formData.thickness, 'Ketebalan'),
      positiveNumber(formData.length, 'Panjang'),
      positiveNumber(formData.width, 'Lebar'),
      positiveInteger(formData.kuantitas, 'Kuantitas'),
      positiveNumber(formData.harga_total, 'Total Harga'),
      formData.selectedPlanks.length === 0 ? 'Minimal pilih 1 plank kayu' : null,
      totalSelectedQty !== Number(formData.kuantitas)
        ? `Total kuantitas plank terpilih (${totalSelectedQty}) harus sama dengan Kuantitas order (${formData.kuantitas})`
        : null
    );

    if (validationError) {
      setFormError(validationError);
      return;
    }

    // Sync selected planks pricePerPiece with calculated unit price
    const finalPlanks = formData.selectedPlanks.map((p) => ({
      ...p,
      pricePerPiece: unitPrice,
    }));

    setFormError(null);
    onSubmit({
      ...formData,
      selectedPlanks: finalPlanks,
    });
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/40 backdrop-blur-xs font-sans animate-in fade-in duration-150">
      <div className="relative w-full max-w-[900px] p-5 bg-orange-50 rounded-[10px] border border-stone-300 shadow-xl flex flex-col gap-3 max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center pb-2 border-b border-stone-300/60">
          <h2 className="text-stone-800 text-xl font-bold font-sans">Add New Sales Order</h2>
          <button type="button" onClick={handleClose} className="p-1 text-stone-500 hover:text-stone-900 rounded transition-colors cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 bg-white/80 rounded-[10px] border border-stone-800 flex flex-col gap-3 text-xs" onInput={() => formError && setFormError(null)}>
          {/* Row 1: Transaction ID & Date */}
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="font-semibold text-green-700">Transaction ID</label>
              <input type="text" required maxLength={50} value={formData.id_transaksi} onChange={(e) => updateForm({ id_transaksi: e.target.value })} className="w-full h-10 px-3 bg-white border border-stone-800 rounded font-mono text-green-700 focus:outline-none focus:border-green-700" />
            </div>
            <div className="flex flex-col gap-1">
              <label className="font-semibold text-green-700">Tanggal</label>
              <input type="date" required value={formData.tanggal} onChange={(e) => updateForm({ tanggal: e.target.value })} className="w-full h-9 px-3 bg-white border border-stone-300 rounded text-stone-900 focus:outline-none focus:border-green-700" />
            </div>
          </div>

          {/* Row 2: Customer Dropdown */}
          <div className="flex flex-col gap-1">
            <label className="font-semibold text-green-700">Customer <span className="text-red-500">*</span></label>
            <div className="relative">
              {isLoadingCustomers ? (
                <div className="w-full h-10 px-3 bg-white border border-stone-300 rounded flex items-center text-stone-500 text-xs">Memuat customer...</div>
              ) : (
                <select
                  required
                  value={formData.idCustomer === '' ? '' : String(formData.idCustomer)}
                  onChange={(e) => handleCustomerChange(e.target.value)}
                  className="w-full h-10 pl-3 pr-10 bg-white border border-stone-300 rounded text-stone-900 font-medium focus:outline-none focus:border-green-700 appearance-none cursor-pointer"
                >
                  <option value="">Pilih Customer</option>
                  {customers.map((c) => (
                    <option key={c.id_backend} value={String(c.id_backend)}>
                      {c.nama} ({c.id_customer})
                    </option>
                  ))}
                </select>
              )}
              <ChevronDown className="w-4 h-4 text-stone-500 absolute right-2.5 top-2.5 pointer-events-none" />
            </div>
            {customers.length === 0 && !isLoadingCustomers && (
              <p className="text-[11px] text-amber-700">Belum ada data customer. Tambah di halaman Customer.</p>
            )}
          </div>

          {/* Row 3: Spesifikasi Order - Grade & Dimensi */}
          <fieldset className="border border-stone-200 rounded p-3">
            <legend className="font-semibold text-green-700 px-2">Spesifikasi Order Kayu</legend>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-2">
              <div className="flex flex-col gap-1">
                <label className="font-semibold text-green-700">Grade <span className="text-red-500">*</span></label>
                <div className="relative">
                  <select value={formData.grade} onChange={(e) => updateForm({ grade: e.target.value })} className="w-full h-9 pl-3 pr-8 bg-white border border-stone-300 rounded text-green-700 font-semibold appearance-none focus:outline-none focus:border-green-700 cursor-pointer">
                    <option value="Grade A">Grade A</option>
                    <option value="Grade B">Grade B</option>
                    <option value="Grade C">Grade C</option>
                  </select>
                  <ChevronDown className="w-4 h-4 text-stone-500 absolute right-2.5 top-2.5 pointer-events-none" />
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-semibold text-green-700">Tebal (cm) <span className="text-red-500">*</span></label>
                <input type="number" step="0.1" min="0.1" required value={formData.thickness} onChange={(e) => updateForm({ thickness: e.target.value === '' ? '' : Number(e.target.value) })} placeholder="5" className="w-full h-9 px-3 bg-white border border-stone-300 rounded text-stone-900 focus:outline-none focus:border-green-700" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-semibold text-green-700">Panjang (cm) <span className="text-red-500">*</span></label>
                <input type="number" step="0.1" min="0.1" required value={formData.length} onChange={(e) => updateForm({ length: e.target.value === '' ? '' : Number(e.target.value) })} placeholder="240" className="w-full h-9 px-3 bg-white border border-stone-300 rounded text-stone-900 focus:outline-none focus:border-green-700" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-semibold text-green-700">Lebar (cm) <span className="text-red-500">*</span></label>
                <input type="number" step="0.1" min="0.1" required value={formData.width} onChange={(e) => updateForm({ width: e.target.value === '' ? '' : Number(e.target.value) })} placeholder="20" className="w-full h-9 px-3 bg-white border border-stone-300 rounded text-stone-900 focus:outline-none focus:border-green-700" />
              </div>
            </div>
          </fieldset>

          {/* Row 4: Kuantitas & Total Harga */}
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="font-semibold text-green-700">Kuantitas (pcs) <span className="text-red-500">*</span></label>
              <input type="number" min="1" step="1" required value={formData.kuantitas} onChange={(e) => updateForm({ kuantitas: e.target.value === '' ? '' : Number(e.target.value) })} className="w-full h-9 px-3 bg-white border border-stone-300 rounded text-stone-900 focus:outline-none focus:border-green-700" />
            </div>
            <div className="flex flex-col gap-1">
              <label className="font-semibold text-green-700">Total Harga (Rp) <span className="text-red-500">*</span></label>
              <input type="number" min="1" step="1000" required value={formData.harga_total} onChange={(e) => updateForm({ harga_total: e.target.value === '' ? '' : Number(e.target.value) })} className="w-full h-9 px-3 bg-white border border-stone-300 rounded font-mono text-stone-900 focus:outline-none focus:border-green-700" />
              {unitPrice > 0 && <p className="text-[11px] text-stone-500">Harga/pcs: Rp {unitPrice.toLocaleString('id-ID')}</p>}
            </div>
          </div>

          {/* Row 5: Checklist Pilih Kayu / Plank */}
          <fieldset className="border border-stone-200 rounded p-3">
            <legend className="font-semibold text-green-700 px-2 flex items-center gap-2">
              <Package className="w-4 h-4" />
              Checklist Pilih Kayu / Plank (Stok Siap Jual)
              <span className="text-xs bg-green-100 text-green-800 px-2 py-0.5 rounded">
                {formData.selectedPlanks.length} terpilih / {totalSelectedQty} pcs
              </span>
            </legend>
            <div className="mt-2 flex flex-col gap-2">
              {/* Filter toolbar */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-48">
                  <Search className="w-4 h-4 text-stone-400 absolute left-2.5 top-2.5 pointer-events-none" />
                  <input type="text" placeholder="Cari kode/grade/sortimen..." value={plankSearch} onChange={(e) => setPlankSearch(e.target.value)} className="w-full h-8 pl-9 pr-3 text-xs bg-white border border-stone-300 rounded focus:outline-none focus:border-green-700" />
                </div>
                <div className="relative">
                  <Filter className="w-4 h-4 text-stone-400 absolute left-2.5 top-2.5 pointer-events-none" />
                  <select value={plankGradeFilter} onChange={(e) => setPlankGradeFilter(e.target.value)} className="appearance-none pr-8 pl-9 py-1.5 text-xs text-green-700 font-medium bg-white rounded border border-stone-300 focus:outline-none focus:border-green-700 cursor-pointer">
                    <option value="All Grade">All Grade</option>
                    <option value="Grade A">Grade A</option>
                    <option value="Grade B">Grade B</option>
                    <option value="Grade C">Grade C</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-stone-500 absolute right-2.5 top-2.5 pointer-events-none" />
                </div>
                <label className="flex items-center gap-1.5 text-xs text-stone-600 cursor-pointer">
                  <input type="checkbox" checked={showOnlyMatching} onChange={(e) => setShowOnlyMatching(e.target.checked)} className="w-4 h-4 text-green-700 border-stone-300 rounded focus:ring-green-500" />
                  <span>Hanya yang cocok spesifikasi</span>
                </label>
              </div>

              {/* Plank list */}
              {isLoadingPlanks ? (
                <div className="py-4 text-center text-stone-500 text-xs">Memuat stok kayu...</div>
              ) : filteredPlanks.length === 0 ? (
                <div className="py-4 text-center text-stone-400 text-xs">
                  {showOnlyMatching ? 'Tidak ada plank yang cocok spesifikasi order. Coba ubah filter atau nonaktifkan "Hanya yang cocok".' : 'Belum ada stok kayu siap jual di backend.'}
                </div>
              ) : (
                <div className="max-h-64 overflow-y-auto border border-stone-200 rounded">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-stone-50 border-b border-stone-200 text-stone-600">
                        <th className="py-2 px-2 text-center w-10">Pilih</th>
                        <th className="py-2 px-2 text-left">Kode Plank</th>
                        <th className="py-2 px-2 text-left">Kode Log</th>
                        <th className="py-2 px-2 text-center">Grade</th>
                        <th className="py-2 px-2 text-center">T x P x L (cm)</th>
                        <th className="py-2 px-2 text-center">Vol (m³)</th>
                        <th className="py-2 px-2 text-center">Qty</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {filteredPlanks.map((plank) => {
                        const isSelected = formData.selectedPlanks.some((p) => p.idPlank === plank.idPlank);
                        return (
                        <tr key={plank.idPlank} className={isSelected ? 'bg-green-50' : 'hover:bg-stone-50'}>
                          <td className="py-2 px-2 text-center">
                            <input type="checkbox" checked={isSelected} onChange={() => togglePlank(plank)} className="w-4 h-4 text-green-700 border-stone-300 rounded focus:ring-green-500 cursor-pointer" />
                          </td>
                          <td className="py-2 px-2 font-mono text-green-700">{plank.kodePlank}</td>
                          <td className="py-2 px-2 font-mono text-stone-600">{plank.kodeLog}</td>
                          <td className="py-2 px-2 text-center">
                            <span className="inline-block px-1.5 py-0.5 border border-green-700 rounded-xs text-[10px] font-semibold">{plank.grade}</span>
                          </td>
                          <td className="py-2 px-2 text-center font-mono">{plank.thickness} x {plank.length} x {plank.width}</td>
                          <td className="py-2 px-2 text-center font-mono">{plank.volume.toFixed(3)}</td>
                          <td className="py-2 px-2 text-center">
                            <input
                              type="number"
                              min="1"
                              step="1"
                              disabled={!isSelected}
                              value={isSelected ? getPlankQty(plank.idPlank) : ''}
                              onChange={(e) => updatePlankQuantity(plank.idPlank, Number(e.target.value))}
                              placeholder="-"
                              className="w-16 h-7 px-2 text-center bg-white border border-stone-300 rounded text-stone-900 focus:outline-none focus:border-green-700 disabled:bg-stone-100 disabled:text-stone-400"
                            />
                          </td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Selected planks summary */}
            {formData.selectedPlanks.length > 0 && (
              <div className="mt-3 p-3 bg-green-50 border border-green-200 rounded">
                <p className="font-semibold text-green-800 text-xs mb-2">Plank Terpilih:</p>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-1 text-[11px]">
                  {formData.selectedPlanks.map((p, i) => (
                    <div key={p.idPlank} className="flex items-center gap-1.5">
                      <span className="w-5 h-5 bg-green-700 text-white rounded-full flex items-center justify-center text-[10px] font-bold">{i + 1}</span>
                      <span className="font-mono">{p.kodePlank}</span>
                      <span className="text-stone-500">×{p.quantity}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </fieldset>

          <FormError message={formError} />

          {/* Submit */}
          <div className="flex justify-end pt-2 border-t border-stone-200">
            <button type="submit" className="h-10 px-5 bg-green-700 hover:bg-green-800 text-white font-bold rounded flex items-center gap-2 transition-colors cursor-pointer shadow-2xs">
              <Check className="w-3.5 h-3.5" />
              <span>Save Sales Order</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}