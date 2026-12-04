import assert from 'node:assert/strict';
import test from 'node:test';
import { TimerAudio } from '../audio.js';
import { DEFAULT_SETTINGS, STORAGE_KEY, loadSettings, saveSettings } from '../storage.js';

function makeAudioHarness() {
  const notes = [];
  const context = {
    state: 'running',
    currentTime: 0,
    destination: {},
    createOscillator() {
      return {
        frequency: {},
        connect() {},
        disconnect() {},
        start(at) {
          this.note = { frequency: this.frequency.value, at, cancelled: false };
          notes.push(this.note);
        },
        stop(end) {
          if (end === undefined) this.note.cancelled = true;
          else this.note.end = end;
        },
      };
    },
    createGain() {
      return { connect() {}, disconnect() {}, gain: { setValueAtTime() {}, linearRampToValueAtTime() {} } };
    },
  };

  const audio = new TimerAudio(() => context);
  audio.unlock();
  const update = (at, index, type, remainingMs, status = 'running') => {
    context.currentTime = at;
    audio.update({ status, index, segment: { type }, remainingMs });
  };
  return { audio, update, notes };
}

test('countdown is emitted once per second and does not replay after pause or mute', () => {
  const { audio, update, notes } = makeAudioHarness();
  update(1, 0, 'prepare', 4000);
  update(2, 0, 'prepare', 3000);
  update(2.05, 0, 'prepare', 2950);
  update(2.1, 0, 'prepare', 2900, 'paused');
  assert.equal(notes[0].cancelled, true);
  update(5, 0, 'prepare', 2900);
  update(5.9, 0, 'prepare', 2000);
  audio.setMuted(true);
  assert.equal(notes[1].cancelled, true);
  update(6, 0, 'prepare', 1900);
  audio.setMuted(false);
  update(6.9, 0, 'prepare', 1000);
  assert.deepEqual(notes.map(({ at }) => at), [2, 5.9, 6.9]);
});

test('a short interval plays its change and countdown sounds in sequence', () => {
  const { update, notes } = makeAudioHarness();
  update(5, 1, 'work', 1000);
  assert.deepEqual(notes.map(({ frequency }) => frequency), [1046, 760]);
  assert.ok(notes[0].end < notes[1].at);
  assert.ok(notes[1].end < 6);
});

test('a late update only signals the current segment, then plays completion once', () => {
  const { update, notes } = makeAudioHarness();
  update(8, 8, 'setRest', 2000);
  update(8.1, 8, 'setRest', 1900);
  assert.deepEqual(notes.map(({ frequency }) => frequency), [523, 440, 760]);
  update(10, 10, 'work', 0, 'finished');
  update(10.1, 10, 'work', 0, 'finished');
  assert.deepEqual(notes.slice(3).map(({ frequency }) => frequency), [659, 784, 1046]);
  update(10.2, 0, 'work', 0, 'idle');
  assert.ok(notes.slice(3).every(({ cancelled }) => cancelled));
});

test('rest has its own cue and a skipped countdown second is not replayed', () => {
  const { update, notes } = makeAudioHarness();
  update(5, 2, 'rest', 4000);
  update(8, 2, 'rest', 1000);
  assert.deepEqual(notes.map(({ frequency }) => frequency), [392, 760]);
});

test('settings and mute round-trip using the versioned key', () => {
  const data = new Map();
  const storage = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  const saved = { ...DEFAULT_SETTINGS, rounds: 3, muted: true };
  assert.deepEqual(loadSettings(storage), DEFAULT_SETTINGS);
  saveSettings({ ...saved, status: 'running' }, storage);
  assert.deepEqual(JSON.parse(data.get(STORAGE_KEY)), saved);
  assert.deepEqual(loadSettings(storage), saved);
});

test('broken JSON, invalid fields and denied storage use the defaults', () => {
  for (const record of ['{broken', 'null', '[]', JSON.stringify({ ...DEFAULT_SETTINGS, sets: '2' }),
    JSON.stringify({ ...DEFAULT_SETTINGS, workSeconds: -1 }), JSON.stringify({ ...DEFAULT_SETTINGS, muted: 1 })]) {
    assert.deepEqual(loadSettings({ getItem: () => record }), DEFAULT_SETTINGS);
  }

  const denied = () => { throw new Error('blocked'); };
  const storage = { getItem: denied, setItem: denied };
  assert.deepEqual(loadSettings(storage), DEFAULT_SETTINGS);
  assert.doesNotThrow(() => saveSettings(DEFAULT_SETTINGS, storage));
});
