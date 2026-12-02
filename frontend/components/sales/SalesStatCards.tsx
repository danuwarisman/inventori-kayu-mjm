'use client';

import React from 'react';
import { SalesItem } from '@/types/sales';
import CountUp from '@/components/CountUp';

interface SalesStatCardsProps {
  items: SalesItem[];
}

export default function SalesStatCards({ items }: SalesStatCardsProps) {
  const totalTransactions = items.length;
  const pendingCount = items.filter((i) => i.status === 'Pending').length;
  const approvedCount = items.filter((i) => i.status === 'Approved').length;
  const totalRevenue = items
    .filter((i) => i.status === 'Approved')
    .reduce((sum, i) => sum + i.total_harga, 0);

  return (
    <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-sans">
      {/* Total Transactions */}
      <div className="p-4 bg-white rounded-md border border-stone-200 shadow-2xs flex flex-col justify-between">
        <span className="text-sm font-semibold text-green-700">Total Transaksi</span>
        <div className="my-2">
          <span className="text-4xl font-bold text-green-700 tracking-tight">
            <CountUp value={totalTransactions} />
          </span>
        </div>
        <span className="text-xs text-green-700/80 font-medium">Semua Status</span>
      </div>

      {/* Pending Approval */}
      <div className="p-4 bg-white rounded-md border border-stone-200 shadow-2xs flex flex-col justify-between">
        <span className="text-sm font-semibold text-green-700">Menunggu Approval</span>
        <div className="my-2">
          <span className="text-4xl font-bold text-amber-600 tracking-tight">
            <CountUp value={pendingCount} />
          </span>
        </div>
        <span className="text-xs text-stone-400">Butuh Verifikasi Manager</span>
      </div>

      {/* Approved */}
      <div className="p-4 bg-white rounded-md border border-stone-200 shadow-2xs flex flex-col justify-between">
        <span className="text-sm font-semibold text-green-700">Disetujui</span>
        <div className="my-2">
          <span className="text-4xl font-bold text-emerald-700 tracking-tight">
            <CountUp value={approvedCount} />
          </span>
        </div>
        <span className="text-xs text-stone-400">Transaksi Selesai</span>
      </div>

      {/* Total Revenue (Approved only) */}
      <div className="p-4 bg-white rounded-md border border-stone-200 shadow-2xs flex flex-col justify-between">
        <span className="text-sm font-semibold text-green-700">Total Pendapatan</span>
        <div className="my-2">
          <span className="text-3xl font-bold text-stone-900 tracking-tight">
            <CountUp value={totalRevenue} prefix="Rp " />
          </span>
        </div>
        <span className="text-xs text-stone-400">Hanya Status Approved</span>
      </div>
    </section>
  );
}