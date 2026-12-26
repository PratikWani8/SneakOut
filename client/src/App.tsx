import React, { useCallback, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { GameProvider, useGame } from './context/GameContext';
import { BottomNav } from './components/ui/BottomNav';
import { ToastContainer } from './components/ui/ToastContainer';
import { Peeko } from './components/Peeko';
import { PeekoIntroSplash } from './components/ui/PeekoIntroSplash';
import { AuthFlowScreen } from './screens/AuthFlowScreen';
import { ProfileSetupScreen } from './screens/ProfileSetupScreen';
import { OnboardingScreen } from './screens/OnboardingScreen';
import { HomeScreen } from './screens/HomeScreen';
import { RoomsScreen } from './screens/RoomsScreen';
import { RanksScreen } from './screens/RanksScreen';
import { ShopScreen } from './screens/ShopScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { MatchScreen } from './screens/MatchScreen';
import { ResultsScreen } from './screens/ResultsScreen';

const AppShell: React.FC = () => {
  const {
    state,
    authStatus,
    justCompletedProfileSetup,
    toasts,
    dismissToast,
  } = useGame();
  const location = useLocation();

  // Lightweight branded Peeko initialization screen while checking session
  if (authStatus === 'initializing') {
    return (
      <div className="phone-shell bg-white items-center justify-center p-6 text-center gap-4 safe-top safe-bottom">
        <Peeko expression="happy" size={120} />
        <div className="space-y-1">
          <h1 className="text-xl font-black text-[#4b4b4b]">SneakOut</h1>
          <p className="text-sm font-bold text-[#afafaf]">
            Restoring your explorer profile…
          </p>
        </div>
      </div>
    );
  }

  // Unauthenticated users must authenticate before accessing any game route
  if (authStatus === 'unauthenticated') {
    return (
      <>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        <AuthFlowScreen />
      </>
    );
  }

  // First-time player name setup & post-setup celebration
  if (authStatus === 'profile-incomplete' || justCompletedProfileSetup) {
    return (
      <>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        <ProfileSetupScreen />
      </>
    );
  }

  if (!state.onboardingCompleted) {
    return (
      <>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        <OnboardingScreen />
      </>
    );
  }

  const isFullscreenRoute =
    location.pathname === '/match' ||
    location.pathname === '/results' ||
    location.pathname === '/settings';

  if (isFullscreenRoute) {
    return (
      <>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        <Routes>
          <Route path="/match" element={<MatchScreen />} />
          <Route path="/results" element={<ResultsScreen />} />
          <Route path="/settings" element={<SettingsScreen />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </>
    );
  }

  return (
    <div className="phone-shell">
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      <Routes>
        <Route path="/" element={<HomeScreen />} />
        <Route path="/rooms" element={<RoomsScreen />} />
        <Route path="/ranks" element={<RanksScreen />} />
        <Route path="/shop" element={<ShopScreen />} />
        <Route path="/me" element={<ProfileScreen />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <BottomNav />
    </div>
  );
};

// Module-level guard: plays once per cold app launch, never on route changes or re-renders
let hasPlayedIntroSplash = false;

export const App: React.FC = () => {
  const [showIntro, setShowIntro] = useState(!hasPlayedIntroSplash);

  const handleIntroFinish = useCallback(() => {
    hasPlayedIntroSplash = true;
    setShowIntro(false);
  }, []);

  return (
    <BrowserRouter>
      <GameProvider>
        <AppShell />
        <AnimatePresence>
          {showIntro && <PeekoIntroSplash onFinish={handleIntroFinish} />}
        </AnimatePresence>
      </GameProvider>
    </BrowserRouter>
  );
};

export default App;
