import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const read = path => readFileSync(fileURLToPath(new URL('../' + path, import.meta.url)), 'utf8');
const deferred = () => {
  let resolve;
  const promise = new Promise(r => { resolve = r; });
  return { promise, resolve };
};

function authSandbox() {
  const rows = new Map();
  const localStorage = {
    getItem(key) { return rows.get(key) ?? null; },
    setItem(key, value) { rows.set(key, String(value)); },
    removeItem(key) { rows.delete(key); }
  };
  const context = { window: { FRAMERATE_SUPABASE_CONFIG: {} }, document: { addEventListener() {} },
    localStorage, Storage: { prototype: {} }, console, setTimeout, clearTimeout };
  vm.createContext(context);
  vm.runInContext(read('js/auth.js'), context);
  return { auth: context.window.FrameRateAuth, localStorage };
}

test('explicit collection resets survive stale local and cloud copies, but permit later additions', () => {
  const { auth, localStorage } = authSandbox();
  for (const key of ['fr_lb_zip_library', 'fr_taste_feedback_v1']) {
    const stale = { [key]: JSON.stringify([{ title: 'Old movie', year: '2021' }]) };
    localStorage.setItem(key, stale[key]);
    auth.resetSyncedCollection(key);
    const reset = auth.readLocalPayload();
    assert.deepEqual(JSON.parse(auth.mergePayloads(reset, stale, true)[key]), []);
    assert.deepEqual(JSON.parse(auth.mergePayloads(stale, reset, true)[key]), []);
    localStorage.setItem(key, JSON.stringify([{ title: 'New movie', year: '2024' }]));
    const fresh = auth.readLocalPayload();
    const merged = auth.mergePayloads(fresh, stale, true);
    assert.deepEqual(JSON.parse(merged[key]).map(item => item.title), ['New movie']);
    assert.deepEqual(JSON.parse(auth.mergePayloads(reset, merged, true)[key]).map(item => item.title), ['New movie']);
  }
});

test('cloud sync merges local edits made while the remote read is in flight', async () => {
  const { auth } = authSandbox();
  const read = deferred();
  const old = { fr_workspace_draft: JSON.stringify({ film: { title: 'Example' }, notes: { free: 'old' } }) };
  const newer = { fr_workspace_draft: JSON.stringify({ film: { title: 'Example' }, notes: { free: 'new' } }) };
  let live = { ...old }, uploaded;
  Object.assign(auth, {
    currentUser: { id: 'test-user' },
    configured: true,
    cloudReady: true,
    sessionGeneration: 4,
    originalStorageGet: () => 'test-user',
    readLocalPayload: () => ({ ...live }),
    writeLocalPayload(payload) { live = { ...payload }; },
    updateHeader() {}, setSyncStatus() {},
    client: { from() { return {
      select() { return { eq() { return { maybeSingle() { return read.promise; } }; } }; },
      update(row) {
        uploaded = row.payload;
        const query = { eq() { return query; }, select() { return query; },
          maybeSingle() { return Promise.resolve({ data: { updated_at: row.updated_at }, error: null }); } };
        return query;
      }
    }; } }
  });
  const pending = auth.syncCurrentPayload();
  live = { ...newer };
  read.resolve({ data: { payload: old, updated_at: '2026-12-01T12:00:00Z' }, error: null });
  await pending;
  assert.equal(live.fr_workspace_draft, newer.fr_workspace_draft);
  assert.equal(uploaded.fr_workspace_draft, newer.fr_workspace_draft);
});

test('scope for IndexedDB archive writes is captured before opening the database', async () => {
  let scope = 'account-A', openRequest, record;
  const tx = { objectStore() { return { put(value) { record = value; queueMicrotask(() => tx.oncomplete()); } }; } };
  const db = { transaction() { return tx; }, close() {} };
  const context = { window: { FrameRateAuth: { getProfileScope: () => scope },
    indexedDB: { open() { return openRequest = { result: db }; } } }, console };
  vm.createContext(context);
  vm.runInContext(read('js/library-store.js'), context);
  const pending = context.window.FrameRateLibraryStore.set([{ title: 'private A film' }]);
  scope = 'account-B';
  openRequest.onsuccess();
  await pending;
  assert.equal(record.scope, 'account-A');
});

