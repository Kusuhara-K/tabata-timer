import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_SETTINGS, parseSetting, SETTING_FIELDS, validateSettings } from '../storage.js';
import { buildTimeline, totalSeconds } from '../timer.js';

function checkTimeline(overrides, expectedSeconds, expectedTypes) {
  const settings = { ...DEFAULT_SETTINGS, ...overrides };
  const segments = buildTimeline(settings);
  assert.deepEqual(segments.map(({ type }) => type), expectedTypes);
  assert.equal(totalSeconds(settings), expectedSeconds);
  assert.equal(segments.reduce((sum, { durationMs }) => sum + durationMs, 0), expectedSeconds * 1000);
  return segments;
}

test('initial settings make 5 seconds of preparation, 8 workouts and 7 rests', () => {
  checkTimeline({}, 235, ['prepare', ...Array(7).fill(['work', 'rest']).flat(), 'work']);
});

test('3 rounds and 2 sets make 225 seconds with a single set break', () => {
  const set = ['work', 'rest', 'work', 'rest', 'work'];
  const segments = checkTimeline({ rounds: 3, sets: 2 }, 225, ['prepare', ...set, 'setRest', ...set]);
  assert.deepEqual(segments[6], { type: 'setRest', durationMs: 60000, set: 1, round: 3 });
  assert.deepEqual(segments[7], { type: 'work', durationMs: 20000, set: 2, round: 1 });
  assert.deepEqual(segments[2], { type: 'rest', durationMs: 10000, set: 1, round: 1 });
});

test('one round and one set produce only preparation and work', () => {
  checkTimeline({ rounds: 1 }, 25, ['prepare', 'work']);
});

test('zero-second breaks are omitted and there is no second preparation', () => {
  checkTimeline({ rounds: 2, sets: 2, restSeconds: 0, setRestSeconds: 0 }, 85,
    ['prepare', 'work', 'work', 'work', 'work']);
});

test('all supported ranges are inclusive and only accept whole numbers', () => {
  for (const [field, { min, max }] of Object.entries(SETTING_FIELDS)) {
    assert.equal(parseSetting(field, String(min)), min);
    assert.equal(parseSetting(field, max), max);
    for (const value of [min - 1, max + 1, 1.5, '1.5', '', ' ', '2e1', NaN, false, null]) {
      assert.equal(parseSetting(field, value), null, `${field}: ${value}`);
    }
  }
  assert.equal(validateSettings(DEFAULT_SETTINGS), true);
  assert.equal(validateSettings({ ...DEFAULT_SETTINGS, rounds: 0 }), false);
  assert.equal(validateSettings({}), false);
  assert.equal(validateSettings(null), false);
});
