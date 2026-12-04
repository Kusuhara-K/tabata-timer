export const PREPARE_SECONDS = 5;

export function displaySeconds(milliseconds) {
  return Math.ceil(Math.max(0, milliseconds) / 1000);
}

export function totalSeconds({ workSeconds, restSeconds, rounds, sets, setRestSeconds }) {
  return PREPARE_SECONDS + sets * (rounds * workSeconds + (rounds - 1) * restSeconds)
    + (sets - 1) * setRestSeconds;
}

export function buildTimeline({ workSeconds, restSeconds, rounds, sets, setRestSeconds }) {
  const segments = [];
  const add = (type, seconds, set, round) => {
    if (seconds > 0) segments.push({ type, durationMs: seconds * 1000, set, round });
  };

  add('prepare', PREPARE_SECONDS, 1, 1);
  for (let set = 1; set <= sets; set++) {
    for (let round = 1; round <= rounds; round++) {
      add('work', workSeconds, set, round);
      if (round < rounds) add('rest', restSeconds, set, round);
    }
    if (set < sets) add('setRest', setRestSeconds, set, rounds);
  }

  return segments;
}

export class TrainingTimer {
  #now;
  #status = 'idle';
  #segments = [];
  #followingMs = [];
  #index = 0;
  #endAt = 0;
  #pausedMs = 0;

  constructor(now = () => performance.now()) {
    this.#now = now;
  }

  start(settings) {
    this.#segments = buildTimeline(settings);
    this.#followingMs = new Array(this.#segments.length);
    let sum = 0;
    for (let index = this.#segments.length - 1; index >= 0; index--) {
      this.#followingMs[index] = sum;
      sum += this.#segments[index].durationMs;
    }

    const now = this.#now();
    this.#status = 'running';
    this.#index = 0;
    this.#endAt = now + this.#segments[0].durationMs;
    this.#pausedMs = 0;
    return this.#snapshot(now);
  }

  update() {
    const now = this.#now();
    this.#advanceTo(now);
    return this.#snapshot(now);
  }

  pause() {
    const now = this.#now();
    this.#advanceTo(now);
    if (this.#status === 'running') {
      this.#pausedMs = this.#endAt - now;
      this.#status = 'paused';
    }
    return this.#snapshot(now);
  }

  resume() {
    const now = this.#now();
    if (this.#status === 'paused') {
      this.#endAt = now + this.#pausedMs;
      this.#status = 'running';
    }
    return this.#snapshot(now);
  }

  skip() {
    const now = this.#now();
    this.#advanceTo(now);
    const active = this.#status === 'running' || this.#status === 'paused';
    if (!active || this.#segments[this.#index].type === 'prepare') return this.#snapshot(now);

    if (this.#index === this.#segments.length - 1) {
      this.#finish();
    } else {
      const duration = this.#segments[++this.#index].durationMs;
      this.#endAt = now + duration;
      this.#pausedMs = duration;
    }
    return this.#snapshot(now);
  }

  stop() {
    this.#status = 'idle';
    this.#segments = [];
    this.#followingMs = [];
    this.#index = 0;
    this.#endAt = 0;
    this.#pausedMs = 0;
    return this.#snapshot(this.#now());
  }

  #advanceTo(now) {
    if (this.#status !== 'running') return;

    while (now >= this.#endAt) {
      if (this.#index === this.#segments.length - 1) {
        this.#finish();
        return;
      }

      this.#index++;
      this.#endAt += this.#segments[this.#index].durationMs;
    }
  }

  #finish() {
    this.#status = 'finished';
    this.#endAt = 0;
    this.#pausedMs = 0;
  }

  #snapshot(now) {
    let remainingMs = 0;
    if (this.#status === 'running') remainingMs = this.#endAt - now;
    if (this.#status === 'paused') remainingMs = this.#pausedMs;

    return {
      status: this.#status,
      index: this.#index,
      segment: this.#segments[this.#index] ?? null,
      next: this.#segments[this.#index + 1] ?? null,
      remainingMs,
      totalRemainingMs: remainingMs + (this.#followingMs[this.#index] ?? 0),
    };
  }
}
