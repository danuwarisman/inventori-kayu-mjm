'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  User,
  KeyRound,
  Bell,
  PackageCheck,
  ShieldCheck,
  History,
  Database,
  FileSpreadsheet,
  Download,
  LogOut,
  X,
  Check,
  Eye,
  EyeOff,
  Laptop,
  Smartphone,
  ChevronRight,
  RefreshCw,
} from 'lucide-react';
import {
  UserProfile,
  LoginHistoryItem,
  ExportFormat,
  ManagementHistoryItem,
} from '@/types/settings';
import { clearSession } from '@/lib/session';
import useSessionUser from '@/lib/useSessionUser';
import { can } from '@/lib/permissions';
import {
  authApi,
  dryKilnApi,
  getApiErrorMessage,
  logApi,
  sawmillApi,
  supplierApi,
  systemApi,
  type ActivityItem,
  type BackupItem,
} from '@/lib/api';
import { toISODate } from '@/lib/dates';
import {
  downloadExportFile,
  type ExportDocumentSection,
} from '@/lib/export';
import FormError from '@/components/FormError';
import { useConfirm } from '@/components/ConfirmModal';
import {
  email,
  firstError,
  maxLength,
  phone,
  required,
} from '@/lib/validation';

type LoginRow = Awaited<ReturnType<typeof authApi.loginHistory>>[number];

const formatWaktu = (iso: string) =>
  new Date(iso).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

const mapRole = (role: string): UserProfile['role'] =>
  role === 'MANAGER'
    ? 'Manager'
    : role === 'ADMIN_LAPANGAN'
      ? 'Admin Lapangan'
      : 'Admin Kantor';

const mapActivity = (a: ActivityItem): ManagementHistoryItem => ({
  id: String(a.id),
  title: a.keterangan,
  performedBy: `Oleh ${a.oleh}`,
  timestamp: formatWaktu(a.waktu),
});

/** Deteksi browser & OS dari User-Agent untuk tabel riwayat login. */
function describeDevice(ua: string | null): { device: string; os: string } {
  const s = ua ?? '';
  const browser = /Edg\//.test(s)
    ? 'Edge'
    : /Chrome\//.test(s)
      ? 'Chrome'
      : /Firefox\//.test(s)
        ? 'Firefox'
        : /Safari\//.test(s)
          ? 'Safari'
          : 'Browser';
  const os = /Android/.test(s)
    ? 'Android'
    : /iPhone|iPad/.test(s)
      ? 'iOS'
      : /Windows/.test(s)
        ? 'Windows'
        : /Mac OS/.test(s)
          ? 'macOS'
          : /Linux/.test(s)
            ? 'Linux'
            : 'OS';
  return { device: browser, os };
}

const mapLogin = (l: LoginRow): LoginHistoryItem => {
  const d = new Date(l.waktu);
  const { device, os } = describeDevice(l.userAgent);
  return {
    id: String(l.id),
    date: d.toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }),
    time: `${d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB`,
    device,
    os,
    ipAddress: l.ip ?? '-',
    status: l.status === 'BERHASIL' ? 'Success' : 'Failed',
  };
};

