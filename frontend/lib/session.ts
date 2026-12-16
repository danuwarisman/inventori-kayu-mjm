/**
 * Sesi login: cookie role (dibaca middleware) + localStorage (profil UI & JWT).
 *
 * JWT di sini dipakai sebagai Bearer token ke backend NestJS. Cookie role
 * hanya proteksi UI-level; otorisasi sebenarnya tetap divalidasi backend.
 * Idealnya nanti token disimpan di cookie HttpOnly yang di-set backend.
 */

export type AppRole = 'admin' | 'manager';

export const SESSION_COOKIE = 'mjm_session';
export const SESSION_USER_KEY = 'mjm_session_user';
/** JWT dari backend (POST /auth/login). Prefix `mjm_` agar ikut dibersihkan clearSession. */
export const ACCESS_TOKEN_KEY = 'mjm_access_token';

/** User yang sedang login. */
export interface SessionUser {
  id?: number;
  username: string;
  fullName: string;
  role: AppRole;
}

/** Label role untuk ditampilkan di Sidebar. */
export const ROLE_LABELS: Record<AppRole, string> = {
  admin: 'Admin',
  manager: 'Manager',
};

/** Role yang diizinkan untuk membuka halaman tertentu (null = semua role). */
export const ROLE_ACCESS: Record<string, AppRole[] | null> = {
  '/manager-dashboard': ['manager'],
  '/dashboard': ['admin'],
  '/master-data': null,
  '/sawmill': null,
  '/pra-dry-kiln': null,
  '/dry-kiln': null,
  '/stock-reports': null,
  '/suppliers': null,
  '/pembelian': null,
  '/sales': null,
  '/customers': null,
  '/accounts': ['manager'],
  '/settings': null,
};

/** Dashboard default sesuai role. */
export function getDashboardPath(role: AppRole): string {
  return role === 'manager' ? '/manager-dashboard' : '/dashboard';
}

/**
 * Normalisasi nama role dari backend/cookie ke `AppRole` ('admin' | 'manager').
 *
 * Mendukung fleksibilitas penamaan:
 * - "ADMIN", "ADMIN KANTOR", "ADMIN LAPANGAN", "LAPANGAN" -> "admin"
 * - "MANAGER" -> "manager"
 */
export function normalizeRole(rawRole: string | null | undefined): AppRole | null {
  if (!rawRole) return null;

  const key = rawRole.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (key.includes('manager')) {
    return 'manager';
  }
  if (key.includes('admin') || key.includes('lapangan') || key.includes('kantor')) {
    return 'admin';
  }

  return null;
}

/** Simpan JWT dari backend agar bisa dipakai sebagai Bearer token. */
export function saveAccessToken(token: string): void {
  localStorage.setItem(ACCESS_TOKEN_KEY, token);
}

/** Ambil JWT yang tersimpan (null saat SSR / belum login). */
export function getAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(ACCESS_TOKEN_KEY);
}

function encodeSession(user: SessionUser): string {
  return JSON.stringify(user);
}

function decodeSession(raw: string): SessionUser | null {
  try {
    const parsed = JSON.parse(raw) as Partial<SessionUser>;
    if (
      parsed &&
      typeof parsed.username === 'string' &&
      typeof parsed.fullName === 'string'
    ) {
      const normalized = normalizeRole(parsed.role);
      if (normalized) {
        return {
          id: typeof parsed.id === 'number' ? parsed.id : undefined,
          username: parsed.username,
          fullName: parsed.fullName,
          role: normalized,
        };
      }
    }
    return null;
  } catch {
    return null;
  }
}

/** Ambil ID user yang sedang login dari profil sesi atau decoding payload token JWT. */
export function getCurrentUserId(): number | null {
  const sessionUser = getSessionUser();
  if (typeof sessionUser?.id === 'number' && sessionUser.id > 0) {
    return sessionUser.id;
  }
  const token = getAccessToken();
  if (!token) return null;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    const payload = JSON.parse(json) as { sub?: unknown; id?: unknown };
    const id = Number(payload.sub ?? payload.id);
    return Number.isFinite(id) && id > 0 ? id : null;
  } catch {
    return null;
  }
}

