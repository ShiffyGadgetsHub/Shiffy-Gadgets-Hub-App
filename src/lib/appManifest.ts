import { useEffect } from 'react';
import type { Area } from './area';

/**
 * Point the page at the admin or staff "install as app" manifest, so that
 * "Add to Home Screen" / "Install app" creates the right icon. Only call
 * this for signed-in users or a correctly-keyed login page: the manifest's
 * start URL includes the login access key.
 */
export function useAppManifest(area: Area | null) {
  useEffect(() => {
    if (!area) return;
    let link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'manifest';
      document.head.appendChild(link);
    }
    link.href = `/manifest-${area}.webmanifest`;
    document
      .querySelector('meta[name="apple-mobile-web-app-title"]')
      ?.setAttribute('content', area === 'admin' ? 'Shiffy Admin' : 'Shiffy Staff');
  }, [area]);
}

// ── Install prompt ─────────────────────────────────────────────────────────
// Chrome/Edge (Android, Windows, Mac) fire `beforeinstallprompt` once, early,
// when the page can be installed. Keep hold of it so an "Install app" button
// can show the browser's own install dialog later.

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    listeners.forEach((l) => l());
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    listeners.forEach((l) => l());
  });
}

export function onInstallAvailabilityChange(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function canPromptInstall() {
  return deferredPrompt !== null;
}

/** Shows the browser's install dialog. Returns false if it isn't available. */
export async function promptInstall(): Promise<boolean> {
  if (!deferredPrompt) return false;
  const p = deferredPrompt;
  deferredPrompt = null;
  await p.prompt();
  await p.userChoice.catch(() => null);
  listeners.forEach((l) => l());
  return true;
}

/** True when already running as an installed app (from the home screen). */
export function isRunningAsApp() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function isIOS() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}
