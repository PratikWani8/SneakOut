import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  LogOut,
  MapPin,
  Shield,
  Smartphone,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ChunkyButton } from '../components/ui/ChunkyButton';
import { BottomSheet } from '../components/ui/BottomSheet';
import { useGame } from '../context/GameContext';

export const SettingsScreen: React.FC = () => {
  const navigate = useNavigate();
  const {
    state,
    updateSettings,
    loginUser,
    registerUser,
    logoutUser,
    deleteAccount,
    showToast,
  } = useGame();

  const [gpsStatus, setGpsStatus] = useState<string>('Checking...');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);

  useEffect(() => {
    if (!('geolocation' in navigator)) {
      setGpsStatus('Unsupported');
      return;
    }
    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((res) => {
          setGpsStatus(
            res.state === 'granted'
              ? 'Granted'
              : res.state === 'denied'
                ? 'Denied'
                : 'Prompt on Play'
          );
        })
        .catch(() => setGpsStatus('Available'));
    } else {
      setGpsStatus('Available');
    }
  }, []);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    try {
      if (authMode === 'login') {
        await loginUser(email, password);
        showToast('Signed in! Progress synced.', 'green');
      } else {
        await registerUser(email, password);
        showToast('Account created & synced!', 'green');
      }
      setAuthModalOpen(false);
      setPassword('');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Authentication failed.',
        'red'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDeleteBusy(true);
    try {
      await deleteAccount();
      setDeleteModalOpen(false);
      navigate('/', { replace: true });
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to delete account.',
        'red'
      );
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="phone-shell bg-white min-h-[100dvh] flex flex-col">
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b-2 border-[#f0f0f0] px-4 py-3.5 safe-top">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/me')}
            aria-label="Back to profile"
            className="w-10 h-10 rounded-2xl bg-[#f3f5f7] border-2 border-[#e5e5e5] flex items-center justify-center text-[#4b4b4b] hover:bg-[#e8edf2] active:translate-y-[1px] cursor-pointer shrink-0"
          >
            <ArrowLeft size={18} strokeWidth={2.8} />
          </button>
          <h1 className="text-xl font-black text-[#4b4b4b]">Settings</h1>
        </div>
      </header>

      <main className="px-4 pt-4 pb-8 space-y-4 flex-1 safe-bottom">
        {/* Preferences */}
        <section className="bg-white border-2 border-[#e5e5e5] rounded-[22px] p-4 space-y-3">
          <h2 className="text-xs font-black text-[#afafaf] uppercase tracking-wider">
            Preferences &amp; Privacy
          </h2>

          {/* Sound Effects */}
          <div className="flex items-center justify-between py-1">
            <div className="flex items-center gap-2.5">
              {state.settings.soundEnabled ? (
                <Volume2 size={18} className="text-[#58cc02]" />
              ) : (
                <VolumeX size={18} className="text-[#afafaf]" />
              )}
              <span className="text-sm font-extrabold text-[#4b4b4b]">
                Sound Effects
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                updateSettings({ soundEnabled: !state.settings.soundEnabled })
              }
              className={[
                'w-12 h-7 rounded-full p-1 transition-colors cursor-pointer',
                state.settings.soundEnabled ? 'bg-[#58cc02]' : 'bg-[#e5e5e5]',
              ].join(' ')}
              aria-label="Toggle sound effects"
            >
              <div
                className={[
                  'w-5 h-5 rounded-full bg-white transition-transform',
                  state.settings.soundEnabled ? 'translate-x-5' : 'translate-x-0',
                ].join(' ')}
              />
            </button>
          </div>

          {/* Haptic Feedback */}
          <div className="flex items-center justify-between py-1">
            <div className="flex items-center gap-2.5">
              <Smartphone size={18} className="text-[#1cb0f6]" />
              <span className="text-sm font-extrabold text-[#4b4b4b]">
                Haptic Feedback
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                updateSettings({
                  hapticsEnabled: !state.settings.hapticsEnabled,
                })
              }
              className={[
                'w-12 h-7 rounded-full p-1 transition-colors cursor-pointer',
                state.settings.hapticsEnabled ? 'bg-[#1cb0f6]' : 'bg-[#e5e5e5]',
              ].join(' ')}
              aria-label="Toggle haptic feedback"
            >
              <div
                className={[
                  'w-5 h-5 rounded-full bg-white transition-transform',
                  state.settings.hapticsEnabled
                    ? 'translate-x-5'
                    : 'translate-x-0',
                ].join(' ')}
              />
            </button>
          </div>

          {/* Privacy Setting */}
          <div className="flex items-center justify-between py-1">
            <div className="flex items-center gap-2.5">
              <Shield size={18} className="text-[#ce82ff]" />
              <div>
                <div className="text-sm font-extrabold text-[#4b4b4b]">
                  Public League Profile
                </div>
                <div className="text-[11px] font-bold text-[#afafaf]">
                  Show username on weekly leaderboards
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                updateSettings({
                  profilePublic: !state.settings.profilePublic,
                })
              }
              className={[
                'w-12 h-7 rounded-full p-1 transition-colors cursor-pointer',
                state.settings.profilePublic ? 'bg-[#ce82ff]' : 'bg-[#e5e5e5]',
              ].join(' ')}
              aria-label="Toggle public league profile"
            >
              <div
                className={[
                  'w-5 h-5 rounded-full bg-white transition-transform',
                  state.settings.profilePublic
                    ? 'translate-x-5'
                    : 'translate-x-0',
                ].join(' ')}
              />
            </button>
          </div>

          {/* Location Permission Status */}
          <div className="flex items-center justify-between bg-[#f8fafc] rounded-2xl px-3 py-2.5">
            <div className="flex items-center gap-2 text-xs font-extrabold text-[#4b4b4b]">
              <MapPin size={16} className="text-[#58cc02]" />
              Location Permission
            </div>
            <span className="text-xs font-black text-[#1899d6]">
              {gpsStatus}
            </span>
          </div>
        </section>

        {/* Account & Help */}
        <section className="bg-white border-2 border-[#e5e5e5] rounded-[22px] p-4 space-y-2.5">
          <h2 className="text-xs font-black text-[#afafaf] uppercase tracking-wider">
            Account
          </h2>

          {state.auth ? (
            <div className="space-y-2.5">
              <div className="text-xs font-bold text-[#58a700] bg-[#e9fad8] rounded-xl px-3 py-2">
                Signed in as <strong>{state.auth.email}</strong> (Cloud Sync
                Active)
              </div>
              <ChunkyButton
                variant="red"
                size="md"
                fullWidth
                onClick={logoutUser}
              >
                <LogOut size={16} />
                Logout
              </ChunkyButton>
              <ChunkyButton
                variant="white"
                size="sm"
                fullWidth
                onClick={() => setDeleteModalOpen(true)}
                className="!border-[#ffb8b8] !text-[#d92b2b]"
              >
                <Trash2 size={15} />
                Delete Account
              </ChunkyButton>
            </div>
          ) : (
            <ChunkyButton
              variant="blue"
              size="md"
              fullWidth
              onClick={() => setAuthModalOpen(true)}
            >
              Sign In / Create Account
            </ChunkyButton>
          )}
        </section>
      </main>

      {/* Delete Account Warning Confirmation Sheet */}
      <BottomSheet
        open={deleteModalOpen}
        onClose={() => !deleteBusy && setDeleteModalOpen(false)}
        title="Delete Account Forever?"
      >
        <div className="space-y-4">
          <div className="bg-[#ffe8e8] border-2 border-[#ffb8b8] rounded-2xl p-3.5 flex items-start gap-2.5">
            <AlertTriangle size={20} className="text-[#d92b2b] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="text-sm font-black text-[#d92b2b]">
                This action cannot be undone!
              </div>
              <p className="text-xs font-bold text-[#7a2323] leading-relaxed">
                Your account, username, XP, gems, streak, achievements, owned
                upgrades, and match statistics will be permanently deleted from
                our database.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <ChunkyButton
              variant="white"
              size="md"
              fullWidth
              disabled={deleteBusy}
              onClick={() => setDeleteModalOpen(false)}
            >
              Cancel
            </ChunkyButton>
            <ChunkyButton
              variant="red"
              size="md"
              fullWidth
              disabled={deleteBusy}
              onClick={handleDeleteAccount}
            >
              {deleteBusy ? 'Deleting...' : 'Delete Forever'}
            </ChunkyButton>
          </div>
        </div>
      </BottomSheet>

      {/* Account Auth Sheet */}
      <BottomSheet
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        title={authMode === 'login' ? 'Sign In' : 'Create Account'}
      >
        <form onSubmit={handleAuthSubmit} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setAuthMode('login')}
              className={[
                'py-2 rounded-xl border-2 text-xs font-black uppercase cursor-pointer',
                authMode === 'login'
                  ? 'bg-[#ddf4ff] border-[#1cb0f6] text-[#1899d6]'
                  : 'bg-white border-[#e5e5e5] text-[#afafaf]',
              ].join(' ')}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setAuthMode('register')}
              className={[
                'py-2 rounded-xl border-2 text-xs font-black uppercase cursor-pointer',
                authMode === 'register'
                  ? 'bg-[#e9fad8] border-[#58cc02] text-[#58a700]'
                  : 'bg-white border-[#e5e5e5] text-[#afafaf]',
              ].join(' ')}
            >
              Register
            </button>
          </div>

          <div>
            <label className="block text-xs font-black text-[#afafaf] uppercase mb-1">
              Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="explorer@pune.in"
              className="w-full border-2 border-[#e5e5e5] rounded-2xl px-3.5 py-2.5 text-sm font-extrabold text-[#4b4b4b]"
            />
          </div>

          <div>
            <label className="block text-xs font-black text-[#afafaf] uppercase mb-1">
              Password
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="8+ chars with a number or symbol"
              className="w-full border-2 border-[#e5e5e5] rounded-2xl px-3.5 py-2.5 text-sm font-extrabold text-[#4b4b4b]"
            />
          </div>

          <ChunkyButton
            type="submit"
            variant="green"
            size="lg"
            fullWidth
            disabled={authBusy}
          >
            {authBusy
              ? 'Connecting...'
              : authMode === 'login'
                ? 'Sign In'
                : 'Create Account'}
          </ChunkyButton>
        </form>
      </BottomSheet>
    </div>
  );
};
