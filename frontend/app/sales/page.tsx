'use client';

import React, { useEffect, useState } from 'react';
import { Search, Plus, ChevronDown, RefreshCw, AlertCircle } from 'lucide-react';
import { SalesItem, SalesPlankDetail, SalesOrder, SalesCreatePayload, SalesDetailPayload } from '@/types/sales';
import SalesStatCards from '@/components/sales/SalesStatCards';
import SalesTable from '@/components/sales/SalesTable';
import SalesModal from '@/components/sales/SalesModal';
import useSessionUser from '@/lib/useSessionUser';
import { can } from '@/lib/permissions';
import { printOfficialDocument } from '@/lib/export';
import { formatDateID } from '@/lib/dates';
import { salesApi } from '@/lib/api';

/** Map backend SalesOrder to frontend SalesItem. */
function mapSalesOrderToItem(order: SalesOrder): SalesItem {
  const detailPlanks: SalesPlankDetail[] = (order.detailPenjualan || []).map((d, idx) => ({
    idPlank: d.idPlank ?? idx + 1,
    kodePlank: d.kodePlank ?? d.referensiBarang,
    idLogAsal: d.idLog ?? 0,
    kodeLog: d.kodeLog ?? (d.idLog ? `LOG-${d.idLog}` : '-'),
    sortimen: d.sortimen ?? '-',
    grade: d.grade ?? '-',
    thickness: d.tinggi ?? 0, // cm (0 = belum tersedia dari backend)
    width: d.lebar ?? 0,      // cm
    length: d.panjang ?? 0,   // cm
    volume: d.volume ?? 0,    // m³
    quantity: d.kuantitasTerjual,
    pricePerPiece: d.hargaSatuan,
  }));

  const totalHarga = order.totalHarga ?? detailPlanks.reduce((sum, p) => sum + p.pricePerPiece * p.quantity, 0);

  // Map backend status to frontend status
  let status: SalesItem['status'] = 'Pending';
  if (order.statusVerifikasi === 'DISETUJUI' || order.statusPenjualan === 'DISETUJUI') {
    status = 'Approved';
  } else if (order.statusVerifikasi === 'DITOLAK' || order.statusPenjualan === 'DITOLAK') {
    status = 'Rejected';
  }

  return {
    id_transaksi: String(order.idPenjualan),
    tanggal: order.tanggalJual,
    nama_customer: order.customer?.namaCustomer ?? `Customer #${order.idCustomer}`,
    kuantitas: detailPlanks.reduce((sum, p) => sum + p.quantity, 0),
    harga_satuan: detailPlanks[0]?.pricePerPiece ?? 0,
    total_harga: totalHarga,
    status,
    catatan_approval: order.approvals?.[0]?.keteranganCatatan ?? undefined,
    detailPlanks,
  };
}

