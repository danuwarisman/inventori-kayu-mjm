'use client';

import { useEffect, useRef, useState } from 'react';

const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION;

export default function PwaStatus() {
  const [isOffline, setIsOffline] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);

  useEffect(() => {
    const updateConnection = () => setIsOffline(!navigator.onLine);
    updateConnection();
    window.addEventListener('online', updateConnection);
    window.addEventListener('offline', updateConnection);

    if (!('serviceWorker' in navigator)) {
      return () => {
        window.removeEventListener('online', updateConnection);
        window.removeEventListener('offline', updateConnection);
      };
    }

    let intervalId: number;
    let refreshing = false;
    const reloadOnControllerChange = () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    };
    const checkForUpdate = async () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine) return;

      try {
        const response = await fetch('/app-version', { cache: 'no-store' });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const { version } = (await response.json()) as { version: string };
        if (version !== APP_VERSION) setUpdateReady(true);
      } catch (error) {
        console.error('Gagal memeriksa versi aplikasi:', error);
      }

      try {
        await registrationRef.current?.update();
      } catch (error) {
        console.error('Gagal memeriksa pembaruan Service Worker:', error);
      }
    };

    navigator.serviceWorker.addEventListener('controllerchange', reloadOnControllerChange);
    void navigator.serviceWorker
      .register(`/sw.js?v=${encodeURIComponent(APP_VERSION ?? 'dev')}`, {
        scope: '/',
        updateViaCache: 'none',
      })
      .then((registration) => {
        registrationRef.current = registration;
        if (registration.waiting) setUpdateReady(true);

        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          installing?.addEventListener('statechange', () => {
            if (
              installing.state === 'installed' &&
              navigator.serviceWorker.controller
            ) {
              setUpdateReady(true);
            }
          });
        });

        intervalId = window.setInterval(checkForUpdate, 60_000);
        document.addEventListener('visibilitychange', checkForUpdate);
        void checkForUpdate();
      })
      .catch((error: unknown) => {
        console.error('Gagal mendaftarkan Service Worker:', error);
      });

    return () => {
      window.removeEventListener('online', updateConnection);
      window.removeEventListener('offline', updateConnection);
      navigator.serviceWorker.removeEventListener(
        'controllerchange',
        reloadOnControllerChange
      );
      document.removeEventListener('visibilitychange', checkForUpdate);
      window.clearInterval(intervalId);
    };
  }, []);

  const applyUpdate = () => {
    const waitingWorker = registrationRef.current?.waiting;
    if (waitingWorker) {
      waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    } else {
      window.location.reload();
    }
  };

  if (!isOffline && !updateReady) return null;

  return (
    <div className="fixed inset-x-0 top-2 z-[100] flex flex-col items-center gap-2 px-3">
      {isOffline && (
        <p
          role="status"
          className="rounded-lg bg-amber-100 px-4 py-2 text-center text-sm font-medium text-amber-950 shadow-lg"
        >
          Koneksi internet terputus — perubahan data mungkin tidak tersimpan
        </p>
      )}
      {updateReady && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-lg bg-stone-900 px-4 py-2 text-sm text-white shadow-lg"
        >
          <span>Versi baru tersedia, muat ulang</span>
          <button
            type="button"
            onClick={applyUpdate}
            className="font-semibold underline underline-offset-2"
          >
            Muat ulang
          </button>
        </div>
      )}
    </div>
  );
}
