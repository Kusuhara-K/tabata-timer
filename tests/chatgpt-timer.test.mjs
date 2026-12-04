import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_SETTINGS } from '../storage.js';
import { TrainingTimer } from '../timer.js';

function setup(settings = {}) {
  let now = 0;
  const timer = new TrainingTimer(() => now);
  const initial = timer.start({ ...DEFAULT_SETTINGS, ...settings });
  return { timer, initial, at: (time) => { now = time; return timer.update(); } };
}

test('starts in preparation with the entire session remaining', () => {
  const { initial, at } = setup();
  assert.deepEqual([initial.status, initial.segment.type, initial.remainingMs, initial.totalRemainingMs],
    ['running', 'prepare', 5000, 235000]);
  assert.equal(at(4999).remainingMs, 1);
  assert.equal(at(5000).segment.type, 'work');
  assert.equal(at(5000).remainingMs, 20000);
});

test('late updates cross all elapsed segments without moving their deadlines', () => {
  const { at } = setup({ rounds: 3, sets: 2 });
  const late = at(36500);
  assert.deepEqual([late.index, late.segment.type, late.segment.round, late.remainingMs, late.totalRemainingMs],
    [3, 'work', 2, 18500, 188500]);
  assert.equal(at(55000).segment.type, 'rest');
  assert.equal(at(85000).segment.type, 'setRest');
  assert.equal(at(145000).segment.set, 2);
  assert.equal(at(225500).status, 'finished');
  assert.equal(at(225500).totalRemainingMs, 0);
});

test('pausing keeps fractional seconds and resume sets a new deadline', () => {
  const { timer, at } = setup();
  at(1250);
  const paused = timer.pause();
  assert.equal(paused.status, 'paused');
  assert.equal(at(28000).remainingMs, 3750);
  assert.equal(at(28000).totalRemainingMs, 233750);
  assert.equal(timer.resume().remainingMs, 3750);
  assert.equal(at(31749).remainingMs, 1);
  assert.equal(at(31750).segment.type, 'work');
});

test('skipping while running discards the current remainder', () => {
  const { timer, at } = setup();
  assert.equal(timer.skip().segment.type, 'prepare');
  const work = at(12500);
  const rest = timer.skip();
  assert.deepEqual([rest.status, rest.segment.type, rest.remainingMs, rest.totalRemainingMs],
    ['running', 'rest', 10000, work.totalRemainingMs - work.remainingMs]);
  assert.equal(at(22499).remainingMs, 1);
  assert.equal(at(22500).segment.type, 'work');
});

test('skipping while paused stays paused, including across a set break', () => {
  const { timer, at } = setup({ rounds: 1, sets: 2 });
  at(6000);
  timer.pause();
  assert.equal(timer.skip().segment.type, 'setRest');
  assert.equal(at(52000).remainingMs, 60000);
  const finalWork = timer.skip();
  assert.deepEqual([finalWork.status, finalWork.segment.set, finalWork.remainingMs], ['paused', 2, 20000]);
  assert.equal(timer.skip().status, 'finished');
  assert.equal(timer.skip().remainingMs, 0);
});

test('stopping clears the session and a subsequent start uses current settings', () => {
  const { timer, at } = setup();
  at(25000);
  assert.equal(timer.stop().status, 'idle');
  const idle = at(80000);
  assert.equal(idle.segment, null);
  assert.equal(idle.totalRemainingMs, 0);
  const fresh = timer.start({ ...DEFAULT_SETTINGS, rounds: 1 });
  assert.deepEqual([fresh.index, fresh.remainingMs, fresh.totalRemainingMs], [0, 5000, 25000]);
  assert.equal(at(105000).status, 'finished');
});
