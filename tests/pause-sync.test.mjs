import test from 'node:test';
import assert from 'node:assert/strict';
import { SheetSync } from '../web/js/sync.js';
import { PostureStore } from '../web/js/stores/postureStore.js';

const date = new Date(2026, 11, 20, 14, 5, 32, 11);

function setup(t) {
  const storage = new Map();
  globalThis.localStorage = {
    getItem: key => storage.get(key),
    setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key),
  };
  const posts = [];
  t.mock.method(globalThis, 'fetch', async (_, { body }) => {
    posts.push(JSON.parse(body));
    return Response.json({ ok: true, rows: 1 });
  });
  const connect = (id = 'a') => new SheetSync({
    profile: { id, name: 'Example' }, posture: new PostureStore(id),
  });
  return { connect, posts };
}

test('a pause writes immediately without advancing past an automatic sample', async t => {
  const { connect, posts } = setup(t);
  const sync = connect();
  sync.posture.samples = [{ date, angle: 26, roll: 26 }];
  sync.markDirty();
  assert.match(await sync.savePause(12, date), /saved to Google Sheets/);
  assert.equal(sync.dirty, true);
  assert.deepEqual(posts[0].readings, [{
    at: date.toISOString() + '|pause', date: '2026-12-20',
    time: '14:05:32 · Paused', angle: 12, quality: 'yellow',
  }]);
  assert.equal(posts[0].profile.name, 'Example');
  assert.deepEqual(posts[0].days, []);
  await sync.syncNow();
  assert.deepEqual(posts[1].readings.map(r => r.angle), [26]);
  assert.equal(sync.buildPayload().readings.length, 0);
});

test('a rejected pause retries with the same key only for its own profile', async t => {
  const { connect, posts } = setup(t);
  fetch.mock.mockImplementationOnce(async () => Response.json({ ok: false, error: 'busy' }));
  assert.match(await connect().savePause(0, date), /pending/);
  await connect('b').syncNow();
  assert.equal(posts.length, 0);
  await connect().syncNow();
  assert.equal(posts[0].readings[0].at, date.toISOString() + '|pause');
  assert.equal(posts[0].readings[0].angle, 0);
  await connect().syncNow();
  assert.equal(posts.length, 1);
});

test('a second tap during upload keeps its own reading', async t => {
  const { connect, posts } = setup(t);
  const sync = connect();
  const first = sync.savePause(5, date);
  await Promise.resolve();
  const second = sync.savePause(20, new Date(+date + 20));
  await Promise.all([first, second]);
  assert.deepEqual(posts.flatMap(p => p.readings.map(r => r.angle)), [5, 20]);
});
