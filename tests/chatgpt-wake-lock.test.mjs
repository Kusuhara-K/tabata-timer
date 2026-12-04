import assert from 'node:assert/strict';
import test from 'node:test';
import { ScreenAwake } from '../wake-lock.js';

class FakeScreenLock extends EventTarget {
  released = false;

  async release() {
    this.released = true;
    this.dispatchEvent(new Event('release'));
  }
}

test('a visible active screen keeps one lock, releases it when hidden, and reacquires on return', async () => {
  const locks = [];
  let visible = true;
  const awake = new ScreenAwake(() => {
    const lock = new FakeScreenLock();
    locks.push(lock);
    return Promise.resolve(lock);
  }, () => visible);

  await awake.setActive(true);
  await awake.refresh();
  assert.equal(locks.length, 1);
  assert.equal(locks[0].released, false);

  visible = false;
  await awake.refresh();
  assert.equal(locks[0].released, true);
  visible = true;
  await awake.refresh();
  assert.equal(locks.length, 2);
  assert.equal(locks[1].released, false);

  await awake.setActive(false);
  assert.equal(locks[1].released, true);
});

test('a request resolved after leaving the timer releases its lock', async () => {
  const lock = new FakeScreenLock();
  let grant;
  const awake = new ScreenAwake(() => new Promise((resolve) => { grant = resolve; }), () => true);

  const acquiring = awake.setActive(true);
  await awake.setActive(false);
  grant(lock);
  await acquiring;
  assert.equal(lock.released, true);
});

test('a visible screen can reacquire while a stale lock is still releasing', async () => {
  let visible = true;
  let finishRelease;
  const staleLock = new FakeScreenLock();
  staleLock.release = () => new Promise((resolve) => { finishRelease = resolve; });
  const freshLock = new FakeScreenLock();
  let grantInitialLock;
  const initialRequest = new Promise((resolve) => { grantInitialLock = resolve; });
  let count = 0;
  const awake = new ScreenAwake(() => ++count === 1 ? initialRequest : Promise.resolve(freshLock), () => visible);

  const acquiring = awake.setActive(true);
  visible = false;
  await awake.refresh();
  grantInitialLock(staleLock);
  await acquiring;

  visible = true;
  await awake.refresh();
  assert.equal(count, 2);
  assert.equal(freshLock.released, false);
  finishRelease();
  await awake.setActive(false);
  assert.equal(freshLock.released, true);
});

test('unsupported and rejected locks do not prevent training or a later retry', async () => {
  const unsupported = new ScreenAwake(() => undefined, () => true);
  await unsupported.setActive(true);

  let requests = 0;
  const lock = new FakeScreenLock();
  const rejectedOnce = new ScreenAwake(() => {
    requests++;
    return requests === 1 ? Promise.reject(new Error('not allowed')) : Promise.resolve(lock);
  }, () => true);

  await rejectedOnce.setActive(true);
  await rejectedOnce.refresh();
  assert.equal(requests, 2);
  assert.equal(lock.released, false);
  await rejectedOnce.setActive(false);
  assert.equal(lock.released, true);
});
