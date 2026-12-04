import { displaySeconds } from './timer.js';

const SHORT_COUNTDOWN = { frequency: 760, duration: 0.075 };
const CUES = {
  work: [{ frequency: 1046, duration: 0.3 }],
  rest: [{ frequency: 392, duration: 0.3 }],
  setRest: [{ frequency: 523, duration: 0.08 }, { frequency: 440, duration: 0.28 }],
  complete: [
    { frequency: 659, duration: 0.09 },
    { frequency: 784, duration: 0.09 },
    { frequency: 1046, duration: 0.4 },
  ],
};

function createAudioContext() {
  const AudioContext = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (!AudioContext) return null;

  try {
    const session = globalThis.navigator?.audioSession;
    if (session) session.type = 'ambient';
  } catch {
    // Continue with the browser's audio policy when ambient mode is unavailable.
  }

  return new AudioContext();
}

export class TimerAudio {
  #createContext;
  #context;
  #muted = false;
  #scheduled = new Map();
  #busyUntil = 0;
  #index = -1;
  #lastSecond = null;
  #finished = false;

  constructor(makeContext = createAudioContext) {
    this.#createContext = makeContext;
  }

  unlock() {
    if (this.#muted) return;

    try {
      this.#context ??= this.#createContext();
      if (this.#context && this.#context.state !== 'running') {
        void this.#context.resume().catch(() => {});
      }
    } catch {
      // The timer remains usable if audio initialization is denied.
    }
  }

  setMuted(muted) {
    this.#muted = muted;
    if (muted) this.cancel();
  }

  cancel() {
    for (const [oscillator, gain] of this.#scheduled) {
      gain.disconnect();
      oscillator.stop();
    }
    this.#scheduled.clear();
    this.#busyUntil = 0;
  }

  reset() {
    this.cancel();
    this.#index = -1;
    this.#lastSecond = null;
    this.#finished = false;
  }

  update({ status, index, segment, remainingMs }, audible = true) {
    if (status === 'idle') {
      this.reset();
      return;
    }
    if (status === 'paused') {
      this.cancel();
      return;
    }
    if (status === 'finished') {
      if (!this.#finished) {
        this.cancel();
        this.#finished = true;
        if (audible) this.#play(CUES.complete);
      }
      return;
    }

    const cues = [];
    if (index !== this.#index) {
      this.cancel();
      this.#index = index;
      this.#lastSecond = null;
      cues.push(...(CUES[segment.type] ?? []));
    }

    const second = displaySeconds(remainingMs);
    if (second >= 1 && second <= 3 && second !== this.#lastSecond) {
      cues.push(SHORT_COUNTDOWN);
      this.#lastSecond = second;
    }
    if (audible && cues.length > 0) this.#play(cues, remainingMs / 1000);
  }

  #play(tones, secondsAvailable = Infinity) {
    const context = this.#context;
    if (this.#muted || context?.state !== 'running') return;

    const now = context.currentTime;
    const deadline = now + secondsAvailable;
    let start = Math.max(now, this.#busyUntil);

    for (const { frequency, duration } of tones) {
      const end = Math.min(start + duration, deadline);
      if (end - start < 0.03) break;

      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = frequency;
      oscillator.connect(gain);
      gain.connect(context.destination);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.17, start + 0.012);
      gain.gain.linearRampToValueAtTime(0, end);
      oscillator.onended = () => {
        oscillator.disconnect();
        gain.disconnect();
        this.#scheduled.delete(oscillator);
      };
      this.#scheduled.set(oscillator, gain);
      oscillator.start(start);
      oscillator.stop(end);

      start = end + 0.055;
      this.#busyUntil = start;
    }
  }
}