test('IndexedDB archive with an older reset marker cannot resurrect a remote clear', async () => {
  const db = { transaction() { return { objectStore() { return { get() {
    const req = { result: { resetMarker: 0, rows: [{ title: 'Old imported film' }] } };
    queueMicrotask(() => req.onsuccess());
    return req;
  } }; } }; }, close() {} };
  const context = { window: { FrameRateAuth: { getProfileScope: () => 'A', getCollectionResetMarker: () => 100 },
    indexedDB: { open() { const req = { result: db }; queueMicrotask(() => req.onsuccess()); return req; } } }, console };
  vm.createContext(context);
  vm.runInContext(read('js/library-store.js'), context);
  assert.equal(await context.window.FrameRateLibraryStore.get(), null);
});

function appSandbox() {
  const nodes = new Map();
  const classes = { add() {}, remove() {}, toggle() {}, contains() { return false; } };
  const document = { addEventListener() {}, querySelectorAll() { return []; },
    getElementById(id) {
      if (!nodes.has(id)) nodes.set(id, { value: '', textContent: '', style: {}, classList: classes, scrollIntoView() {} });
      return nodes.get(id);
    } };
  let scope = 'A';
  const Api = { getMovieDetails: async item => ({ director: '', cast: [], genres: [], ...item }) };
  const window = { FrameRateAuth: { captureDataContext: () => ({ scope }), isCurrentDataContext: ctx => ctx.scope === scope } };
  const context = { window, document, Api, console };
  vm.createContext(context);
  vm.runInContext(read('js/app.js'), context);
  const app = window.App;
  for (const name of ['hideLiveSuggestions', 'closeTrailer', 'updateTrailerButton', 'renderFormatChips', 'renderVibeChips',
    'updateStarUI', 'updateDiaryActionButtons', 'setFullPageBackdrop', 'renderBackdropsGallery', 'syncCineCard', 'showToast']) app[name] = () => {};
  app.safeLetterboxdUrl = value => value;
  return { app, document, Api, switchScope: value => { scope = value; } };
}

test('selecting a different film resets film-specific fields but reselecting the same film preserves edits', async () => {
  const { app, document } = appSandbox();
  const a = { id: 1, title: 'Movie A', year: '2020', source: 'tmdb' };
  const b = { id: 2, title: 'Movie B', year: '2021', source: 'tmdb' };
  await app.selectFilm(a);
  app.state.rating = 1;
  app.state.notes.craft = 'Movie A craft marker';
  document.getElementById('noteCraft').value = 'Movie A craft marker';
  document.getElementById('reviewVariation2').textContent = 'Movie A review';
  await app.selectFilm(a);
  assert.equal(app.state.rating, 1);
  assert.equal(document.getElementById('noteCraft').value, 'Movie A craft marker');
  await app.selectFilm(b);
  assert.equal(app.state.rating, 4);
  assert.equal(app.state.notes.craft, '');
  assert.equal(document.getElementById('noteCraft').value, '');
  assert.notEqual(document.getElementById('reviewVariation2').textContent, 'Movie A review');
});

test('film details completion from a previous account cannot populate the active workspace', async () => {
  const { app, Api, switchScope } = appSandbox();
  const pending = deferred();
  Api.getMovieDetails = () => pending.promise;
  const selection = app.selectFilm({ id: 1 });
  switchScope('B');
  pending.resolve({ id: 1, title: 'Private A film' });
  assert.equal(await selection, false);
  assert.equal(app.state.film, null);
});

test('an in-flight archive read from previous account cannot populate the current library', async () => {
  const pending = deferred();
  // Use a separate VM with a deferred account-scoped library read.
  const context = vm.createContext({ window: { FrameRateAuth: { captureDataContext: () => ({ scope: 'A' }), isCurrentDataContext: () => false },
    FrameRateLibraryStore: { get: () => pending.promise } }, document: { addEventListener() {} }, console });
  vm.runInContext(read('js/app.js'), context);
  const secondApp = context.window.App;
  const load = secondApp.loadSavedLbLibrary();
  pending.resolve([{ title: 'Private A archive' }]);
  assert.equal((await load).length, 0);
  assert.equal(secondApp.lbLibrary.length, 0);
});

