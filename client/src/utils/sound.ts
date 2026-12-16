export type SoundEffect =
  | 'click'
  | 'start'
  | 'scan'
  | 'tag'
  | 'cloak'
  | 'warning'
  | 'victory'
  | 'defeat'
  | 'gem'
  | 'levelup'
  | 'achievement';

class SoundManager {
  private ctx: AudioContext | null = null;
  public soundEnabled = true;
  public hapticsEnabled = true;

  private ensureContext(): AudioContext | null {
    if (!this.soundEnabled) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public vibrate(pattern: number | number[]) {
    if (!this.hapticsEnabled) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignore on unsupported platforms
      }
    }
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    delay = 0,
    gainVal = 0.09
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(gainVal, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  public play(effect: SoundEffect) {
    switch (effect) {
      case 'click':
        this.tone(540, 0.055, 'triangle', 0, 0.07);
        this.vibrate(10);
        break;
      case 'start':
        this.tone(440, 0.1, 'triangle', 0, 0.09);
        this.tone(554, 0.1, 'triangle', 0.09, 0.09);
        this.tone(659, 0.18, 'triangle', 0.18, 0.1);
        this.vibrate([20, 30, 30]);
        break;
      case 'scan':
        this.tone(780, 0.12, 'sine', 0, 0.08);
        this.tone(1040, 0.22, 'sine', 0.11, 0.07);
        this.vibrate(25);
        break;
      case 'tag':
        this.tone(523, 0.09, 'square', 0, 0.06);
        this.tone(659, 0.09, 'square', 0.08, 0.06);
        this.tone(784, 0.2, 'triangle', 0.16, 0.1);
        this.vibrate([30, 20, 50]);
        break;
      case 'cloak':
        this.tone(620, 0.14, 'sine', 0, 0.07);
        this.tone(420, 0.18, 'sine', 0.08, 0.07);
        this.vibrate(20);
        break;
      case 'warning':
        this.tone(330, 0.12, 'sawtooth', 0, 0.05);
        this.tone(290, 0.16, 'sawtooth', 0.14, 0.05);
        this.vibrate([35, 35, 35]);
        break;
      case 'gem':
        this.tone(880, 0.08, 'sine', 0, 0.08);
        this.tone(1174, 0.15, 'sine', 0.07, 0.08);
        this.vibrate(15);
        break;
      case 'victory':
        this.tone(523, 0.11, 'triangle', 0, 0.09);
        this.tone(659, 0.11, 'triangle', 0.1, 0.09);
        this.tone(784, 0.11, 'triangle', 0.2, 0.09);
        this.tone(1046, 0.28, 'triangle', 0.3, 0.11);
        this.vibrate([30, 30, 30, 80]);
        break;
      case 'defeat':
        this.tone(392, 0.16, 'triangle', 0, 0.08);
        this.tone(349, 0.16, 'triangle', 0.16, 0.08);
        this.tone(311, 0.28, 'triangle', 0.32, 0.08);
        this.vibrate([40, 40]);
        break;
      case 'levelup':
        this.tone(523, 0.1, 'triangle', 0, 0.1);
        this.tone(659, 0.1, 'triangle', 0.09, 0.1);
        this.tone(784, 0.1, 'triangle', 0.18, 0.1);
        this.tone(1046, 0.14, 'triangle', 0.27, 0.11);
        this.tone(1318, 0.32, 'triangle', 0.39, 0.12);
        this.vibrate([25, 30, 25, 30, 75]);
        break;
      case 'achievement':
        this.tone(659, 0.09, 'sine', 0, 0.09);
        this.tone(880, 0.1, 'sine', 0.09, 0.09);
        this.tone(1174, 0.22, 'sine', 0.18, 0.1);
        this.vibrate([20, 25, 45]);
        break;
    }
  }
}

export const soundManager = new SoundManager();