export default function SalesPage() {
  // Admin Lapangan membuat pesanan; Manager menyetujui/menolak.
  const user = useSessionUser();
  const canCreate = can(user?.role, 'sales:create');
  const canApprove = can(user?.role, 'sales:approve');

  // State data transaksi
  const [sales, setSales] = useState<SalesItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All Status');
  const [dateFilter, setDateFilter] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | undefined>(undefined);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Fetch sales from backend
  const fetchSales = async () => {
    setIsLoading(true);
    setError(undefined);
    try {
      const data = await salesApi.list({
        status: statusFilter === 'All Status' ? undefined : statusFilter,
        startDate: dateFilter || undefined,
      });
      setSales(data.map(mapSalesOrderToItem));
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status;
      if (status === 404) {
        setSales([]);
      } else {
        console.error('[SalesPage] Gagal memuat data penjualan:', err);
        setError('Gagal memuat data dari backend. Periksa koneksi atau coba lagi nanti.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchSales();
  }, [statusFilter, dateFilter]);

  const handleOpenModal = () => {
    if (!canCreate) return;
    setIsModalOpen(true);
  };

  const handleModalSubmit = async (data: { 
    idCustomer: number | ''; 
    nama_customer: string;
    tanggal: string;
    grade: string;
    thickness: number | '';
    length: number | '';
    width: number | '';
    kuantitas: number | '';
    harga_total: number | '';
    selectedPlanks: SalesPlankDetail[];
  }) => {
    if (!canCreate) return;
    
    try {
      // Prepare payload for backend (SalesCreatePayload)
      // Map selected planks to SalesDetailPayload
      const detailPenjualan: SalesDetailPayload[] = data.selectedPlanks.map((plank) => ({
        referensiBarang: plank.kodePlank,
        idLog: plank.idLogAsal,
        idPlank: plank.idPlank,
        kuantitasTerjual: plank.quantity,
        hargaSatuan: plank.pricePerPiece,
      }));

      const payload: SalesCreatePayload = {
        idCustomer: data.idCustomer as number,
        tanggalJual: data.tanggal,
        detailPenjualan,
      };
      
      await salesApi.create(payload);
      // Refresh list after successful create
      await fetchSales();
    } catch (err) {
      console.error('[SalesPage] Gagal membuat pesanan:', err);
      throw err; // Let modal handle error display
    }
  };

  // Approval handlers - now call backend API
  const handleApprove = async (id: string) => {
    if (!canApprove) return;
    try {
      await salesApi.approve(Number(id));
      await fetchSales();
    } catch (err) {
      console.error('[SalesPage] Gagal menyetujui:', err);
      alert('Gagal menyetujui pesanan. Coba lagi.');
    }
  };

  const handleReject = async (id: string) => {
    if (!canApprove) return;
    const reason = window.prompt('Masukkan alasan penolakan pesanan penjualan:');
    if (reason !== null) {
      try {
        await salesApi.reject(Number(id), { catatan: reason });
        await fetchSales();
      } catch (err) {
        console.error('[SalesPage] Gagal menolak:', err);
        alert('Gagal menolak pesanan. Coba lagi.');
      }
    }
  };

  const handlePrintInvoice = (item: SalesItem) => {
    const statusLabel =
      item.status === 'Approved'
        ? 'DISETUJUI (LUNAS / TERVERIFIKASI)'
        : item.status === 'Rejected'
        ? 'DITOLAK'
        : 'MENUNGGU PERSETUJUAN MANAGER';

    const fmtDim = (plank: SalesPlankDetail) =>
      plank.thickness && plank.length && plank.width
        ? `${plank.thickness} x ${plank.length} x ${plank.width} cm`
        : '-';
    const fmtVol = (plank: SalesPlankDetail) =>
      plank.volume ? plank.volume.toFixed(3) : '-';

    // Build plank detail rows from item.detailPlanks
    const plankRows = (item.detailPlanks || []).map((plank, idx) => [
      String(idx + 1),
      `${plank.kodePlank} | ${plank.kodeLog} | ${plank.sortimen} | ${plank.grade}`,
      fmtDim(plank),
      fmtVol(plank),
      String(plank.quantity),
    ]);

    // If no detail planks, show a summary row
    const rows = plankRows.length > 0 ? plankRows : [
      ['1', `Papan Kayu Jati Olahan (Finish Dry-Kiln) - ${item.id_transaksi}`, '-', '-', `${item.kuantitas.toLocaleString('id-ID')} pcs`],
    ];

    printOfficialDocument({
      documentType: 'INVOICE PENJUALAN',
      documentNumber: `INV/${item.id_transaksi}`,
      documentDate: formatDateID(item.tanggal),
      statusLabel,
      recipientTitle: 'Kepada Yth. Pelanggan / Customer',
      recipientName: item.nama_customer,
      meta: [
        { label: 'No. Transaksi', value: item.id_transaksi },
        { label: 'Total Kuantitas', value: `${item.kuantitas.toLocaleString('id-ID')} pcs` },
      ],
      columns: [
        'No',
        'Kode Plank | Kode Log | Sortimen | Grade',
        'Ukuran (T x P x L) cm',
        'Volume (m³)',
        'Qty (pcs)',
      ],
      rows,
      summaryRows: [
        {
          label: 'TOTAL HARGA',
          value: `Rp ${item.total_harga.toLocaleString('id-ID')}`,
          bold: true,
        },
      ],
      notes:
        item.catatan_approval ||
        'Pembayaran dapat ditransfer melalui rekening resmi PT Margi Jati Makmur dengan mencantumkan nomor Invoice.',
      signatures: [
        {
          roleTitle: 'Dibuat Oleh (Admin Penjualan)',
          name: 'Admin PT Margi Jati Makmur',
        },
        {
          roleTitle: 'Disetujui Oleh (Manager)',
          name:
            item.status === 'Approved'
              ? 'Manager PT Margi Jati Makmur (ACC)'
              : '( ................................. )',
        },
        {
          roleTitle: 'Penerima / Customer',
          name: item.nama_customer,
        },
      ],
    });
  };

  const handlePrintSuratJalan = (item: SalesItem) => {
    const statusLabel =
      item.status === 'Approved'
        ? 'SIAP KIRIM (APPROVED MANAGER)'
        : item.status === 'Rejected'
        ? 'DIBATALKAN / DITOLAK'
        : 'DRAFT MENUNGGU APPROVAL';

    const fmtDim = (plank: SalesPlankDetail) =>
      plank.thickness && plank.length && plank.width
        ? `${plank.thickness} x ${plank.length} x ${plank.width} cm`
        : '-';
    const fmtVol = (plank: SalesPlankDetail) =>
      plank.volume ? plank.volume.toFixed(3) : '-';

    // Build plank detail rows from item.detailPlanks
    const plankRows = (item.detailPlanks || []).map((plank, idx) => [
      String(idx + 1),
      `${plank.kodePlank} | ${plank.kodeLog}`,
      `${plank.sortimen} | ${plank.grade}`,
      fmtDim(plank),
      fmtVol(plank),
      String(plank.quantity),
    ]);

    // If no detail planks, show a summary row
    const rows = plankRows.length > 0 ? plankRows : [
      ['1', `Kayu Papan Olahan KD (Ref: ${item.id_transaksi})`, '-', '-', '-', `${item.kuantitas.toLocaleString('id-ID')} pcs`],
    ];

    printOfficialDocument({
      documentType: 'SURAT JALAN',
      documentNumber: `SJ/${item.id_transaksi}`,
      documentDate: formatDateID(item.tanggal),
      statusLabel,
      recipientTitle: 'Tujuan Pengiriman (Customer)',
      recipientName: item.nama_customer,
      meta: [
        { label: 'Ref. Transaksi', value: item.id_transaksi },
        { label: 'Total Barang', value: `${item.kuantitas.toLocaleString('id-ID')} pcs` },
      ],
      columns: [
        'No',
        'Kode Plank | Kode Log',
        'Sortimen | Grade',
        'Ukuran (T x P x L) cm',
        'Volume (m³)',
        'Qty Dikirim',
      ],
      rows,
      summaryRows: [
        {
          label: 'TOTAL KUANTITAS PENGIRIMAN',
          value: `${item.kuantitas.toLocaleString('id-ID')} Pcs`,
          bold: true,
        },
      ],
      notes:
        'Barang telah diperiksa dalam kondisi baik dan cukup sebelum meninggalkan gudang PT Margi Jati Makmur.',
      signatures: [
        {
          roleTitle: 'Diserahkan Oleh (Bag. Gudang)',
          name: 'Admin Lapangan MJM',
        },
        {
          roleTitle: 'Mengetahui (Manager Operasional)',
          name:
            item.status === 'Approved'
              ? 'Manager PT Margi Jati Makmur'
              : '( ................................. )',
        },
        {
          roleTitle: 'Diterima Oleh (Customer / Ekspedisi)',
          name: item.nama_customer,
        },
      ],
    });
  };

  const filteredSales = sales.filter((item) => {
    const matchesQuery =
      item.id_transaksi.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.nama_customer.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus =
      statusFilter === 'All Status' || item.status === statusFilter;
    const matchesDate = !dateFilter || item.tanggal === dateFilter;

    return matchesQuery && matchesStatus && matchesDate;
  });

  return (
    <div className="flex flex-col gap-6 p-6 max-w-[1440px] mx-auto font-sans">
      {/* Error Banner */}
      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg flex items-center gap-2 text-rose-800 text-xs">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
          <button onClick={fetchSales} className="ml-auto px-2 py-1 text-[10px] bg-rose-100 hover:bg-rose-200 rounded transition-colors">
            Coba Lagi
          </button>
        </div>
      )}

      {/* 1. Stat Cards (Metrik Ringkasan Status) */}
      <SalesStatCards items={sales} />

      {/* 2. Filter & Action Toolbar */}
      <section className="p-4 bg-white rounded-lg border border-stone-300 flex flex-wrap justify-between items-center gap-4 shadow-2xs">
        <div className="flex flex-wrap items-center gap-4 flex-1">
          {/* Search Bar */}
          <div className="relative w-64">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              placeholder="Search ID / Customer..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-stone-300 rounded focus:outline-none focus:border-green-700 text-stone-900"
            />
          </div>

          {/* Status Filter */}
          <div className="relative">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="appearance-none pr-8 pl-3 py-1.5 text-xs text-green-700 font-medium bg-white rounded border border-stone-300 focus:outline-none focus:border-green-700 cursor-pointer"
            >
              <option value="All Status">All Status</option>
              <option value="Pending">Pending</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-stone-500 absolute right-2.5 top-2.5 pointer-events-none" />
          </div>

          {/* Date Filter */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-green-700 tracking-tight whitespace-nowrap">
              Date:
            </span>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="px-3 py-1.5 text-xs text-green-700 font-medium bg-white rounded border border-stone-300 focus:outline-none focus:border-green-700"
            />
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2">
          {/* Refresh Button */}
          <button
            type="button"
            onClick={fetchSales}
            disabled={isLoading}
            className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          {/* Add Sales Button (Admin Lapangan) */}
          {canCreate && (
            <button
              type="button"
              onClick={handleOpenModal}
              className="px-4 py-2 bg-green-700 hover:bg-green-800 text-white rounded text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Sales</span>
            </button>
          )}
        </div>
      </section>

      {/* 3. Main Sales Table */}
      {isLoading ? (
        <section className="p-8 bg-white rounded-[10px] border border-stone-200 shadow-2xs flex items-center justify-center">
          <div className="flex flex-col items-center gap-3 text-stone-500">
            <RefreshCw className="w-8 h-8 animate-spin text-green-700" />
            <p className="text-sm font-medium">Memuat data penjualan dari server...</p>
          </div>
        </section>
      ) : (
        <SalesTable
          items={filteredSales}
          totalCount={sales.length}
          canCreate={canCreate}
          canApprove={canApprove}
          onPrintInvoice={handlePrintInvoice}
          onPrintSuratJalan={handlePrintSuratJalan}
        />
      )}

      {/* 4. Modal Add New Sale */}
      <SalesModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleModalSubmit}
        nextIndex={sales.length + 1}
      />
    </div>
  );
}