test('signing out keeps signed-in profile and current Guest namespace intact', async () => {
  class Storage {
    constructor() { this.values = new Map(); }
    getItem(key) { return this.values.get(key) ?? null; }
    setItem(key, value) { this.values.set(key, String(value)); }
    removeItem(key) { this.values.delete(key); }
  }
  const localStorage = new Storage();
  const window = { localStorage, dispatchEvent() {}, FRAMERATE_SUPABASE_CONFIG: {} };
  const context = { window, Storage, localStorage, console, clearTimeout,
    CustomEvent: class {}, document: { addEventListener() {}, getElementById() { return null; } } };
  vm.createContext(context);
  vm.runInContext(read('js/auth.js'), context);
  const auth = window.FrameRateAuth;
  auth.patchLocalStorage();
  localStorage.setItem('fr_workspace_draft', 'guest latest');
  localStorage.setItem('fr_guest_backup_v1', JSON.stringify({ fr_workspace_draft: 'guest stale' }));
  localStorage.setItem('fr_cloud_owner_id', 'A');
  auth.currentUser = { id: 'A' };
  auth.handlingUserId = 'A';
  localStorage.setItem('fr_workspace_draft', 'account A/private');
  Object.assign(auth, { updateHeader() {}, updateCredentialStatusUI() {}, setSyncStatus() {}, refreshApplicationFromStorage() {} });
  await auth.handleSignedOut();
  assert.equal(auth.getProfileScope(), 'guest');
  assert.equal(localStorage.getItem('fr_workspace_draft'), 'guest latest');
  assert.equal(auth.handlingUserId, null);
  localStorage.setItem('fr_cloud_owner_id', 'A');
  assert.equal(localStorage.getItem('fr_workspace_draft'), 'account A/private');
});

test('workspace restore discards a late film restore from an obsolete profile', async () => {
  let scope = 'A';
  const pending = deferred(), events = [];
  const app = { state: { film: null }, selectFilm: () => pending.promise };
  const context = {
    window: { App: app, location: { search: '' }, addEventListener() {}, dispatchEvent(evt) { events.push(evt.type); },
      FrameRateAuth: { captureDataContext: () => ({ scope }), isCurrentDataContext: ctx => ctx.scope === scope } },
    document: { addEventListener() {}, getElementById() { return null; } },
    localStorage: { getItem: () => JSON.stringify({ film: { title: 'Private A film' }, rating: 1, notes: { free: 'Private A review' } }) },
    URLSearchParams, CustomEvent: class { constructor(type) { this.type = type; } }, clearTimeout, setTimeout, console
  };
  vm.createContext(context);
  vm.runInContext(read('js/workspace-persistence.js'), context);
  const restore = context.window.FrameRateWorkspace.restoreFromStorage();
  scope = 'B';
  pending.resolve(true);
  await restore;
  assert.equal(app.state.film, null);
  assert.equal(app.state.notes, undefined);
  assert.deepEqual(events, []);
});

