import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, Eye, EyeOff, AlertCircle } from 'lucide-react';
import { Peeko } from '../components/Peeko';
import { ChunkyButton } from '../components/ui/ChunkyButton';
import { StarIcon } from '../components/icons/GameIcons';
import { useGame } from '../context/GameContext';

type AuthView = 'welcome' | 'register' | 'login';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function evaluatePasswordStrength(password: string): {
  score: number;
  label: string;
  color: string;
} {
  if (!password) return { score: 0, label: '', color: '#e5e5e5' };
  let score = 0;
  if (password.length >= 6) score += 1;
  if (password.length >= 10) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/[0-9]/.test(password) || /[^A-Za-z0-9]/.test(password)) score += 1;

  if (score <= 1) return { score: 1, label: 'Weak', color: '#ff4b4b' };
  if (score === 2) return { score: 2, label: 'Fair', color: '#ff9600' };
  if (score === 3) return { score: 3, label: 'Good', color: '#1cb0f6' };
  return { score: 4, label: 'Strong', color: '#58cc02' };
}

export const AuthFlowScreen: React.FC = () => {
  const reducedMotion = useReducedMotion();
  const { loginUser, registerUser, showToast } = useGame();

  const [view, setView] = useState<AuthView>('welcome');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forgotInfoOpen, setForgotInfoOpen] = useState(false);

  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);

  const switchView = (next: AuthView) => {
    setError(null);
    setForgotInfoOpen(false);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirm(false);
    setView(next);
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (!/[A-Za-z]/.test(password) || !/[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?`~]/.test(password)) {
      setError('Password must include letters and at least one number or symbol.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      await registerUser(cleanEmail, password);
      showToast('Account created! Choose your player name.', 'green');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not create account. Please try again.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setBusy(true);
    try {
      const { profileCompleted } = await loginUser(cleanEmail, password);
      showToast(
        profileCompleted
          ? 'Welcome back!'
          : 'Signed in! Finish choosing your player name.',
        'green'
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to sign in. Check your credentials.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="phone-shell bg-white px-5 pt-5 pb-8 justify-between safe-top safe-bottom">
      <AnimatePresence mode="wait">
        {view === 'welcome' && (
          <motion.div
            key="welcome"
            initial={reducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? undefined : { opacity: 0, y: -12 }}
            transition={{ duration: 0.22 }}
            className="flex-1 flex flex-col justify-between"
          >
            <div className="flex-1 flex flex-col items-center justify-center text-center space-y-5 py-4">
              {/* Friendly Speech Bubble */}
              <div className="relative bg-[#ddf4ff] border-2 border-[#84d8ff] rounded-2xl px-4 py-2.5 max-w-[290px]">
                <p className="text-sm font-extrabold text-[#1899d6]">
                  &ldquo;Your next adventure starts here.&rdquo;
                </p>
                <div className="w-3.5 h-3.5 bg-[#ddf4ff] border-r-2 border-b-2 border-[#84d8ff] rotate-45 absolute -bottom-2 left-1/2 -translate-x-1/2" />
              </div>

              <Peeko expression="waving" size={148} />

              <div className="space-y-2.5 max-w-[340px]">
                <span className="inline-flex items-center gap-1.5 bg-[#e9fad8] text-[#58a700] text-xs font-black uppercase tracking-widest px-3 py-1 rounded-full">
                  <StarIcon size={13} color="#58cc02" />
                  SneakOut
                </span>
                <h1 className="text-[28px] leading-[1.12] font-black text-[#4b4b4b] tracking-tight">
                  WELCOME TO SNEAKOUT!
                </h1>
                <p className="text-[15px] font-bold text-[#777777] leading-relaxed">
                  Ready to hide, seek, and become a legend?
                </p>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <ChunkyButton
                variant="green"
                size="lg"
                fullWidth
                onClick={() => switchView('register')}
              >
                CREATE ACCOUNT
              </ChunkyButton>
              <ChunkyButton
                variant="white"
                size="lg"
                fullWidth
                onClick={() => switchView('login')}
              >
                LOGIN
              </ChunkyButton>
            </div>
          </motion.div>
        )}

        {view === 'register' && (
          <motion.div
            key="register"
            initial={reducedMotion ? false : { opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reducedMotion ? undefined : { opacity: 0, x: -20 }}
            transition={{ duration: 0.22 }}
            className="flex-1 flex flex-col justify-between"
          >
            <div>
              <button
                type="button"
                onClick={() => switchView('welcome')}
                aria-label="Back to welcome"
                className="w-10 h-10 rounded-2xl bg-[#f3f5f7] border-2 border-[#e5e5e5] flex items-center justify-center text-[#4b4b4b] cursor-pointer"
              >
                <ArrowLeft size={18} strokeWidth={2.8} />
              </button>

              <div className="flex flex-col items-center text-center mt-3 space-y-2">
                <Peeko expression="peeking" size={88} />
                <h1 className="text-[24px] font-black text-[#4b4b4b] tracking-tight leading-tight">
                  JOIN THE SNEAKOUT SQUAD!
                </h1>
                <p className="text-sm font-bold text-[#777777]">
                  Create your account and start your adventure.
                </p>
              </div>

              <form onSubmit={handleRegister} className="mt-5 space-y-3.5" noValidate>
                <div>
                  <label
                    htmlFor="reg-email"
                    className="block text-xs font-black text-[#4b4b4b] uppercase tracking-wider mb-1.5"
                  >
                    Email Address
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="explorer@example.com"
                    className="w-full rounded-2xl border-2 border-[#e5e5e5] focus:border-[#1cb0f6] focus:outline-none px-3.5 py-3 text-sm font-bold text-[#4b4b4b] bg-[#f8fafc]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="reg-password"
                    className="block text-xs font-black text-[#4b4b4b] uppercase tracking-wider mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="reg-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="8+ chars with a number or symbol"
                      className="w-full rounded-2xl border-2 border-[#e5e5e5] focus:border-[#1cb0f6] focus:outline-none pl-3.5 pr-11 py-3 text-sm font-bold text-[#4b4b4b] bg-[#f8fafc]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#afafaf] hover:text-[#4b4b4b] p-1 cursor-pointer"
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>

                  {/* Password Strength Meter */}
                  {password.length > 0 && (
                    <div className="mt-2 space-y-1">
                      <div className="grid grid-cols-4 gap-1.5">
                        {[1, 2, 3, 4].map((bar) => (
                          <div
                            key={bar}
                            className="h-1.5 rounded-full transition-colors"
                            style={{
                              backgroundColor:
                                strength.score >= bar ? strength.color : '#e5e5e5',
                            }}
                          />
                        ))}
                      </div>
                      <div
                        className="text-[11px] font-black text-right"
                        style={{ color: strength.color }}
                      >
                        {strength.label}
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="reg-confirm"
                    className="block text-xs font-black text-[#4b4b4b] uppercase tracking-wider mb-1.5"
                  >
                    Confirm Password
                  </label>
                  <div className="relative">
                    <input
                      id="reg-confirm"
                      type={showConfirm ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your password"
                      className="w-full rounded-2xl border-2 border-[#e5e5e5] focus:border-[#1cb0f6] focus:outline-none pl-3.5 pr-11 py-3 text-sm font-bold text-[#4b4b4b] bg-[#f8fafc]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((s) => !s)}
                      aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#afafaf] hover:text-[#4b4b4b] p-1 cursor-pointer"
                    >
                      {showConfirm ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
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

                <div className="pt-1">
                  <ChunkyButton
                    type="submit"
                    variant="green"
                    size="lg"
                    fullWidth
                    disabled={busy}
                  >
                    {busy ? 'Creating Account…' : 'CREATE ACCOUNT'}
                  </ChunkyButton>
                </div>
              </form>
            </div>

            <div className="text-center pt-4">
              <button
                type="button"
                onClick={() => switchView('login')}
                className="text-sm font-extrabold text-[#1899d6] hover:underline cursor-pointer"
              >
                Already have an account? Login
              </button>
            </div>
          </motion.div>
        )}

        {view === 'login' && (
          <motion.div
            key="login"
            initial={reducedMotion ? false : { opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reducedMotion ? undefined : { opacity: 0, x: -20 }}
            transition={{ duration: 0.22 }}
            className="flex-1 flex flex-col justify-between"
          >
            <div>
              <button
                type="button"
                onClick={() => switchView('welcome')}
                aria-label="Back to welcome"
                className="w-10 h-10 rounded-2xl bg-[#f3f5f7] border-2 border-[#e5e5e5] flex items-center justify-center text-[#4b4b4b] cursor-pointer"
              >
                <ArrowLeft size={18} strokeWidth={2.8} />
              </button>

              <div className="flex flex-col items-center text-center mt-3 space-y-2">
                <Peeko expression="happy" size={92} />
                <h1 className="text-[24px] font-black text-[#4b4b4b] tracking-tight leading-tight">
                  WELCOME BACK, EXPLORER!
                </h1>
                <p className="text-sm font-bold text-[#777777]">
                  Peeko missed you. Ready for another round?
                </p>
              </div>

              <form onSubmit={handleLogin} className="mt-5 space-y-3.5" noValidate>
                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-xs font-black text-[#4b4b4b] uppercase tracking-wider mb-1.5"
                  >
                    Email Address
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="explorer@example.com"
                    className="w-full rounded-2xl border-2 border-[#e5e5e5] focus:border-[#1cb0f6] focus:outline-none px-3.5 py-3 text-sm font-bold text-[#4b4b4b] bg-[#f8fafc]"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="login-password"
                      className="block text-xs font-black text-[#4b4b4b] uppercase tracking-wider"
                    >
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => setForgotInfoOpen((v) => !v)}
                      className="text-xs font-extrabold text-[#1899d6] hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full rounded-2xl border-2 border-[#e5e5e5] focus:border-[#1cb0f6] focus:outline-none pl-3.5 pr-11 py-3 text-sm font-bold text-[#4b4b4b] bg-[#f8fafc]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#afafaf] hover:text-[#4b4b4b] p-1 cursor-pointer"
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>

                {forgotInfoOpen && (
                  <div className="bg-[#ddf4ff] border-2 border-[#9ee0ff] rounded-2xl px-3.5 py-2.5 text-xs font-bold text-[#1899d6]">
                    Passwords are encrypted with bcrypt. If you lost access, please
                    create a new explorer account or contact your squad admin.
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="bg-[#ffe8e8] border-2 border-[#ffb8b8] rounded-2xl px-3.5 py-2.5 flex items-start gap-2 text-xs font-extrabold text-[#d92b2b]"
                  >
                    <AlertCircle size={16} className="shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="pt-1">
                  <ChunkyButton
                    type="submit"
                    variant="green"
                    size="lg"
                    fullWidth
                    disabled={busy}
                  >
                    {busy ? 'Signing In…' : "LET'S PLAY"}
                  </ChunkyButton>
                </div>
              </form>
            </div>

            <div className="text-center pt-4">
              <button
                type="button"
                onClick={() => switchView('register')}
                className="text-sm font-extrabold text-[#1899d6] hover:underline cursor-pointer"
              >
                New to SneakOut? Create an account.
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
