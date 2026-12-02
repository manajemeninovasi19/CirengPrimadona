import React from 'react';
import { AppImage } from '../components/AppImage';
import { usePos } from '../context/PosContext';
import { BRAND_LOGO_URL } from '../data/seedData';

export const LoginScreen: React.FC = () => {
  const { loginWithGoogle, authLoading, settings, toast } = usePos();

  return (
    <div className="min-h-screen w-full bg-surface-container-low/70 flex justify-center">
      <div className="w-full max-w-[430px] min-h-screen bg-surface font-sans text-on-surface flex flex-col justify-center items-center px-5 py-8 relative overflow-hidden shadow-[0_0_40px_rgba(17,28,45,0.08)]">
        {/* Subtle culinary ambient backdrop shapes */}
        <div className="absolute -top-24 -left-20 w-72 h-72 rounded-full bg-primary-fixed/30 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -right-16 w-80 h-80 rounded-full bg-secondary-fixed/40 blur-3xl pointer-events-none" />

        {/* Main Google Sign-In Card */}
        <div className="w-full bg-surface-container-lowest rounded-2xl shadow-xl p-6 flex flex-col items-center relative z-10 border border-surface-variant/40">
          <div className="w-24 h-24 rounded-full bg-surface-container-low flex items-center justify-center p-2 mb-4 shadow-sm overflow-hidden">
            <AppImage
              src={settings.logoUrl || BRAND_LOGO_URL}
              alt={`Logo ${settings.storeName}`}
              className="w-full h-full object-contain drop-shadow-sm rounded-full"
              fallbackIcon="storefront"
            />
          </div>

          <h1 className="text-[22px] leading-7 font-bold text-on-surface text-center tracking-tight">
            {settings.storeName}
          </h1>
          <p className="text-sm text-on-surface-variant text-center mt-1.5 leading-relaxed">
            Masuk dengan Akun Google untuk mengelola kasir, stok produk, dan riwayat penjualan secara real-time.
          </p>

          <button
            type="button"
            disabled={authLoading}
            onClick={() => {
              void loginWithGoogle();
            }}
            className="w-full h-[54px] mt-6 bg-surface-container-lowest border border-surface-variant text-on-surface hover:bg-surface-container-low active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed shadow-sm rounded-xl flex items-center justify-center gap-3 px-4 transition-all duration-150 group"
          >
            {authLoading ? (
              <>
                <span className="w-5 h-5 rounded-full border-2 border-primary border-t-transparent animate-spin shrink-0" />
                <span className="text-sm font-bold tracking-wide">
                  Menghubungkan Google...
                </span>
              </>
            ) : (
              <>
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    fill="#4285F4"
                  />
                  <path
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    fill="#34A853"
                  />
                  <path
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    fill="#FBBC05"
                  />
                  <path
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    fill="#EA4335"
                  />
                </svg>
                <span className="text-sm font-bold tracking-wide group-hover:translate-x-0.5 transition-transform duration-150">
                  Masuk dengan Akun Google
                </span>
              </>
            )}
          </button>

          <div className="w-full mt-5 pt-4 border-t border-surface-container-low flex items-center justify-center gap-2 text-xs text-on-surface-variant">
            <span className="material-symbols-outlined text-[16px] text-tertiary">
              cloud_done
            </span>
            <span>Data tersinkronisasi aman di Firebase Cloud</span>
          </div>
        </div>

        {/* Operational Footer */}
        <div className="mt-6 flex flex-col items-center gap-1 text-center relative z-10">
          <span className="text-xs font-semibold text-on-surface-variant">
            {settings.storeName} POS · {settings.branchName}
          </span>
          <p className="text-xs text-outline/80">
            © {new Date().getFullYear()} {settings.storeName}
          </p>
        </div>

        {/* Toast on Login Screen */}
        {toast.visible && (
          <div
            role="status"
            className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-[390px] px-4 py-2.5 rounded-full shadow-lg flex items-center gap-2 text-xs font-semibold ${
              toast.type === 'error'
                ? 'bg-error text-on-error'
                : 'bg-inverse-surface text-inverse-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[18px] shrink-0">
              {toast.type === 'error' ? 'error' : 'check_circle'}
            </span>
            <span className="truncate">{toast.message}</span>
          </div>
        )}
      </div>
    </div>
  );
};
