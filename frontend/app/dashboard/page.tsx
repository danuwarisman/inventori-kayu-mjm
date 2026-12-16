'use client';

import React, { useCallback, useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Package,
  TrendingUp,
  Flame,
  ArrowRight,
  PlusCircle,
  Inbox,
  FlameKindling,
  Users,
  DollarSign,
} from 'lucide-react';
import { customerApi, dryKilnApi, getApiErrorMessage, logApi, salesApi, sawmillApi, supplierApi } from '@/lib/api';
import { toISODate } from '@/lib/dates';
import useSessionUser from '@/lib/useSessionUser';
import { can } from '@/lib/permissions';
import FormError from '@/components/FormError';
import ErrorBanner from '@/components/ErrorBanner';
import CountUp from '@/components/CountUp';
import {
  firstError,
  maxLength,
  positiveNumber,
  required,
} from '@/lib/validation';

interface ActivityItem {
  id: string;
  sortimen: string;
  grade: string;
  stage: string;
  time: string;
}

export default function OperationalDashboardPage() {
  const user = useSessionUser();
  const canCreate = can(user?.role, 'log:create');

  // State data operasional awal
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [logCount, setLogCount] = useState<number>(0);
  const [plankCount, setPlankCount] = useState<number>(0);
  const [kilnCount, setKilnCount] = useState<number>(0);
  const [activeKilnBatches, setActiveKilnBatches] = useState<number>(0);
  const [activeKilnItems, setActiveKilnItems] = useState<number>(0);
  const [totalCustomers, setTotalCustomers] = useState(0);
    const [totalSales, setTotalSales] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [quickError, setQuickError] = useState<string | null>(null);

  const loadDashboardStats = useCallback(() => {
    return Promise.allSettled([
      logApi.list(),
      sawmillApi.list(),
      sawmillApi.listPlanks(),
      dryKilnApi.list(),
      customerApi.list(),
      salesApi.list(),
    ])
          .then(([logs, sawmills, planks, kilns, customers, sales]) => {
        const logList =
          logs.status === 'fulfilled' && Array.isArray(logs.value)
            ? logs.value
            : [];
        const sawmillList =
          sawmills.status === 'fulfilled' && Array.isArray(sawmills.value)
            ? sawmills.value
            : [];

        setLogCount(logList.length);

        const sawmillActivities: ActivityItem[] = sawmillList.map((sm) => {
          const grades = Array.from(
            new Set(sm.planks.map((p) => p.grade).filter(Boolean))
          );
          return {
            id: sm.id_sawmill || sm.id_log_asal,
            sortimen: sm.sortimen,
            grade: grades.length > 0 ? grades.join(', ') : '-',
            stage: sm.stage,
            time: sm.tanggal,
          };
        });

        const rawLogActivities: ActivityItem[] = logList
          .filter((l) => l.stage === 'Log' || l.statusLog === 'Log')
          .map((l) => ({
            id: l.id_log,
            sortimen: l.sortimen,
            grade: '-',
            stage: l.stage,
            time: l.tanggal_masuk,
          }));

        const combinedActivities = [...sawmillActivities, ...rawLogActivities]
          .sort((a, b) => (b.time || '').localeCompare(a.time || ''))
          .slice(0, 6);
        setActivities(combinedActivities);

        if (planks.status === 'fulfilled' && Array.isArray(planks.value)) {
          setPlankCount(planks.value.length);
        } else {
          setPlankCount(0);
        }

        if (kilns.status === 'fulfilled' && Array.isArray(kilns.value)) {
          setKilnCount(kilns.value.length);
          const inOven = kilns.value.filter((k) => k.stage === 'in-drykiln');
          const uniqueBatches = new Set(
            inOven.map((k) => k.id_palet || k.id_log || k.id_plank)
          );
          setActiveKilnItems(inOven.length);
          setActiveKilnBatches(uniqueBatches.size);
        } else {
          setKilnCount(0);
          setActiveKilnItems(0);
          setActiveKilnBatches(0);
        }

        if (customers.status === 'fulfilled' && Array.isArray(customers.value)) {
          setTotalCustomers(customers.value.length);
        } else {
          setTotalCustomers(0);
        }

        if (sales.status === 'fulfilled' && Array.isArray(sales.value)) {
          setTotalSales(sales.value.length);
        } else {
          setTotalSales(0);
        }

        const failed = [logs, sawmills, planks, kilns, customers, sales].find(
          (result): result is PromiseRejectedResult =>
            result.status === 'rejected'
        );
        setLoadError(
          failed
            ? `Sebagian data dashboard gagal dimuat. ${getApiErrorMessage(
                failed.reason,
                'Periksa koneksi ke backend.'
              )}`
            : null
        );
      })
      .catch((err) => {
        setLoadError(
          getApiErrorMessage(
            err,
            'Gagal memuat statistik dashboard dari server.'
          )
        );
      });
  }, []);

  useEffect(() => {
    loadDashboardStats();
  }, [loadDashboardStats]);

  // Quick Entry State
  const [diameter, setDiameter] = useState<string>('');
  const [suppliersList, setSuppliersList] = useState<string[]>([]);
  const [supplierSelect, setSupplierSelect] = useState<string>('__others__');
  const [customSupplier, setCustomSupplier] = useState<string>('');
  const [panjang, setPanjang] = useState<string>('');
  const [sortimen, setSortimen] = useState<string>('A4');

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

  const handleQuickRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreate) return;

    const supplier = (supplierSelect === '__others__' ? customSupplier : supplierSelect).trim();
    const validationError = firstError(
      positiveNumber(diameter, 'Diameter'),
      positiveNumber(panjang, 'Panjang'),
      required(supplier, 'Supplier'),
      maxLength(supplier, 'Supplier', 100)
    );

    if (validationError) {
      setQuickError(validationError);
      return;
    }

    const p = Number(panjang);
    const d = Number(diameter);
    const code = `L-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`;

    setQuickError(null);

    // Simpan permanen ke database PostgreSQL via backend
    try {
      const saved = await logApi.create({
        kodeLog: code,
        sortimen,
        panjang: p,
        diameter: d,
        suplier: supplier,
        stage: 'Log',
      });

      const newActivity: ActivityItem = {
        id: saved.id_log || code,
        sortimen: saved.sortimen || sortimen,
        grade: '-',
        stage: saved.stage || 'Log',
        time: saved.tanggal_masuk || toISODate(),
      };

      setActivities((prev) => [newActivity, ...prev].slice(0, 6));
      setLogCount((prev) => prev + 1);
      setDiameter('');
      setPanjang('');
      setCustomSupplier('');
      setSupplierSelect(suppliersList[0] || '__others__');
      setLoadError(null);
    } catch (err) {
      setQuickError(
        `Gagal menyimpan log ${code} ke server. Data tidak ditambahkan. ${getApiErrorMessage(
          err,
          'Silakan coba lagi.'
        )}`
      );
    }
  };

  return (
    <div className="flex flex-col gap-5 p-6 max-w-[1440px] mx-auto font-sans">
      {loadError && (
        <ErrorBanner
          title="Gagal memuat sebagian data dashboard"
          message={loadError}
          onRetry={loadDashboardStats}
          retryLabel="Muat Ulang"
        />
      )}

      {/* 1. Top Stat Cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Card 1: Log Ready */}
        <div className="p-4 bg-white rounded-lg border border-stone-200 shadow-xs flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-sm font-semibold text-green-700">
              Ready to Sale (LOG)
            </span>
            <Package className="w-5 h-5 text-green-700" />
          </div>
          <div className="my-2">
            <span className="text-2xl font-bold text-stone-900 tracking-tight">
              <CountUp value={logCount} suffix=" pcs" />
            </span>
          </div>
          <div className="flex justify-between items-center pt-2 border-t border-stone-100 text-xs">
            <div className="flex items-center gap-1 font-semibold text-stone-400">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>0%</span>
            </div>
            <Link
              href="/master-data"
              className="px-2.5 py-1 bg-green-700 hover:bg-green-800 text-white rounded text-xs font-semibold transition-colors"
            >
              Detail
            </Link>
          </div>
        </div>

        {/* Card 2: Plank Ready */}
        <div className="p-4 bg-white rounded-lg border border-stone-200 shadow-xs flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-sm font-semibold text-green-700">
              Ready to Sale (Plank)
            </span>
            <Package className="w-5 h-5 text-green-700" />
          </div>
          <div className="my-2">
            <span className="text-2xl font-bold text-stone-900 tracking-tight">
              <CountUp value={plankCount} suffix=" pcs" />
            </span>
          </div>
          <div className="flex justify-between items-center pt-2 border-t border-stone-100 text-xs">
            <div className="flex items-center gap-1 font-semibold text-stone-400">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>0%</span>
            </div>
            <Link
              href="/stock-reports"
              className="px-2.5 py-1 bg-green-700 hover:bg-green-800 text-white rounded text-xs font-semibold transition-colors"
            >
              Detail
            </Link>
          </div>
        </div>

        {/* Card 3: Dry Kiln Process */}
        <div className="p-4 bg-white rounded-lg border border-stone-200 shadow-xs flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-sm font-semibold text-green-700">
              Dry-Kiln Process
            </span>
            <Flame className="w-5 h-5 text-green-700" />
          </div>
          <div className="my-2">
            <span className="text-2xl font-bold text-stone-900 tracking-tight">
              <CountUp value={kilnCount} suffix=" pcs" />
            </span>
          </div>
          <div className="flex justify-between items-center pt-2 border-t border-stone-100 text-xs">
            <div className="flex items-center gap-1 font-semibold text-stone-400">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>0%</span>
            </div>
            <Link
              href="/dry-kiln"
              className="px-2.5 py-1 bg-green-700 hover:bg-green-800 text-white rounded text-xs font-semibold transition-colors"
            >
              Detail
            </Link>
          </div>
        </div>
      </section>

      {/* 2. Middle Grid: Recent Activity & Quick Entry */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Recent Activity Table (Left 2 Col) */}
        <div className="lg:col-span-2 bg-white rounded-lg border border-stone-200 shadow-xs p-5 flex flex-col gap-4">
          <h2 className="text-base font-bold text-green-700">Recent Activity</h2>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-green-700 text-green-700 font-bold uppercase tracking-wider">
                  <th className="py-2.5 px-3 text-center">ID BATCH</th>
                  <th className="py-2.5 px-3 text-center">Sortimen</th>
                  <th className="py-2.5 px-3 text-center">Grade</th>
                  <th className="py-2.5 px-3 text-center">Stage</th>
                  <th className="py-2.5 px-3 text-center">Time Stamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {activities.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center">
                      <div className="flex flex-col items-center justify-center gap-2 text-stone-400">
                        <Inbox className="w-8 h-8 stroke-[1.5]" />
                        <p className="text-sm font-semibold text-stone-600">
                          Belum ada aktivitas produksi
                        </p>
                        <p className="text-xs text-stone-400">
                          Gunakan panel Quick Entry di samping untuk mendaftarkan log baru.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  activities.map((item, idx) => (
                    <tr
                      key={idx}
                      className={`text-stone-700 ${
                        idx % 2 === 1 ? 'bg-lime-600/5' : 'bg-white'
                      }`}
                    >
                      <td className="py-3 px-3 text-center font-mono font-medium text-green-800">
                        {item.id}
                      </td>
                      <td className="py-3 px-3 text-center">{item.sortimen}</td>
                      <td className="py-3 px-3 text-center">
                        {item.grade === '-' ? (
                          <span className="text-stone-400">-</span>
                        ) : (
                          <span className="px-2 py-0.5 border border-green-700 text-green-800 rounded-xs text-[11px] font-semibold">
                            {item.grade}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center text-green-700 font-medium">
                        {item.stage}
                      </td>
                      <td className="py-3 px-3 text-center text-stone-500 font-mono">
                        {item.time}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Quick Entry & Stock Health Panel (Right 1 Col) */}
        <div className="flex flex-col gap-4">
          {/* Quick Entry Form */}
          <div className="bg-white rounded-lg border border-stone-300 shadow-xs p-5 flex flex-col gap-4">
            <h3 className="text-lg font-bold text-stone-900">Quick Entry</h3>

            {canCreate ? (
              <form
                onSubmit={handleQuickRegister}
                onInput={() => {
                  if (quickError) setQuickError(null);
                }}
                className="flex flex-col gap-3 text-xs"
              >
                <div className="flex flex-col gap-1">
                  <label className="font-semibold text-stone-700">
                    Log Diameter (cm)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min={0.1}
                    required
                    placeholder="0.0"
                    value={diameter}
                    onChange={(e) => setDiameter(e.target.value)}
                    className="w-full h-10 px-3 border border-stone-300 rounded text-stone-900 focus:border-green-700 focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-semibold text-stone-700 uppercase">
                    Panjang (cm)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min={0.1}
                    required
                    placeholder="0.0"
                    value={panjang}
                    onChange={(e) => setPanjang(e.target.value)}
                    className="w-full h-10 px-3 border border-stone-300 rounded text-stone-900 focus:border-green-700 focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-semibold text-stone-700">Sortimen</label>
                  <select
                    value={sortimen}
                    onChange={(e) => setSortimen(e.target.value)}
                    className="w-full h-10 px-3 bg-white border border-stone-300 rounded text-stone-800 focus:border-green-700 focus:outline-none"
                  >
                    <option value="A5">A5</option>
                    <option value="A4">A4</option>
                    <option value="A3">A3</option>
                    <option value="A2">A2</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-semibold text-stone-700">Suplier</label>
                  <div className="relative">
                    <select
                      value={supplierSelect}
                      onChange={(e) => setSupplierSelect(e.target.value)}
                      className="w-full h-10 pl-3 pr-8 bg-white border border-stone-300 rounded text-stone-900 font-medium appearance-none focus:border-green-700 focus:outline-none cursor-pointer"
                    >
                      {suppliersList.map((sup) => (
                        <option key={sup} value={sup}>
                          {sup}
                        </option>
                      ))}
                      <option value="__others__">Others (Lainnya...)</option>
                    </select>
                  </div>
                  {supplierSelect === '__others__' && (
                    <input
                      type="text"
                      required
                      maxLength={100}
                      placeholder="Masukkan nama supplier lainnya..."
                      value={customSupplier}
                      onChange={(e) => setCustomSupplier(e.target.value)}
                      className="mt-1 w-full h-9 px-3 border border-stone-300 rounded text-stone-900 focus:border-green-700 focus:outline-none animate-in fade-in duration-150"
                      autoFocus
                    />
                  )}
                </div>

                <FormError message={quickError} />

                <button
                  type="submit"
                  className="mt-2 w-full h-10 bg-green-700 hover:bg-green-800 text-white rounded font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>Register New Log</span>
                </button>
              </form>
            ) : (
              <div className="flex flex-col gap-2 text-xs text-stone-500">
                <p>
                  Quick Entry hanya tersedia untuk Admin. Anda tetap
                  dapat melihat data operasional di dashboard ini.
                </p>
                <Link
                  href="/master-data"
                  className="inline-flex items-center gap-1 text-xs font-bold text-green-700 hover:underline"
                >
                  <span>Lihat Data Log</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 3. Bottom Summary Strip */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 bg-orange-50/80 border border-stone-300 rounded-md flex items-center gap-4">
          <div className="w-10 h-10 rounded-lg bg-amber-800/10 text-amber-800 flex items-center justify-center shrink-0">
            <FlameKindling className="w-5 h-5" />
          </div>
          <div>
            <span className="block text-[11px] font-semibold text-stone-600 uppercase tracking-tight">
              Active Kilns
            </span>
            <div className="text-base font-bold text-stone-900">
              <CountUp value={activeKilnBatches} suffix=" " />
              <span className="text-stone-500 font-normal text-xs">
                batch (<CountUp value={activeKilnItems} suffix=" papan" />)
              </span>
            </div>
          </div>
        </div>

        <div className="p-4 bg-orange-50/80 border border-stone-300 rounded-md flex items-center gap-4">
          <div className="w-10 h-10 rounded-lg bg-green-700/10 text-green-700 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <span className="block text-[11px] font-semibold text-stone-600 uppercase tracking-tight">
              Total Customers
            </span>
            <span className="text-base font-bold text-stone-900">
              {totalCustomers}
            </span>
          </div>
        </div>

        <div className="p-4 bg-orange-50/80 border border-stone-300 rounded-md flex items-center gap-4">
          <div className="w-10 h-10 rounded-lg bg-stone-500/10 text-stone-700 flex items-center justify-center shrink-0">
            <DollarSign className="w-5 h-5" />
          </div>
          <div>
            <span className="block text-[11px] font-semibold text-stone-600 uppercase tracking-tight">
              Total Sales
            </span>
            <span className="text-base font-bold text-stone-900">
              {totalSales}
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}