test('CAS retries when another device changes the cloud row; both sets of reviews and latest local edits survive', async () => {
  const { auth } = authSandbox();
  const initialVersion = '2026-12-22T15:20:00.123456+00:00';
  const newerVersion = '2026-12-22T15:20:01.678901+00:00';
  const reviews = title => JSON.stringify([{ title, year: '2020', review: title + ' review' }]);
  let row = { payload: { fr_saved_reviews: reviews('Original cloud') }, updated_at: initialVersion };
  let local = { fr_saved_reviews: reviews('Device A') };
  const firstWrite = deferred(), writeStarted = deferred(), seenVersions = [];
  let attempts = 0;
  Object.assign(auth, {
    readLocalPayload: () => ({ ...local }),
    writeLocalPayload(payload) { local = { ...payload }; },
    client: { from() { return {
      select() {
        const query = { eq() { return query; }, maybeSingle() { return Promise.resolve({ data: { ...row }, error: null }); } };
        return query;
      },
      update(candidate) {
        let version;
        const query = {
          eq(key, value) {
            if (key === 'updated_at') version = value;
            if (key === 'user_id') assert.equal(value, 'A');
            return query;
          }, select() { return query; },
          async maybeSingle() {
            seenVersions.push(version);
            if (++attempts === 1) { writeStarted.resolve(); await firstWrite.promise; }
            if (version !== row.updated_at) return { data: null, error: null };
            assert.ok(Date.parse(candidate.updated_at) > Date.parse(row.updated_at));
            row = { payload: candidate.payload, updated_at: candidate.updated_at };
            return { data: { updated_at: row.updated_at }, error: null };
          }
        };
        return query;
      }
    }; } }
  });
  const sync = auth.persistCloudSnapshot('A', () => true,
    remote => auth.mergePayloads(auth.readLocalPayload(), remote.payload, true));
  await writeStarted.promise;
  row = {
    payload: { fr_saved_reviews: JSON.stringify([...JSON.parse(row.payload.fr_saved_reviews), ...JSON.parse(reviews('Device B'))]) },
    updated_at: newerVersion
  };
  local.fr_workspace_draft = JSON.stringify({ notes: { free: 'edited during CAS' } });
  firstWrite.resolve();
  await sync;
  assert.deepEqual(seenVersions, [initialVersion, newerVersion]);
  assert.deepEqual(JSON.parse(row.payload.fr_saved_reviews).map(x => x.title).sort(), ['Device A', 'Device B', 'Original cloud']);
  assert.equal(JSON.parse(row.payload.fr_workspace_draft).notes.free, 'edited during CAS');
});

test('first-row duplicate INSERT conflict triggers a read and conditional update, not an unconditional upsert', async () => {
  const { auth } = authSandbox();
  let row = null, local = { fr_watchlist: JSON.stringify([{ title: 'Device A' }]) };
  let readCount = 0, inserts = 0, updates = 0;
  Object.assign(auth, {
    readLocalPayload: () => ({ ...local }),
    writeLocalPayload(payload) { local = { ...payload }; },
    client: { from() { return {
      select() {
        const query = { eq() { return query; }, maybeSingle() { readCount++; return Promise.resolve({ data: row, error: null }); } };
        return query;
      },
      insert() {
        inserts++;
        row = { payload: { fr_watchlist: JSON.stringify([{ title: 'Device B' }]) }, updated_at: '2026-12-22T15:20:00Z' };
        return { select() { return { single() { return Promise.resolve({ error: { code: '23505' } }); } }; } };
      },
      update(candidate) {
        updates++;
        const query = { eq(key, value) { if (key === 'updated_at') assert.equal(value, row.updated_at); return query; },
          select() { return query; },
          maybeSingle() {
            row = candidate;
            return Promise.resolve({ data: { updated_at: row.updated_at }, error: null });
          } };
        return query;
      }
    }; } }
  });
  await auth.persistCloudSnapshot('A', () => true, remote => auth.mergePayloads(auth.readLocalPayload(), remote?.payload || {}, true));
  assert.equal(readCount, 2); assert.equal(inserts, 1); assert.equal(updates, 1);
  assert.deepEqual(JSON.parse(row.payload.fr_watchlist).map(x => x.title).sort(), ['Device A', 'Device B']);
});

test('account scope change during CAS read prevents any local or cloud write', async () => {
  const { auth } = authSandbox();
  const pull = deferred();
  let current = true;
  Object.assign(auth, {
    writeLocalPayload() { assert.fail('stale local write'); },
    client: { from() { return {
      select() { return { eq() { return { maybeSingle() { return pull.promise; } }; } }; },
      update() { assert.fail('stale cloud update'); },
      insert() { assert.fail('stale cloud insert'); }
    }; } }
  });
  const pending = auth.persistCloudSnapshot('A', () => current, () => ({}));
  current = false;
  pull.resolve({ data: { updated_at: '2026-12-22T12:00:00Z', payload: {} }, error: null });
  assert.equal(await pending, null);
});
