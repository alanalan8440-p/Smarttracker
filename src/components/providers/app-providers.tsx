'use client';

import * as React from 'react';
import { Toaster, toast } from 'sonner';
import { Download, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const PwaContext = React.createContext<{
  canInstall: boolean;
  isInstalled: boolean;
  swStatus: 'unsupported' | 'registering' | 'registered' | 'error';
  promptInstall: () => Promise<void>;
}>({
  canInstall: false,
  isInstalled: false,
  swStatus: 'registering',
  promptInstall: async () => { },
});

export function usePwa() {
  return React.useContext(PwaContext);
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [installPrompt, setInstallPrompt] = React.useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = React.useState(false);
  const [swStatus, setSwStatus] = React.useState<'unsupported' | 'registering' | 'registered' | 'error'>(
    'registering'
  );
  const [waitingWorker, setWaitingWorker] = React.useState<ServiceWorker | null>(null);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;

    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(standalone);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
      toast.success('BEAST MODE installed to your device');
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);

    if (!('serviceWorker' in navigator)) {
      setSwStatus('unsupported');
      return () => {
        window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
        window.removeEventListener('appinstalled', handleInstalled);
      };
    }

    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((registration) => {
        setSwStatus('registered');
        if (registration.waiting) {
          setWaitingWorker(registration.waiting);
        }
        registration.addEventListener('updatefound', () => {
          const newWorker = registration.installing;
          if (!newWorker) return;
          newWorker.addEventListener('statechange', () => {
            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
              setWaitingWorker(newWorker);
            }
          });
        });
      })
      .catch(() => {
        setSwStatus('error');
      });

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const promptInstall = React.useCallback(async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === 'accepted') {
      setInstallPrompt(null);
    }
  }, [installPrompt]);

  const applyUpdate = () => {
    if (!waitingWorker) return;
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    setWaitingWorker(null);
    window.location.reload();
  };

  return (
    <PwaContext.Provider
      value={{
        canInstall: Boolean(installPrompt) && !isInstalled,
        isInstalled,
        swStatus,
        promptInstall,
      }}
    >
      {children}
      {waitingWorker && (
        <div className="fixed bottom-20 left-4 right-4 z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border border-[#39FF88]/40 bg-[#161E19] px-4 py-3 shadow-xl md:bottom-5">
          <div className="flex items-center gap-2 text-sm text-[#F5F7F5]">
            <RefreshCw className="h-4 w-4 text-[#39FF88]" />
            <span>Update available</span>
          </div>
          <Button size="sm" onClick={applyUpdate}>
            Reload
          </Button>
        </div>
      )}
      {installPrompt && !isInstalled && (
        <button
          type="button"
          onClick={promptInstall}
          className="fixed right-4 bottom-20 z-40 inline-flex items-center gap-2 rounded-full border border-[#39FF88]/40 bg-[#161E19] px-3.5 py-2 text-xs font-semibold text-[#39FF88] shadow-lg transition-colors hover:bg-[#133622] md:bottom-5 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          Install App
        </button>
      )}
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: '#161E19',
            border: '1px solid #2E3F34',
            color: '#F5F7F5',
          },
        }}
      />
    </PwaContext.Provider>
  );
}

