import test from 'node:test';
import assert from 'node:assert/strict';
import { meanRoll, PostureStore } from '../web/js/stores/postureStore.js';

function calibrated(roll) {
  const store = new PostureStore('test');
  store.calibrate({ pitch: 0, roll });
  return store;
}

function feed(store, roll, second, pitch = 0) {
  store.ingest({ pitch, roll, timestamp: new Date(100000 + second * 1000) });
}

test('only lateral motion changes the gauge and history', () => {
  const store = calibrated(3);
  feed(store, 3, 0, 80);
  feed(store, 13, 5, -80);
  feed(store, -7, 10, 70);
  assert.deepEqual(store.samples.map(s => s.angle), [0, 10, 10]);
  assert.deepEqual(store.samples.map(s => s.roll), [0, 10, -10]);
});

test('older roll readings across the seam stay together during calibration and use', () => {
  assert.equal(Math.abs(meanRoll([{ roll: -179 }, { roll: 179 }])), 180);
  const store = calibrated(175);
  feed(store, -175, 0);
  assert.equal(store.current.roll, 10);
  store.swapSides = true;
  feed(store, -175, 1);
  assert.equal(store.current.roll, -10);
});

test('the manual reference stays fixed across repeated trials until recalibration', () => {
  const store = calibrated(0);
  feed(store, 10, 0);
  assert.equal(store.currentAngle, 10);
  for (let i = 1; i <= 65; i++) feed(store, 2, i);
  assert.equal(store.currentAngle, 2);
  feed(store, 10, 66);
  assert.equal(store.currentAngle, 10);
  store.calibrate({ pitch: 0, roll: 2 });
  feed(store, 10, 67);
  assert.equal(store.currentAngle, 8);
});

test('reopening an auto-adjusted calibration restores the manual zero', t => {
  const storage = new Map();
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  });
  const old = calibrated(3);
  old.autoZero = true;
  for (let i = 0; i <= 30; i++) feed(old, 5, i);
  assert.equal(old.calibration.roll, 5);
  const restored = new PostureStore('test').loadCalibration();
  assert.equal(restored.roll, 3);
  assert.equal(restored.autoZeroedAt, null);
});

test('a stable zero can cross the seam without flipping the sensor baseline', () => {
  const store = calibrated(178);
  store.autoZero = true;
  store.swapSides = true;
  for (let i = 0; i <= 30; i++) feed(store, i % 2 ? 179 : -179, i);
  assert.ok(Math.abs(store.calibration.roll + 180) < 0.1);
  assert.equal(store.calibration.manualRoll, 178);
});

test('auto-zero preserves a sustained lean and limits cumulative drift', () => {
  const store = calibrated(0);
  store.autoZero = true;
  for (const [start, roll, expected] of [[0, 10, 0], [31, 4, 4], [62, 8, 8], [93, 9, 8]]) {
    for (let i = 0; i <= 30; i++) feed(store, roll, start + i);
    assert.equal(store.calibration.roll, expected);
  }
});
