import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { trackFeatureUsed } from '../services/monitoring';
import { dismissPwaInstallPrompt, isPwaInstallPromptDismissed } from '../services/storage';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

export type PwaInstallMode = 'native' | 'ios' | null;

const GLOBAL_KEY = '__CHART_DUEL_PWA_CAPTURE_BOUND__';

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let isAppInstalled = false;
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((listener) => listener());
}

function isRunningStandalone(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) return true;
  try {
    return window.matchMedia?.('(display-mode: standalone)').matches ?? false;
  } catch {
    return false;
  }
}

function isIosSafariBrowser(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  const isIos =
    /iPad|iPhone|iPod/i.test(ua) ||
    (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
  if (!isIos) return false;
  // Exclude Chrome/Firefox/Edge on iOS since Safari is where "Share -> Add to Home Screen" lives,
  // though modern iOS Chrome also supports Share -> Add to Home Screen; keep it focused on Safari/CriOS.
  const isUnsupportedInApp = /FBAN|FBAV|Instagram|Line\//i.test(ua);
  return !isUnsupportedInApp;
}

/**
 * Registers global `beforeinstallprompt` and `appinstalled` listeners once on web
 * so early install events fired on `/` are preserved when the player finishes a duel.
 */
export function initPwaInstallCapture(): void {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  const scope = globalThis as Record<string, unknown>;
  if (scope[GLOBAL_KEY]) return;
  scope[GLOBAL_KEY] = true;

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    notifyListeners();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    isAppInstalled = true;
    trackFeatureUsed('pwa_install_accepted', { source: 'browser_event' });
    notifyListeners();
  });
}

export interface UsePwaInstallPromptResult {
  canShow: boolean;
  mode: PwaInstallMode;
  isPrompting: boolean;
  triggerInstall: () => Promise<void>;
  dismiss: () => void;
}

export function usePwaInstallPrompt(): UsePwaInstallPromptResult {
  const [mode, setMode] = useState<PwaInstallMode>(null);
  const [dismissed, setDismissed] = useState(true);
  const [isPrompting, setIsPrompting] = useState(false);

  const computeMode = useCallback((): PwaInstallMode => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
    if (isAppInstalled || isRunningStandalone()) return null;
    if (deferredPrompt) return 'native';
    if (isIosSafariBrowser()) return 'ios';
    return null;
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    initPwaInstallCapture();

    const sync = () => {
      setDismissed(isPwaInstallPromptDismissed());
      setMode(computeMode());
    };

    sync();
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
    };
  }, [computeMode]);

  const dismiss = useCallback(() => {
    dismissPwaInstallPrompt();
    setDismissed(true);
    trackFeatureUsed('pwa_install_dismissed', { mode: mode ?? 'unknown' });
  }, [mode]);

  const triggerInstall = useCallback(async () => {
    if (!deferredPrompt || isPrompting) return;
    setIsPrompting(true);
    trackFeatureUsed('pwa_install_prompt_click', { mode: 'native' });

    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        deferredPrompt = null;
        isAppInstalled = true;
        setMode(null);
      } else {
        dismissPwaInstallPrompt();
        setDismissed(true);
        trackFeatureUsed('pwa_install_dismissed', { mode: 'native_declined' });
      }
    } catch {
      // Ignore prompt errors (e.g. if browser cancelled the dialog)
    } finally {
      setIsPrompting(false);
      notifyListeners();
    }
  }, [isPrompting]);

  return {
    canShow: !dismissed && mode !== null,
    mode,
    isPrompting,
    triggerInstall,
    dismiss,
  };
}
