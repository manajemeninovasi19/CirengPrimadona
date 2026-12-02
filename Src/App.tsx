import React from 'react';
import { AppShell } from './components/AppShell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PosProvider, usePos } from './context/PosContext';
import { AnalyticsScreen } from './screens/AnalyticsScreen';
import { CatalogScreen } from './screens/CatalogScreen';
import { DashboardScreen } from './screens/DashboardScreen';
import { HistoryScreen } from './screens/HistoryScreen';
import { LoginScreen } from './screens/LoginScreen';
import { PosScreen } from './screens/PosScreen';
import { SettingsScreen } from './screens/SettingsScreen';

const MainRouter: React.FC = () => {
  const { activeScreen, authReady, firebaseUser, user } = usePos();

  if (!authReady) {
    return (
      <div className="min-h-screen w-full bg-surface-container-low/70 flex justify-center">
        <div className="w-full max-w-[430px] min-h-screen bg-surface text-on-surface flex flex-col items-center justify-center p-6 text-center shadow-[0_0_40px_rgba(17,28,45,0.08)]">
          <span className="w-10 h-10 rounded-full border-4 border-primary/25 border-t-primary animate-spin mb-3" />
          <p className="text-sm font-semibold text-on-surface">Memuat sesi Google...</p>
          <p className="text-xs text-on-surface-variant mt-1">
            Menghubungkan ke Firebase Cloud POS
          </p>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !user || activeScreen === 'login') {
    return <LoginScreen />;
  }

  return (
    <AppShell>
      {activeScreen === 'dashboard' && <DashboardScreen />}
      {activeScreen === 'kasir' && <PosScreen />}
      {activeScreen === 'produk' && <CatalogScreen />}
      {activeScreen === 'riwayat' && <HistoryScreen />}
      {activeScreen === 'analisis' && <AnalyticsScreen />}
      {activeScreen === 'pengaturan' && <SettingsScreen />}
    </AppShell>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <PosProvider>
        <MainRouter />
      </PosProvider>
    </ErrorBoundary>
  );
}
