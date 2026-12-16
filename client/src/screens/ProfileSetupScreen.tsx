import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { CheckCircle2, AlertCircle, LogOut } from 'lucide-react';
import { Peeko } from '../components/Peeko';
import { ChunkyButton } from '../components/ui/ChunkyButton';
import { ConfettiBurst } from '../components/results/ConfettiBurst';
import { StarIcon } from '../components/icons/GameIcons';
import { useGame } from '../context/GameContext';
import { soundManager } from '../utils/sound';

const PLAYER_NAME_RE = /^[A-Za-z0-9_]{3,16}$/;

export const ProfileSetupScreen: React.FC = () => {
  const navigate = useNavigate();
  const reducedMotion = useReducedMotion();
  const {
    state,
    justCompletedProfileSetup,
    dismissProfileCelebration,
    checkUsernameAvailability,
    completeProfileSetup,
    logoutUser,
  } = useGame();

  const [rawName, setRawName] = useState('');
  const [availability, setAvailability] = useState<{
    status: 'idle' | 'checking' | 'available' | 'unavailable';
    message?: string;
    suggestions?: string[];
  }>({ status: 'idle' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trimmed = rawName.trim();

  // Debounced availability check when local format is valid
  useEffect(() => {
    if (justCompletedProfileSetup) return;

    if (!trimmed) {
      setAvailability({ status: 'idle' });
      return;
    }
    if (trimmed.length < 3) {
      setAvailability({
        status: 'unavailable',
        message: 'Must be at least 3 characters.',
      });
      return;
    }
    if (trimmed.length > 16) {
      setAvailability({
        status: 'unavailable',
        message: 'Maximum 16 characters allowed.',
      });
      return;
    }
    if (!PLAYER_NAME_RE.test(trimmed)) {
      setAvailability({
        status: 'unavailable',
        message: 'Use only letters, numbers, and underscores.',
      });
      return;
    }

    let cancelled = false;
    setAvailability({ status: 'checking', message: 'Checking availability…' });

    const t = window.setTimeout(() => {
      checkUsernameAvailability(trimmed)
        .then((res) => {
          if (cancelled) return;
          if (res.available) {
            setAvailability({
              status: 'available',
              message: `${trimmed} is available!`,
              suggestions: [],
            });
          } else {
            setAvailability({
              status: 'unavailable',
              message: res.reason || 'Username already taken.',
              suggestions: res.suggestions || [],
            });
          }
        })
        .catch(() => {
          if (cancelled) return;
          setAvailability({ status: 'idle' });
        });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [trimmed, justCompletedProfileSetup, checkUsernameAvailability]);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!trimmed) {
      setError('Please enter your player name.');
      return;
    }
    if (!PLAYER_NAME_RE.test(trimmed)) {
      setError(
        'Name must be 3–16 characters using letters, numbers, and underscores only.'
      );
      return;
    }

    setBusy(true);
    try {
      const check = await checkUsernameAvailability(trimmed);
      if (!check.available) {
        setError(check.reason || 'This player name is not available.');
        setBusy(false);
        return;
      }
      await completeProfileSetup(trimmed);
      soundManager.play('victory');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not save your player name. Please try again.'
      );
    } finally {
      setBusy(false);
    }
  };

  // Celebration screen right after first-time name setup
  if (justCompletedProfileSetup) {
    return (
      <div className="phone-shell bg-white px-5 pt-6 pb-8 justify-between safe-top safe-bottom relative overflow-hidden">
        <ConfettiBurst active count={26} />

        <div className="flex-1 flex flex-col items-center justify-center text-center space-y-5 relative z-10">
          <span className="inline-flex items-center gap-1.5 bg-[#fff9db] border-2 border-[#ffe57f] text-[#b37400] text-xs font-black uppercase tracking-widest px-3.5 py-1 rounded-full">
            <StarIcon size={14} color="#ffc800" />
            Profile Ready
          </span>

          <motion.div
            initial={reducedMotion ? false : { scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 260, damping: 18 }}
          >
            <Peeko expression="cheering" size={148} />
          </motion.div>

          <div className="space-y-2 max-w-[330px]">
            <h1 className="text-[30px] font-black text-[#4b4b4b] tracking-tight leading-tight">
              HEY, EXPLORER!
            </h1>
            <p className="text-base font-extrabold text-[#58a700]">
              Welcome to SneakOut, {state.username}!
            </p>
            <p className="text-sm font-bold text-[#777777]">
              Your squad badge is ready. Let&apos;s jump into your first match!
            </p>
          </div>
        </div>

        <div className="relative z-10 pt-2">
          <ChunkyButton
            variant="green"
            size="lg"
            fullWidth
            onClick={() => {
              dismissProfileCelebration();
              navigate('/', { replace: true });
            }}
          >
            START MY ADVENTURE
          </ChunkyButton>
        </div>
      </div>
    );
  }

  return (
    <div className="phone-shell bg-white px-5 pt-5 pb-8 justify-between safe-top safe-bottom">
      <div className="flex items-center justify-between">
        <span className="text-xs font-black uppercase tracking-wider text-[#58a700] bg-[#e9fad8] px-3 py-1 rounded-full">
          First-Time Setup
        </span>
        <button
          type="button"
          onClick={logoutUser}
          className="inline-flex items-center gap-1 text-xs font-extrabold text-[#afafaf] hover:text-[#4b4b4b] cursor-pointer"
        >
          <LogOut size={14} />
          Switch Account
        </button>
      </div>

      <motion.div
        initial={reducedMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="flex-1 flex flex-col justify-center py-4 space-y-5"
      >
        {/* Peeko holding a friendly name card */}
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="relative flex flex-col items-center">
            <Peeko expression="happy" size={118} />
            <div className="-mt-3 bg-[#ddf4ff] border-2 border-[#84d8ff] rounded-2xl px-4 py-1.5 shadow-sm">
              <span className="text-xs font-black text-[#1899d6] tracking-wide">
                {trimmed || 'Your Explorer Badge'}
              </span>
            </div>
          </div>

          <div className="space-y-1 max-w-[320px]">
            <h1 className="text-[26px] font-black text-[#4b4b4b] tracking-tight leading-tight">
              WHAT SHOULD WE CALL YOU?
            </h1>
            <p className="text-sm font-bold text-[#777777]">
              Every great explorer needs a name!
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveName} className="space-y-3" noValidate>
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="player-name-input"
                className="block text-xs font-black text-[#4b4b4b] uppercase tracking-wider"
              >
                Your Player Name
              </label>
              <span
                className={[
                  'text-xs font-black',
                  trimmed.length > 16 ? 'text-[#ff4b4b]' : 'text-[#afafaf]',
                ].join(' ')}
              >
                {trimmed.length}/16
              </span>
            </div>

            <input
              id="player-name-input"
              type="text"
              value={rawName}
              onChange={(e) => {
                setRawName(e.target.value);
                setError(null);
              }}
              maxLength={20}
              placeholder="Enter your gaming name"
              className="w-full rounded-2xl border-2 border-[#e5e5e5] focus:border-[#58cc02] focus:outline-none px-4 py-3.5 text-base font-extrabold text-[#4b4b4b] bg-[#f8fafc]"
            />

            <p className="text-[11px] font-bold text-[#afafaf] mt-1.5">
              3–16 characters · Letters, numbers, and underscores only
            </p>

            {availability.status !== 'idle' && (
              <div className="mt-2 space-y-2">
                <div
                  className={[
                    'flex items-center gap-1.5 text-xs font-extrabold',
                    availability.status === 'available'
                      ? 'text-[#58a700]'
                      : availability.status === 'checking'
                        ? 'text-[#1899d6]'
                        : 'text-[#ff4b4b]',
                  ].join(' ')}
                >
                  {availability.status === 'available' && (
                    <CheckCircle2 size={15} className="shrink-0" />
                  )}
                  {availability.status === 'unavailable' && (
                    <AlertCircle size={15} className="shrink-0" />
                  )}
                  <span>{availability.message}</span>
                </div>

                {availability.status === 'unavailable' &&
                  availability.suggestions &&
                  availability.suggestions.length > 0 && (
                    <div className="bg-[#f8fafc] border-2 border-[#e5e5e5] rounded-2xl p-2.5 space-y-1.5">
                      <div className="text-[11px] font-black text-[#777777] uppercase tracking-wider">
                        Available usernames for you:
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {availability.suggestions.slice(0, 3).map((suggestion) => (
                          <button
                            key={suggestion}
                            type="button"
                            onClick={() => {
                              setRawName(suggestion);
                              setError(null);
                            }}
                            className="bg-[#e9fad8] hover:bg-[#d7f5ba] border-2 border-[#c7ee9e] text-[#58a700] text-xs font-black px-3 py-1 rounded-full cursor-pointer transition-colors"
                          >
                            {suggestion}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
              </div>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="bg-[#ffe8e8] border-2 border-[#ffb8b8] rounded-2xl px-3.5 py-2.5 flex items-start gap-2 text-xs font-extrabold text-[#d92b2b]"
            >
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="pt-2">
            <ChunkyButton
              type="submit"
              variant="green"
              size="lg"
              fullWidth
              disabled={busy || availability.status === 'unavailable'}
            >
              {busy ? 'Saving Name…' : "LET'S GO!"}
            </ChunkyButton>
          </div>
        </form>
      </motion.div>

      <div className="text-center text-[11px] font-bold text-[#afafaf]">
        Signed in as {state.auth?.email}
      </div>
    </div>
  );
};
