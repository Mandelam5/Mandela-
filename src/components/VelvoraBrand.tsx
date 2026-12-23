import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const VELVORA_ICON_SRC = '/src/assets/images/velvora_app_icon_1798026694549.jpg';
export const VELVORA_BACKDROP_SRC = '/src/assets/images/velvora_auth_backdrop_1798026695245.jpg';

export const VelvoraLogo: React.FC<{ size?: number; className?: string }> = ({
  size = 28,
  className = '',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`shrink-0 ${className}`}
    aria-hidden="true"
  >
    <rect width="64" height="64" rx="14" fill="#0B0E14" />
    <path d="M16 17H24.5L33 40.25L38.25 27.25L43 36.5L35 50.5H29L16 17Z" fill="#DDE3EE" />
    <path d="M39.5 17H48L32 50.5L28 42.5L39.5 17Z" fill="#3B66FF" />
    <path d="M39.5 17H42.75L29.75 46.25L28 42.5L39.5 17Z" fill="#7899FF" fillOpacity="0.6" />
  </svg>
);

export const SplashScreen: React.FC<{ fading: boolean; onSkip?: () => void }> = ({
  fading,
  onSkip,
}) => (
  <div
    onClick={onSkip}
    role="button"
    tabIndex={0}
    onKeyDown={(e) => {
      if ((e.key === 'Enter' || e.key === ' ') && onSkip) onSkip();
    }}
    className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0B0E14] text-[#F1F4F9] transition-opacity duration-300 ${
      fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
    }`}
    aria-label="Loading VELVORA"
  >
    <div className="animate-velvora-splash flex flex-col items-center gap-6">
      <div className="relative flex h-28 w-28 items-center justify-center rounded-[28px] border border-white/10 bg-[#111621]/90 shadow-2xl shadow-black/70">
        <div className="absolute inset-2 rounded-[20px] border border-white/[0.06]" />
        <div className="relative h-20 w-20 overflow-hidden rounded-2xl border border-white/10">
          <img
            src={VELVORA_ICON_SRC}
            alt="VELVORA emblem"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
          <div className="absolute inset-0 -z-10 flex items-center justify-center bg-[#0B0E14]">
            <VelvoraLogo size={64} />
          </div>
        </div>
      </div>

      <div className="text-center">
        <div className="font-display text-2xl font-semibold tracking-[0.28em] text-white">
          VELVORA
        </div>
        <div className="mt-2 text-xs tracking-wide text-[#8E98AA]">
          Secure Mobile Workspace
        </div>
      </div>

      <div className="h-[2px] w-28 overflow-hidden rounded-full bg-white/10">
        <div className="animate-velvora-progress h-full w-full bg-[#4C74FF]" />
      </div>
    </div>
  </div>
);

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 left-4 right-4 z-50 mx-auto flex max-w-sm items-center justify-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2.5 text-xs font-medium text-white shadow-lg lg:bottom-4 lg:left-auto lg:right-4"
    >
      <WifiOff className="h-4 w-4 shrink-0" />
      <span>Offline mode — showing cached app interface</span>
    </div>
  );
};

export const PWAInstallButton: React.FC<{ variant?: 'compact' | 'card' }> = ({
  variant = 'compact',
}) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const triggerClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  if (variant === 'card') {
    return (
      <>
        <div className="flex flex-col gap-3 rounded-2xl border border-[#E3E6EC] bg-white p-4 dark:border-[#222938] dark:bg-[#131822] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2451F5]/10 text-[#2451F5] dark:bg-[#4C74FF]/15 dark:text-[#7899FF]">
              <Smartphone className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-sm font-semibold text-[#0F141E] dark:text-[#F1F4F9]">
                Install VELVORA on your phone
              </h3>
              <p className="mt-0.5 text-xs text-[#5C6575] dark:text-[#8E98AA]">
                {isInstallable
                  ? 'Add the standalone launcher icon to your home screen for instant full-screen access.'
                  : 'Open in Chrome (Android) or Safari (iOS) to install VELVORA directly to your home screen.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={triggerClick}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#2451F5] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1D42CC] dark:bg-[#4C74FF] dark:hover:bg-[#3A63F5]"
          >
            <Download className="h-4 w-4" />
            {isInstallable ? 'Install App' : 'How to Install'}
          </button>
        </div>
        {showGuide && (
          <InstallGuideModal isIOS={isIOS} isAndroid={isAndroid} onClose={() => setShowGuide(false)} />
        )}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={triggerClick}
        className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E3E6EC] bg-white px-3 py-1.5 text-xs font-medium text-[#0F141E] transition-colors hover:bg-[#EFF1F5] dark:border-[#222938] dark:bg-[#131822] dark:text-[#F1F4F9] dark:hover:bg-[#1C2333]"
        aria-label="Install VELVORA app"
      >
        <Download className="h-3.5 w-3.5 text-[#2451F5] dark:text-[#6F90FF]" />
        <span>Install</span>
      </button>
      {showGuide && (
        <InstallGuideModal isIOS={isIOS} isAndroid={isAndroid} onClose={() => setShowGuide(false)} />
      )}
    </>
  );
};

const InstallGuideModal: React.FC<{
  isIOS: boolean;
  isAndroid: boolean;
  onClose: () => void;
}> = ({ isIOS, isAndroid, onClose }) => (
  <div
    className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    onClick={onClose}
  >
    <div
      className="w-full max-w-md rounded-t-3xl border border-[#E3E6EC] bg-white p-6 text-[#0F141E] shadow-2xl dark:border-[#222938] dark:bg-[#131822] dark:text-[#F1F4F9] sm:rounded-2xl"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-[#D5DAE3] dark:bg-[#2E374B] sm:hidden" />
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <VelvoraLogo size={36} />
          <div>
            <h3 className="font-display text-base font-semibold">Install VELVORA</h3>
            <p className="text-xs text-[#5C6575] dark:text-[#8E98AA]">
              Standalone home-screen app
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#5C6575] hover:bg-[#EFF1F5] dark:text-[#8E98AA] dark:hover:bg-[#1C2333]"
          aria-label="Close install guide"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-5 space-y-3 text-sm text-[#394253] dark:text-[#C5CCD9]">
        {isIOS ? (
          <>
            <p>1. Tap the <strong>Share</strong> icon in Safari.</p>
            <p>2. Scroll down and select <strong>Add to Home Screen</strong>.</p>
            <p>3. Confirm the name <strong>VELVORA</strong> and tap <strong>Add</strong>.</p>
          </>
        ) : isAndroid ? (
          <>
            <p>1. Open the browser menu (<strong>three dots</strong>) in Chrome.</p>
            <p>2. Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</p>
            <p>3. Confirm to place the <strong>VELVORA</strong> launcher icon on your phone.</p>
          </>
        ) : (
          <>
            <p>1. Open this app in <strong>Google Chrome</strong> on Android or <strong>Safari</strong> on iPhone.</p>
            <p>2. Tap the browser menu and select <strong>Install app</strong> / <strong>Add to Home Screen</strong>.</p>
            <p>3. For a native APK package, open <strong>Account → Android Build</strong> after signing in.</p>
          </>
        )}
      </div>

      <button
        type="button"
        onClick={onClose}
        className="mt-6 min-h-[44px] w-full rounded-xl bg-[#2451F5] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1D42CC] dark:bg-[#4C74FF] dark:hover:bg-[#3A63F5]"
      >
        Done
      </button>
    </div>
  </div>
);
