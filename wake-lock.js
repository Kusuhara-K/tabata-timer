export class ScreenAwake {
  #request;
  #isVisible;
  #active = false;
  #pending = false;
  #lock = null;

  constructor(
    request = () => navigator.wakeLock?.request('screen'),
    isVisible = () => document.visibilityState === 'visible',
  ) {
    this.#request = request;
    this.#isVisible = isVisible;
  }

  setActive(active) {
    this.#active = active;
    return this.refresh();
  }

  async refresh() {
    if (!this.#shouldHold()) {
      const lock = this.#lock;
      this.#lock = null;
      if (lock) await this.#release(lock);
      return;
    }
    if (this.#pending || (this.#lock && !this.#lock.released)) return;

    this.#pending = true;
    try {
      const lock = await this.#request();
      if (!lock || lock.released) return;
      if (!this.#shouldHold()) {
        void this.#release(lock);
        return;
      }

      this.#lock = lock;
      lock.addEventListener('release', () => {
        if (this.#lock === lock) this.#lock = null;
      }, { once: true });
    } catch {
      // A denied lock does not interrupt training.
    } finally {
      this.#pending = false;
    }
  }

  #shouldHold() {
    return this.#active && this.#isVisible();
  }

  async #release(lock) {
    try {
      await lock.release();
    } catch {
      // The operating system may have already released it.
    }
  }
}