export default function SettingsPage() {
  const router = useRouter();
  const { confirm, ConfirmDialog } = useConfirm();
  const user = useSessionUser();
  const canManageData = can(user?.role, 'settings:manage-data');
  // Hanya manager yang boleh mengubah password (aturan internal MJM).
  // Admin tetap bisa edit profil/kontak sendiri, tapi reset password via manager.
  const isManager = user?.role === 'manager';

  // State Profil Pengguna (dimuat dari GET /auth/me saat halaman dibuka)
  const [profile, setProfile] = useState<UserProfile>({
    fullName: user?.fullName ?? 'Memuat...',
    email: '',
    phone: '',
    role: user?.role === 'manager' ? 'Manager' : 'Admin Kantor',
  });
  const [profileLoading, setProfileLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);

  // State Notifikasi (Toggle Switch, tersimpan di backend via PATCH /auth/preferences)
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [stockAlerts, setStockAlerts] = useState(true);

  // Modal Controllers
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const [isLoginHistoryOpen, setIsLoginHistoryOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [exportStep, setExportStep] = useState<'select' | 'progress' | 'success'>('select');
  const [selectedFormat, setSelectedFormat] = useState<ExportFormat>('xls');
  const [exportProgress, setExportProgress] = useState(0);
  const [exportError, setExportError] = useState('');
  const [isBackupSuccessOpen, setIsBackupSuccessOpen] = useState(false);

  // Form States (Edit Profile)
  const [editFullName, setEditFullName] = useState(profile.fullName);
  const [editEmail, setEditEmail] = useState(profile.email);
  const [editPhone, setEditPhone] = useState(profile.phone);
  const [profileError, setProfileError] = useState('');

  // Form States (Change Password)
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [passwordError, setPasswordError] = useState('');

  // Riwayat login & aktivitas diambil dari backend (bukan mock)
  const [loginHistory, setLoginHistory] = useState<LoginHistoryItem[]>([]);
  const [loginHistoryLoading, setLoginHistoryLoading] = useState(false);
  const [managementHistory, setManagementHistory] = useState<ManagementHistoryItem[]>([]);
  const [activityLoading, setActivityLoading] = useState(false);
  const [backups, setBackups] = useState<BackupItem[]>([]);
  const [backupLoading, setBackupLoading] = useState(false);
  const [backupError, setBackupError] = useState('');
  const [backupInfo, setBackupInfo] = useState<{ namaFile: string; ukuran: number } | null>(null);

  const refreshActivity = async (take = 10) => {
    setActivityLoading(true);
    try {
      const acts = await systemApi.activity(take);
      setManagementHistory(acts.map(mapActivity));
    } catch {
      // gagal memuat aktivitas — tampilkan apa adanya
    } finally {
      setActivityLoading(false);
    }
  };

  const refreshBackups = async () => {
    try {
      setBackups(await systemApi.listBackups());
    } catch {
      // abaikan: daftar backup bersifat informatif
    }
  };

  // Muat profil + preferensi dari server saat halaman dibuka.
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const me = await authApi.me();
        if (!alive) return;
        setProfile({
          fullName: me.nama,
          email: me.email ?? '',
          phone: me.telepon ?? '',
          role: mapRole(me.role),
        });
        setEmailNotifications(me.emailNotifications);
        setStockAlerts(me.stockAlerts);
      } catch {
        // sesi tidak valid — interceptor sudah mengarahkan ke /login
      } finally {
        if (alive) setProfileLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  // Muat riwayat aktivitas & daftar backup (khusus yang boleh kelola data).
  useEffect(() => {
    if (!canManageData) return;
    refreshActivity();
    refreshBackups();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canManageData]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();

    const fullName = editFullName.trim();
    const emailAddress = editEmail.trim();
    const phoneNumber = editPhone.trim();
    const validationError = firstError(
      required(fullName, 'Nama lengkap'),
      maxLength(fullName, 'Nama lengkap', 100),
      email(emailAddress),
      maxLength(emailAddress, 'Email', 100),
      phone(phoneNumber, 'Nomor telepon'),
      maxLength(phoneNumber, 'Nomor telepon', 20)
    );

    if (validationError) {
      setProfileError(validationError);
      return;
    }

    setProfileError('');
    setSavingProfile(true);
    try {
      const me = await authApi.updateProfile({
        nama: fullName,
        email: emailAddress,
        telepon: phoneNumber,
      });
      setProfile({
        fullName: me.nama,
        email: me.email ?? '',
        phone: me.telepon ?? '',
        role: mapRole(me.role),
      });
      setIsEditProfileOpen(false);
    } catch (err) {
      setProfileError(getApiErrorMessage(err, 'Gagal menyimpan profil.'));
    } finally {
      setSavingProfile(false);
    }
  };

  const [changingPassword, setChangingPassword] = useState(false);

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();

    const validationError = firstError(
      required(currentPassword, 'Password saat ini'),
      required(newPassword, 'Password baru'),
      newPassword.length < 8 ? 'Password baru minimal 8 karakter.' : null,
      maxLength(newPassword, 'Password baru', 100),
      required(confirmPassword, 'Konfirmasi password'),
      newPassword !== confirmPassword
        ? 'Konfirmasi password tidak cocok.'
        : null
    );

    if (validationError) {
      setPasswordError(validationError);
      return;
    }

    setPasswordError('');
    setChangingPassword(true);
    try {
      await authApi.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setIsChangePasswordOpen(false);
      refreshActivity();
    } catch (err) {
      setPasswordError(getApiErrorMessage(err, 'Gagal mengubah password.'));
    } finally {
      setChangingPassword(false);
    }
  };

  // Toggle notifikasi disimpan ke backend; rollback bila gagal.
  const handleToggleNotifications = async (
    key: 'emailNotifications' | 'stockAlerts',
    value: boolean,
  ) => {
    const prevEmail = emailNotifications;
    const prevStock = stockAlerts;
    if (key === 'emailNotifications') setEmailNotifications(value);
    else setStockAlerts(value);
    try {
      const me = await authApi.updatePreferences({ [key]: value });
      setEmailNotifications(me.emailNotifications);
      setStockAlerts(me.stockAlerts);
    } catch {
      setEmailNotifications(prevEmail);
      setStockAlerts(prevStock);
    }
  };

  const openLoginHistory = async () => {
    setIsLoginHistoryOpen(true);
    setLoginHistoryLoading(true);
    try {
      const rows = await authApi.loginHistory(20);
      setLoginHistory(rows.map(mapLogin));
    } catch {
      setLoginHistory([]);
    } finally {
      setLoginHistoryLoading(false);
    }
  };

  const handleStartExport = async () => {
    setExportStep('progress');
    setExportProgress(5);
    setExportError('');

    try {
      const results = await Promise.allSettled([
        logApi.list(),
        sawmillApi.list(),
        dryKilnApi.list(),
        supplierApi.list(),
      ]);
      setExportProgress(40);

      const [logResult, sawmillResult, dryKilnResult, supplierResult] =
        results;
      const sections: ExportDocumentSection[] = [];
      // Log batch kubikasi tidak punya dimensi fisik (0) — tampilkan "-", bukan "0 cm".
      const formatDim = (value: number | string | null | undefined, unit: string) =>
        Number(value) > 0 ? `${Number(value)} ${unit}` : '-';

      // Harga Dry Kiln mengikuti harga log asal (belum ada field harga
      // pada entitas DryKiln di backend).
      const logPrices = new Map<string, number>();
      if (logResult.status === 'fulfilled') {
        logResult.value.forEach((item) => {
          if (item.id_log && item.harga && item.harga > 0) {
            logPrices.set(item.id_log, item.harga);
          }
        });
      }

      if (logResult.status === 'fulfilled') {
        sections.push({
          title: 'Data Log',
          columns: [
            'ID Log',
            'Sortimen',
            'Panjang',
            'Diameter',
            'Volume (m³)',
            'Stage',
            'Tanggal Masuk',
            'Supplier',
            'Harga',
          ],
          rows: logResult.value.map((item) => [
            item.id_log,
            item.sortimen,
            formatDim(item.panjang, 'cm'),
            formatDim(item.diameter, 'cm'),
            item.volume.toFixed(3),
            item.stage,
            item.tanggal_masuk,
            item.suplier,
            `Rp ${(item.harga || 0).toLocaleString('id-ID')}`,
          ]),
        });
      }

      if (sawmillResult.status === 'fulfilled') {
        sections.push({
          title: 'Data Sawmill',
          columns: [
            'ID Sawmill',
            'ID Log Asal',
            'Sortimen',
            'Panjang',
            'Diameter',
            'Volume Total (m³)',
            'Stage',
            'Tanggal',
            'Supplier',
            'Jumlah Plank',
          ],
          rows: sawmillResult.value.map((item) => [
            item.id_sawmill,
            item.id_log_asal,
            item.sortimen,
            formatDim(item.panjang, 'cm'),
            formatDim(item.diameter, 'cm'),
            item.volume_total.toFixed(3),
            item.stage,
            item.tanggal,
            item.suplier,
            String(item.planks.length),
          ]),
        });
      }

      if (dryKilnResult.status === 'fulfilled') {
        sections.push({
          title: 'Data Dry Kiln',
          columns: [
            'ID Plank',
            'ID Log',
            'Sortimen',
            'Dimensi',
            'Volume (m³)',
            'Grade',
            'Harga Dry Kiln (Rp)',
            'Stage',
            'Tanggal',
          ],
          rows: dryKilnResult.value.map((item) => {
            const harga = logPrices.get(item.id_log);
            return [
              item.id_plank,
              item.id_log,
              item.sortimen,
              `${item.tinggi}cm x ${item.lebar}cm x ${item.panjang}cm`,
              item.volume.toFixed(3),
              item.grade,
              harga ? `Rp ${harga.toLocaleString('id-ID')}` : '-',
              item.stage,
              item.date,
            ];
          }),
        });
      }

      if (supplierResult.status === 'fulfilled') {
        sections.push({
          title: 'Data Supplier',
          columns: ['ID Supplier', 'Nama', 'Alamat', 'Kontak'],
          rows: supplierResult.value.map((item) => [
            item.id_supplier,
            item.nama_supplier,
            item.alamat_supplier,
            item.kontak_supplier,
          ]),
        });
      }

      if (sections.length === 0) {
        const failed = results.find(
          (result): result is PromiseRejectedResult =>
            result.status === 'rejected'
        );
        setExportProgress(0);
        setExportError(
          `Tidak ada data yang dapat diekspor. ${getApiErrorMessage(
            failed?.reason,
            'Periksa koneksi backend lalu coba lagi.'
          )}`
        );
        setExportStep('select');
        return;
      }

      setExportProgress(75);
      await new Promise((resolve) => setTimeout(resolve, 150));

      downloadExportFile(selectedFormat, `mjm-database-${toISODate()}`, {
        title: 'Export Database MJM',
        subtitle: `Dibuat pada ${new Date().toLocaleString('id-ID')}`,
        sections,
      });

      setExportProgress(100);
      setExportStep('success');
      systemApi
        .logActivity(
          'EXPORT',
          `Export database format ${selectedFormat.toUpperCase()}`,
        )
        .catch(() => undefined);
      if (canManageData) refreshActivity();
    } catch (err) {
      setExportProgress(0);
      setExportError(
        getApiErrorMessage(
          err,
          'Gagal mengekspor data. Silakan coba lagi.'
        )
      );
      setExportStep('select');
    }
  };

  const handleTriggerBackup = async () => {
    setBackupLoading(true);
    setBackupError('');
    try {
      const result = await systemApi.createBackup();
      setBackupInfo({ namaFile: result.namaFile, ukuran: result.ukuran });
      await Promise.all([refreshActivity(), refreshBackups()]);
      setIsBackupSuccessOpen(true);
    } catch (err) {
      setBackupError(getApiErrorMessage(err, 'Gagal membuat backup.'));
    } finally {
      setBackupLoading(false);
    }
  };

  const handleDownloadBackup = async (b: BackupItem) => {
    setBackupError('');
    try {
      const data = await systemApi.downloadBackup(b.id);
      const blob = new Blob([data.isi], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = data.namaFile || b.namaFile;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setBackupError(getApiErrorMessage(err, 'Gagal mengunduh backup.'));
    }
  };

  const handleLogout = async () => {
    const ok = await confirm({
      title: 'Keluar dari Sistem',
      message: 'Apakah Anda yakin ingin keluar dari sesi aplikasi PT Margi Jati Makmur?',
      confirmLabel: 'Ya, Keluar',
      variant: 'danger',
    });
    if (ok) {
      clearSession();
      router.push('/login');
    }
  };

  return (
    <div className="flex flex-col gap-6 p-6 max-w-[1440px] mx-auto font-sans">
      {/* Grid Menu Utama Berbasis Kartu */}
      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {/* Card 1: Account Settings */}
        <div className="p-6 bg-white rounded-2xl border border-stone-200 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-start gap-4 pb-5 border-b border-stone-100">
              <div className="p-3 bg-stone-100 rounded-xl text-green-800">
                <User className="w-6 h-6 stroke-[2]" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-green-900">Account Settings</h2>
                <p className="text-xs text-stone-500 mt-0.5">
                  Manage your account information and security settings.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-4">
              <button
                type="button"
                onClick={() => {
                  setEditFullName(profile.fullName);
                  setEditEmail(profile.email);
                  setEditPhone(profile.phone);
                  setProfileError('');
                  setIsEditProfileOpen(true);
                }}
                className="w-full p-3 rounded-lg hover:bg-stone-50 border border-transparent hover:border-stone-200 flex items-center justify-between text-left transition-colors cursor-pointer group"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-stone-100 rounded-lg text-green-800">
                    <User className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-sm font-semibold text-green-700 block">
                      Edit Profile
                    </span>
                    <span className="text-[11px] text-stone-400">
                      Update your name, email, and contact info.
                    </span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-stone-400 group-hover:text-green-700 transition-colors" />
              </button>

              {isManager ? (
                <button
                  type="button"
                  onClick={() => {
                    setPasswordError('');
                    setIsChangePasswordOpen(true);
                  }}
                  className="w-full p-3 rounded-lg hover:bg-stone-50 border border-transparent hover:border-stone-200 flex items-center justify-between text-left transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-stone-100 rounded-lg text-green-800">
                      <KeyRound className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-sm font-semibold text-green-700 block">
                        Change Password
                      </span>
                      <span className="text-[11px] text-stone-400">
                        Update your password to keep your account secure.
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-stone-400 group-hover:text-green-700 transition-colors" />
                </button>
              ) : (
                <div className="w-full p-3 rounded-lg border border-dashed border-stone-200 flex items-center justify-between text-left opacity-70">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-stone-100 rounded-lg text-stone-500">
                      <KeyRound className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-sm font-semibold text-stone-500 block">
                        Change Password
                      </span>
                      <span className="text-[11px] text-stone-400">
                        Khusus Manager. Admin/lupa password silakan hubungi Manager.
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Card 2: Notification Settings */}
        <div className="p-6 bg-white rounded-2xl border border-stone-200 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-start gap-4 pb-5 border-b border-stone-100">
              <div className="p-3 bg-stone-100 rounded-xl text-green-800">
                <Bell className="w-6 h-6 stroke-[2]" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-green-900">Notification Settings</h2>
                <p className="text-xs text-stone-500 mt-0.5">
                  Manage how and when you receive notifications.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-3 pt-4">
              <div className="p-3 rounded-lg border border-stone-100 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-stone-100 rounded-lg text-green-800">
                    <Bell className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-sm font-semibold text-green-700 block">
                      Email Notifications
                    </span>
                    <span className="text-[11px] text-stone-400">
                      Receive email updates and system alerts.
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleNotifications('emailNotifications', !emailNotifications)}
                  className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors cursor-pointer ${
                    emailNotifications ? 'bg-green-700' : 'bg-stone-300'
                  }`}
                >
                  <div
                    className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                      emailNotifications ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="p-3 rounded-lg border border-stone-100 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-stone-100 rounded-lg text-green-800">
                    <PackageCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-sm font-semibold text-green-700 block">
                      Stock Alert
                    </span>
                    <span className="text-[11px] text-stone-400">
                      Get notified when stock is low or out of stock.
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleNotifications('stockAlerts', !stockAlerts)}
                  className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors cursor-pointer ${
                    stockAlerts ? 'bg-green-700' : 'bg-stone-300'
                  }`}
                >
                  <div
                    className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                      stockAlerts ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Card 3: Security & Login History */}
        <div className="p-6 bg-white rounded-2xl border border-stone-200 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-start gap-4 pb-5 border-b border-stone-100">
              <div className="p-3 bg-stone-100 rounded-xl text-green-800">
                <ShieldCheck className="w-6 h-6 stroke-[2]" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-green-900">Security</h2>
                <p className="text-xs text-stone-500 mt-0.5">
                  Manage security settings, audits, and access.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-4">
              <button
                type="button"
                onClick={openLoginHistory}
                className="w-full p-3 rounded-lg hover:bg-stone-50 border border-transparent hover:border-stone-200 flex items-center justify-between text-left transition-colors cursor-pointer group"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-stone-100 rounded-lg text-green-800">
                    <History className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-sm font-semibold text-green-700 block">
                      Login History
                    </span>
                    <span className="text-[11px] text-stone-400">
                      View recent account login activity.
                    </span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-stone-400 group-hover:text-green-700 transition-colors" />
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-stone-100 flex justify-end">
            <button
              type="button"
              onClick={handleLogout}
              className="w-full py-2.5 px-4 rounded-xl border border-red-200 bg-red-50/60 hover:bg-red-100/70 text-red-600 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Logout Account</span>
            </button>
          </div>
        </div>
      </section>

      {/* Section Data Management (Backup, Export, History) */}
      {canManageData && (
      <section className="flex flex-col gap-5 pt-2">
        <div>
          <h2 className="text-xl font-bold text-stone-900">Data Management</h2>
          <p className="text-xs text-stone-500">
            Securely manage your wood inventory records and system archives.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Backup Data Card */}
          <div className="p-6 bg-white rounded-xl border border-stone-200 shadow-xs flex flex-col justify-between gap-4">
            <div>
              <div className="flex justify-between items-start">
                <div className="p-3 bg-stone-100 rounded-xl text-green-900">
                  <Database className="w-5 h-5" />
                </div>
                <span className="px-2.5 py-1 bg-green-100 text-green-800 rounded-full text-[10px] font-bold uppercase tracking-wider">
                  Recommended Weekly
                </span>
              </div>
              <h3 className="text-lg font-bold text-stone-900 mt-4">Backup Data</h3>
              <p className="text-xs text-stone-500 mt-1 leading-relaxed">
                Create a full snapshot of your current inventory database and operational logs.
              </p>
            </div>
            <button
              type="button"
              onClick={handleTriggerBackup}
              disabled={backupLoading}
              className="w-full py-2.5 px-4 bg-green-700 hover:bg-green-800 disabled:opacity-60 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs"
            >
              <RefreshCw className={`w-4 h-4 ${backupLoading ? 'animate-spin' : ''}`} />
              <span>{backupLoading ? 'Membuat Backup...' : 'Initiate Backup'}</span>
            </button>
            {backupError && <FormError message={backupError} />}
            {backups.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                  Backup Tersimpan
                </span>
                {backups.slice(0, 3).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => handleDownloadBackup(b)}
                    className="flex items-center justify-between px-2.5 py-1.5 rounded-md border border-stone-200 hover:bg-stone-50 text-[11px] text-stone-700 cursor-pointer"
                  >
                    <span className="font-mono truncate">{b.namaFile}</span>
                    <span className="text-stone-400 shrink-0 ml-2 flex items-center gap-1">
                      {(b.ukuran / 1024).toFixed(0)} KB
                      <Download className="w-3 h-3" />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Export Database Card */}
          <div className="p-6 bg-white rounded-xl border border-stone-200 shadow-xs flex flex-col justify-between gap-4">
            <div>
              <div className="p-3 bg-stone-100 rounded-xl text-green-900 w-fit">
                <Download className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-stone-900 mt-4">Export Database</h3>
              <p className="text-xs text-stone-500 mt-1 leading-relaxed">
                Download your system data in Excel, CSV, or PDF format for reporting and audits.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setExportStep('select');
                setExportProgress(0);
                setExportError('');
                setIsExportModalOpen(true);
              }}
              className="w-full py-2.5 px-4 bg-white border border-stone-800 hover:bg-stone-50 text-stone-900 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Configure Export</span>
            </button>
          </div>
        </div>

        {/* Management History Log Table */}
        <div className="p-6 bg-white rounded-xl border border-stone-200 shadow-xs flex flex-col gap-4">
          <div className="flex justify-between items-center pb-2 border-b border-stone-100">
            <div>
              <h3 className="text-base font-bold text-stone-900">Management History</h3>
              <p className="text-xs text-stone-400">Tracking recent administrative actions</p>
            </div>
            <button
              type="button"
              onClick={() => refreshActivity(50)}
              className="text-xs font-semibold text-green-700 hover:text-green-900 cursor-pointer"
            >
              View All Logs
            </button>
          </div>

          <div className="flex flex-col gap-2.5">
            {activityLoading && (
              <p className="text-xs text-stone-400 px-1">Memuat aktivitas...</p>
            )}
            {!activityLoading && managementHistory.length === 0 && (
              <p className="text-xs text-stone-400 px-1">Belum ada aktivitas tercatat.</p>
            )}
            {managementHistory.map((item) => (
              <div
                key={item.id}
                className="p-3.5 bg-stone-50/70 rounded-lg border border-stone-100 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-white border border-stone-200 rounded text-green-800">
                    <Database className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="font-semibold text-stone-900 block">{item.title}</span>
                    <span className="text-stone-400 text-[11px]">{item.performedBy}</span>
                  </div>
                </div>
                <span className="font-mono text-stone-500 text-[11px]">{item.timestamp}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
      )}

      {/* Modal 1: Edit Profile */}
      {isEditProfileOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/40 backdrop-blur-xs font-sans animate-in fade-in duration-150">
          <div className="w-full max-w-md bg-white rounded-xl shadow-xl border border-stone-200 overflow-hidden flex flex-col">
            <div className="p-4 border-b border-stone-100 flex justify-between items-center">
              <h3 className="text-base font-bold text-stone-900">Edit Profile</h3>
              <button
                type="button"
                onClick={() => {
                  setProfileError('');
                  setIsEditProfileOpen(false);
                }}
                className="p-1 text-stone-400 hover:text-stone-700 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveProfile}
              onInput={() => {
                if (profileError) setProfileError('');
              }}
              className="p-5 flex flex-col gap-4 text-xs"
            >
              <div className="flex flex-col gap-1">
                <label className="font-semibold text-green-700">Full Name</label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  autoComplete="name"
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="w-full h-10 px-3 border border-stone-300 rounded text-stone-900 focus:outline-none focus:border-green-700"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-semibold text-green-700">Email Address</label>
                <input
                  type="email"
                  required
                  maxLength={100}
                  autoComplete="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full h-10 px-3 border border-stone-300 rounded text-stone-900 focus:outline-none focus:border-green-700"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-semibold text-green-700">Phone Number</label>
                <input
                  type="text"
                  required
                  inputMode="tel"
                  maxLength={20}
                  autoComplete="tel"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full h-10 px-3 border border-stone-300 rounded font-mono text-stone-900 focus:outline-none focus:border-green-700"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-semibold text-green-700">Role</label>
                <input
                  type="text"
                  disabled
                  value={profile.role}
                  className="w-full h-10 px-3 bg-stone-100 border border-stone-300 rounded font-semibold text-stone-600"
                />
              </div>

              <FormError message={profileError} />

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setProfileError('');
                    setIsEditProfileOpen(false);
                  }}
                  className="px-4 py-2 border border-stone-300 rounded text-stone-700 hover:bg-stone-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProfile || profileLoading}
                  className="px-5 py-2 bg-green-700 hover:bg-green-800 disabled:opacity-60 text-white font-bold rounded cursor-pointer shadow-2xs"
                >
                  {savingProfile ? 'Menyimpan...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Change Password */}
      {isChangePasswordOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/40 backdrop-blur-xs font-sans animate-in fade-in duration-150">
          <div className="w-full max-w-md bg-white rounded-xl shadow-xl border border-stone-200 overflow-hidden flex flex-col">
            <div className="p-4 border-b border-stone-100 flex justify-between items-center">
              <h3 className="text-base font-bold text-stone-900">Change Password</h3>
              <button
                type="button"
                onClick={() => {
                  setPasswordError('');
                  setIsChangePasswordOpen(false);
                }}
                className="p-1 text-stone-400 hover:text-stone-700 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleUpdatePassword}
              onInput={() => {
                if (passwordError) setPasswordError('');
              }}
              className="p-5 flex flex-col gap-3.5 text-xs"
            >
              <FormError message={passwordError} />

              <div className="flex flex-col gap-1">
                <label className="font-semibold text-green-700">Current Password</label>
                <div className="relative flex items-center">
                  <input
                    type={showCurrent ? 'text' : 'password'}
                    required
                    maxLength={100}
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full h-10 pl-3 pr-10 border border-stone-300 rounded font-mono text-stone-900 focus:outline-none focus:border-green-700"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrent(!showCurrent)}
                    className="absolute right-3 text-stone-400 hover:text-stone-700 cursor-pointer"
                  >
                    {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-semibold text-green-700">New Password</label>
                <div className="relative flex items-center">
                  <input
                    type={showNew ? 'text' : 'password'}
                    required
                    minLength={8}
                    maxLength={100}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full h-10 pl-3 pr-10 border border-stone-300 rounded font-mono text-stone-900 focus:outline-none focus:border-green-700"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNew(!showNew)}
                    className="absolute right-3 text-stone-400 hover:text-stone-700 cursor-pointer"
                  >
                    {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label className="font-semibold text-green-700">Confirm New Password</label>
                <div className="relative flex items-center">
                  <input
                    type={showConfirm ? 'text' : 'password'}
                    required
                    minLength={8}
                    maxLength={100}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full h-10 pl-3 pr-10 border border-stone-300 rounded font-mono text-stone-900 focus:outline-none focus:border-green-700"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm(!showConfirm)}
                    className="absolute right-3 text-stone-400 hover:text-stone-700 cursor-pointer"
                  >
                    {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="p-3 bg-stone-50 border border-stone-200 rounded text-[11px] text-stone-500 leading-relaxed">
                Password minimal 8 karakter dan disarankan mengandung kombinasi huruf, angka, serta simbol.
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setPasswordError('');
                    setIsChangePasswordOpen(false);
                  }}
                  className="px-4 py-2 border border-stone-300 rounded text-stone-700 hover:bg-stone-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={changingPassword}
                  className="px-5 py-2 bg-green-700 hover:bg-green-800 disabled:opacity-60 text-white font-bold rounded cursor-pointer shadow-2xs"
                >
                  {changingPassword ? 'Memproses...' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 3: Login History */}
      {isLoginHistoryOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/40 backdrop-blur-xs font-sans animate-in fade-in duration-150">
          <div className="w-full max-w-2xl bg-white rounded-xl shadow-xl border border-stone-200 overflow-hidden flex flex-col max-h-[85vh]">
            <div className="p-4 border-b border-stone-100 flex justify-between items-center">
              <div>
                <h3 className="text-base font-bold text-stone-900">Login History</h3>
                <p className="text-xs text-stone-400">Review your recent account login activity.</p>
              </div>
              <button
                type="button"
                onClick={() => setIsLoginHistoryOpen(false)}
                className="p-1 text-stone-400 hover:text-stone-700 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 overflow-x-auto flex-1">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-stone-200 text-stone-500 font-bold uppercase tracking-wider">
                    <th className="py-2.5 px-3">Date & Time</th>
                    <th className="py-2.5 px-3">Device</th>
                    <th className="py-2.5 px-3">IP Address</th>
                    <th className="py-2.5 px-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {loginHistoryLoading && (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-stone-400">
                        Memuat riwayat login...
                      </td>
                    </tr>
                  )}
                  {!loginHistoryLoading && loginHistory.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-stone-400">
                        Belum ada riwayat login tercatat.
                      </td>
                    </tr>
                  )}
                  {loginHistory.map((item) => (
                    <tr key={item.id} className="text-stone-800">
                      <td className="py-3 px-3">
                        <span className="font-semibold block">{item.date}</span>
                        <span className="text-stone-400 text-[11px]">{item.time}</span>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2">
                          {item.os.includes('Android') || item.os.includes('iOS') ? (
                            <Smartphone className="w-4 h-4 text-stone-400" />
                          ) : (
                            <Laptop className="w-4 h-4 text-stone-400" />
                          )}
                          <div>
                            <span className="font-medium block">{item.device}</span>
                            <span className="text-stone-400 text-[11px]">{item.os}</span>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-stone-600">{item.ipAddress}</td>
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            item.status === 'Success'
                              ? 'bg-green-100 text-green-800'
                              : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="p-4 border-t border-stone-100 flex justify-end">
              <button
                type="button"
                onClick={() => setIsLoginHistoryOpen(false)}
                className="px-5 py-2 bg-stone-100 hover:bg-stone-200 text-stone-800 font-semibold rounded text-xs cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 4: Export Database Multi-step */}
      {isExportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/40 backdrop-blur-xs font-sans animate-in fade-in duration-150">
          <div className="w-full max-w-sm bg-white rounded-xl shadow-xl border border-stone-200 overflow-hidden flex flex-col p-5">
            {exportStep === 'select' && (
              <div className="flex flex-col gap-4">
                <div className="flex justify-between items-center pb-2 border-b border-stone-100">
                  <h3 className="text-base font-bold text-stone-900">Export Database</h3>
                  <button
                    type="button"
                    onClick={() => setIsExportModalOpen(false)}
                    className="p-1 text-stone-400 hover:text-stone-700 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {exportError && <FormError message={exportError} />}

                <span className="text-xs font-semibold text-stone-700">Choose export format:</span>

                <div className="flex flex-col gap-2.5">
                  <label
                    className={`p-3 rounded-lg border flex items-center justify-between cursor-pointer transition-colors ${
                      selectedFormat === 'xls'
                        ? 'border-green-700 bg-green-50/50'
                        : 'border-stone-200 hover:bg-stone-50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="exportFormat"
                        checked={selectedFormat === 'xls'}
                        onChange={() => setSelectedFormat('xls')}
                        className="accent-green-700"
                      />
                      <span className="text-xs font-semibold text-stone-900">Excel (.xlsx)</span>
                    </div>
                    <span className="text-[10px] bg-green-100 text-green-800 font-bold px-2 py-0.5 rounded-full">
                      Recommended
                    </span>
                  </label>

                  <label
                    className={`p-3 rounded-lg border flex items-center justify-between cursor-pointer transition-colors ${
                      selectedFormat === 'csv'
                        ? 'border-green-700 bg-green-50/50'
                        : 'border-stone-200 hover:bg-stone-50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="exportFormat"
                        checked={selectedFormat === 'csv'}
                        onChange={() => setSelectedFormat('csv')}
                        className="accent-green-700"
                      />
                      <span className="text-xs font-semibold text-stone-900">CSV (.csv)</span>
                    </div>
                  </label>

                  <label
                    className={`p-3 rounded-lg border flex items-center justify-between cursor-pointer transition-colors ${
                      selectedFormat === 'pdf'
                        ? 'border-green-700 bg-green-50/50'
                        : 'border-stone-200 hover:bg-stone-50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="exportFormat"
                        checked={selectedFormat === 'pdf'}
                        onChange={() => setSelectedFormat('pdf')}
                        className="accent-green-700"
                      />
                      <span className="text-xs font-semibold text-stone-900">PDF (.pdf)</span>
                    </div>
                  </label>
                </div>

                <div className="pt-2 flex justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsExportModalOpen(false)}
                    className="px-4 py-2 border border-stone-300 rounded text-xs font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleStartExport}
                    className="px-5 py-2 bg-green-700 hover:bg-green-800 text-white font-bold rounded text-xs cursor-pointer shadow-2xs"
                  >
                    Export
                  </button>
                </div>
              </div>
            )}

            {exportStep === 'progress' && (
              <div className="py-8 flex flex-col items-center justify-center text-center gap-4">
                <div className="w-12 h-12 border-4 border-green-700 border-t-transparent rounded-full animate-spin" />
                <div>
                  <h4 className="text-sm font-bold text-stone-900">Exporting Database...</h4>
                  <p className="text-xs text-stone-400 mt-1">
                    Mengambil data dari server dan menyiapkan file ({exportProgress}%).
                  </p>
                </div>
                <div className="w-full bg-stone-100 h-2 rounded-full overflow-hidden mt-2">
                  <div
                    className="bg-green-700 h-full rounded-full transition-all duration-300"
                    style={{ width: `${exportProgress}%` }}
                  />
                </div>
              </div>
            )}

            {exportStep === 'success' && (
              <div className="py-4 flex flex-col items-center justify-center text-center gap-3">
                <div className="w-12 h-12 bg-green-100 text-green-700 rounded-full flex items-center justify-center">
                  <Check className="w-6 h-6 stroke-[3]" />
                </div>
                <h4 className="text-base font-bold text-stone-900">Export Completed Successfully!</h4>
                <p className="text-xs text-stone-500">
                  Your system data has been exported to {selectedFormat.toUpperCase()} format.
                </p>
                <button
                  type="button"
                  onClick={() => setIsExportModalOpen(false)}
                  className="mt-2 w-full py-2 bg-green-700 hover:bg-green-800 text-white font-bold rounded text-xs cursor-pointer shadow-2xs"
                >
                  Close
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal 5: Backup Success Popup */}
      {isBackupSuccessOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/40 backdrop-blur-xs font-sans animate-in fade-in duration-150">
          <div className="w-full max-w-sm bg-white rounded-xl shadow-xl border border-stone-200 overflow-hidden flex flex-col p-6 text-center gap-3">
            <div className="w-12 h-12 bg-green-100 text-green-700 rounded-full flex items-center justify-center mx-auto">
              <Database className="w-6 h-6" />
            </div>
            <h4 className="text-base font-bold text-stone-900">Backup Created Successfully!</h4>
            <p className="text-xs text-stone-500 leading-relaxed">
              {backupInfo
                ? `Snapshot tersimpan sebagai ${backupInfo.namaFile} (${(backupInfo.ukuran / 1024).toFixed(0)} KB). Unduh dari daftar "Backup Tersimpan" di kartu Backup Data.`
                : 'Your system data has been backed up securely to the system archive.'}
            </p>
            <button
              type="button"
              onClick={() => setIsBackupSuccessOpen(false)}
              className="mt-2 w-full py-2 bg-green-700 hover:bg-green-800 text-white font-bold rounded text-xs cursor-pointer shadow-2xs"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {ConfirmDialog}
    </div>
  );
}