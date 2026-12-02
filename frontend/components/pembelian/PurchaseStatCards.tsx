'use client';

import React from 'react';
import { ShoppingBag, DollarSign, CheckCircle2, Calendar } from 'lucide-react';
import { PurchaseOrder } from '@/types/purchase';
import CountUp from '@/components/CountUp';

interface PurchaseStatCardsProps {
  orders: PurchaseOrder[];
}

export default function PurchaseStatCards({ orders }: PurchaseStatCardsProps) {
  const totalOrders = orders.length;

  const totalExpense = orders.reduce((sum, order) => {
    return sum + (order.totalHarga ?? 0);
  }, 0);

  const diterimaCount = orders.filter(
    (o) => o.statusPembelian === 'DITERIMA'
  ).length;

  // Pembelian bulan ini
  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();
  const monthlyOrders = orders.filter((o) => {
    const orderDate = new Date(o.tanggalBeli);
    return orderDate.getMonth() === currentMonth && orderDate.getFullYear() === currentYear;
  });
  const monthlyCount = monthlyOrders.length;
  const monthlyVolume = monthlyOrders.reduce((sum, o) => {
    const vol = o.detailPembelian?.reduce((s, d) => s + (d.volume || 0), 0) || 0;
    return sum + vol;
  }, 0);
  const monthlyTotal = monthlyOrders.reduce((sum, o) => sum + (o.totalHarga ?? 0), 0);

  return (
    <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 font-sans">
      {/* Total Transaksi */}
      <div className="p-4 bg-white rounded-xl shadow-xs border border-neutral-200 flex flex-col justify-between gap-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-stone-500 uppercase tracking-wider">
            Total Transaksi
          </span>
          <div className="w-8 h-8 rounded-lg bg-green-50 flex items-center justify-center text-green-700">
            <ShoppingBag className="w-4 h-4" />
          </div>
        </div>
        <div>
          <div className="text-2xl font-bold text-stone-900">
            <CountUp value={totalOrders} />
          </div>
          <p className="text-[11px] text-stone-400 mt-0.5">
            Pesanan pembelian bahan baku
          </p>
        </div>
      </div>

      {/* Total Nilai Pembelian */}
      <div className="p-4 bg-white rounded-xl shadow-xs border border-neutral-200 flex flex-col justify-between gap-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-stone-500 uppercase tracking-wider">
            Total Nilai Pembelian
          </span>
          <div className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-700">
            <DollarSign className="w-4 h-4" />
          </div>
        </div>
        <div>
          <div className="text-2xl font-bold text-emerald-700 truncate" title={`Rp ${totalExpense.toLocaleString('id-ID')}`}>
            <CountUp value={totalExpense} prefix="Rp " />
          </div>
          <p className="text-[11px] text-stone-400 mt-0.5">
            Akumulasi nilai pesanan log
          </p>
        </div>
      </div>

      {/* Diterima */}
      <div className="p-4 bg-white rounded-xl shadow-xs border border-neutral-200 flex flex-col justify-between gap-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-stone-500 uppercase tracking-wider">
            Diterima
          </span>
          <div className="w-8 h-8 rounded-lg bg-teal-50 flex items-center justify-center text-teal-700">
            <CheckCircle2 className="w-4 h-4" />
          </div>
        </div>
        <div>
          <div className="text-2xl font-bold text-teal-700">
            <CountUp value={diterimaCount} />
          </div>
          <p className="text-[11px] text-stone-400 mt-0.5">
            Pesanan status DITERIMA
          </p>
        </div>
      </div>

      {/* Pembelian Bulan Ini */}
      <div className="p-4 bg-white rounded-xl shadow-xs border border-neutral-200 flex flex-col justify-between gap-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-stone-500 uppercase tracking-wider">
            Bulan Ini
          </span>
          <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center text-blue-700">
            <Calendar className="w-4 h-4" />
          </div>
        </div>
        <div>
          <div className="text-2xl font-bold text-blue-700">
            <CountUp value={monthlyCount} suffix=" PO" />
          </div>
          <p className="text-[11px] text-stone-400 mt-0.5">
            <CountUp
              value={monthlyVolume}
              minimumFractionDigits={2}
              maximumFractionDigits={2}
              suffix=" m³"
            />{' '}
            • <CountUp value={monthlyTotal} prefix="Rp " />
          </p>
        </div>
      </div>
    </section>
  );
}