/** Simpan sesi: cookie ringan (role) untuk middleware + profil lengkap di localStorage. */
export function saveSession(user: SessionUser): void {
  // Cookie dibaca middleware: hanya menyimpan role agar tetap ringan.
  // JWT-nya sendiri disimpan terpisah via saveAccessToken (lihat ACCESS_TOKEN_KEY).
  document.cookie = `${SESSION_COOKIE}=${user.role}; path=/; max-age=${60 * 60 * 24 * 7}; samesite=lax`;
  localStorage.setItem(SESSION_USER_KEY, encodeSession(user));
  notifySessionChange();
}

/** Ambil profil user dari localStorage (client-side). */
export function getSessionUser(): SessionUser | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(SESSION_USER_KEY);
  return raw ? decodeSession(raw) : null;
}

/** Hapus semua jejak sesi + state/cache app agar data user sebelumnya tak tertinggal. */
export function clearSession(): void {
  // 1. Cookie milik app (sesi + redirect + yang tidak terdaftar, prefix mjm_)
  const appCookies = [SESSION_COOKIE, 'mjm_redirect'];
  for (const name of appCookies) {
    document.cookie = `${name}=; path=/; max-age=0; samesite=lax`;
  }
  if (typeof document !== 'undefined') {
    for (const part of document.cookie.split(';')) {
      const name = part.split('=')[0]?.trim();
      if (name && name.startsWith('mjm_') && !appCookies.includes(name)) {
        document.cookie = `${name}=; path=/; max-age=0; samesite=lax`;
      }
    }
  }

  // 2. Storage milik app (localStorage + sessionStorage, prefix mjm_)
  for (const store of [window.localStorage, window.sessionStorage]) {
    Object.keys(store)
      .filter((key) => key.startsWith('mjm_'))
      .forEach((key) => store.removeItem(key));
  }

  // 3. Reset cache snapshot agar UI langsung tahu sesi sudah tidak ada.
  cachedRaw = undefined;
  cachedUser = null;
  notifySessionChange();
}

// --- Integrasi dengan useSyncExternalStore (React 19) -----------------------
// Dipakai AppShell agar membaca sesi tanpa setState di dalam useEffect.

let cachedRaw: string | null | undefined;
let cachedUser: SessionUser | null = null;

/** Event internal untuk perubahan sesi di tab yang sama (storage event tidak fire di tab asal). */
const SESSION_CHANGE_EVENT = 'mjm_session_change';

function notifySessionChange(): void {
  window.dispatchEvent(new Event(SESSION_CHANGE_EVENT));
}

/** Subscribe perubahan sesi: antar-tab ("storage") & di tab yang sama (event internal). */
export function subscribeSession(notify: () => void): () => void {
  window.addEventListener('storage', notify);
  window.addEventListener(SESSION_CHANGE_EVENT, notify);
  return () => {
    window.removeEventListener('storage', notify);
    window.removeEventListener(SESSION_CHANGE_EVENT, notify);
  };
}

/** Snapshot sesi terkini di client (dengan cache referensi stabil). */
export function getSessionSnapshot(): SessionUser | null {
  const raw =
    typeof window === 'undefined' ? null : localStorage.getItem(SESSION_USER_KEY);
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedUser = raw ? decodeSession(raw) : null;
  }
  return cachedUser;
}

/** Snapshot di server: selalu null (sesi hanya ada di browser). */
export function getServerSessionSnapshot(): SessionUser | null {
  return null;
}

/**
 * Logout: tarik JWT di server (naikkan tokenVersion) lalu bersihkan sesi lokal.
 * Kalau endpoint gagal, sesi lokal tetap dibersihkan supaya tidak menggantung.
 */
export async function logoutSession(): Promise<void> {
  const token = getAccessToken();
  try {
    await fetch('/api-proxy/auth/logout', {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  } catch {
    // sengaja diamkan: bersihkan lokal tetap dijalankan di bawah
  }
  clearSession();
}
