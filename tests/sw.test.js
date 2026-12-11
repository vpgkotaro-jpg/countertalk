import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('../sw.js', import.meta.url), 'utf8');
const scope = 'https://example.test/project/countertalk/';

function worker({ cached = null, keys = [], failInstall = false } = {}) {
  const handlers = {};
  const effects = { cached: [], deleted: [], fetched: [], claimed: false };
  const cache = {
    async addAll(urls) {
      if (failInstall) throw new Error('offline during install');
      effects.cached.push(...urls);
    },
    async match(url) { effects.matched = url; return cached; },
  };
  const context = {
    URL,
    self: {
      registration: { scope },
      addEventListener(type, callback) { handlers[type] = callback; },
      clients: { async claim() { effects.claimed = true; } },
    },
    caches: {
      async open(name) { effects.cacheName = name; return cache; },
      async keys() { return keys; },
      async delete(name) { effects.deleted.push(name); return true; },
    },
    async fetch(request) { effects.fetched.push(request.url); return 'network response'; },
  };
  vm.runInNewContext(source, context);
  return {
    effects,
    async lifecycle(type) {
      let pending;
      handlers[type]({ waitUntil(promise) { pending = promise; } });
      await pending;
    },
    async request(url, method = 'GET') {
      let result;
      handlers.fetch({ request: { url, method }, respondWith(promise) { result = promise; } });
      return result;
    },
  };
}

test('installation caches all runtime dependencies beneath its sub-path', async () => {
  const app = worker();
  await app.lifecycle('install');
  for (const filename of ['index.html', 'styles.css', 'app.js', 'core.js', 'phrases.js', 'icon.svg', 'sw.js']) {
    assert.ok(app.effects.cached.includes(scope + filename), filename);
  }
  assert.ok(app.effects.cached.includes(scope));
  assert.ok(app.effects.cached.every(url => url.startsWith(scope)));
});
test('failed precaching rejects installation instead of declaring offline readiness', async () => {
  await assert.rejects(worker({ failInstall: true }).lifecycle('install'), /offline/);
});
test('activation removes only obsolete caches owned by this exact app scope', async () => {
  const ownOld = `countertalk:${scope}:v0`;
  const otherScope = 'countertalk:https://example.test/other/:v0';
  const app = worker({ keys: [ownOld, otherScope, 'unrelated-app'] });
  await app.lifecycle('activate');
  assert.deepEqual(app.effects.deleted, [ownOld]);
  assert.equal(app.effects.claimed, true);
});
test('cached pages are available without invoking fetch', async () => {
  const app = worker({ cached: 'offline page' });
  assert.equal(await app.request(scope + 'index.html'), 'offline page');
  assert.deepEqual(app.effects.fetched, []);
});
test('cache misses fetch only the requested app asset', async () => {
  const app = worker();
  assert.equal(await app.request(scope + 'styles.css'), 'network response');
  assert.deepEqual(app.effects.fetched, [scope + 'styles.css']);
});
test('query strings use canonical cached app files', async () => {
  const app = worker({ cached: 'stylesheet' });
  assert.equal(await app.request(scope + 'styles.css?version=1'), 'stylesheet');
  assert.equal(app.effects.matched, scope + 'styles.css');
});
test('worker does not intercept external origins, sibling apps, or unlisted resources', async () => {
  const app = worker();
  for (const url of ['https://outside.test/script.js', 'https://example.test/other/index.html', scope + 'private.txt']) {
    assert.equal(await app.request(url), undefined);
  }
  assert.deepEqual(app.effects.fetched, []);
});
test('non-GET requests are never intercepted or cached', async () => {
  assert.equal(await worker().request(scope + 'index.html', 'POST'), undefined);
});
