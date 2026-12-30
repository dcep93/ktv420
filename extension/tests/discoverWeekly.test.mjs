import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const script = readFileSync(new URL('../src/page/discoverWeekly.js', import.meta.url), 'utf8');
const sourceId = '37i9dQZEVXc12345678901';
const sourceUri = 'spotify:playlist:' + sourceId;
const copyId = 'abcdefghijklmnopqrstuv';
const copyUri = 'spotify:playlist:' + copyId;
const overlay = '/playlist/' + copyId + '?ktv420';

function harness({ existing = false, format = 'discover-weekly', move = true } = {}) {
  const writes = [], visits = [], listeners = {}, attributes = new Map();
  const location = { pathname: '/playlist/' + sourceId, search: '', assign: url => visits.push(url) };
  const folder = { type: 'folder', name: 'Discover Weekly', uri: 'spotify:folder:test', items: [] };
  const root = { items: [{ type: 'playlist', name: folder.name, uri: sourceUri }] };
  if (existing) root.items.push(folder);
  const snapshot = { contents: { items: ['track2', 'track1', 'track2'] } };
  const playlists = {
    async getCopySource(uri) { assert.equal(uri, sourceUri); return snapshot; },
    async copy(uri, name, query, description, source, options) {
      assert.equal(uri, sourceUri);
      assert.equal(source, snapshot);
      assert.equal(options.isPrivate, true);
      assert.match(name, /^Discover Weekly · \d{4}-\d\d-\d\d$/);
      writes.push('copy');
      return copyUri;
    },
  };
  const library = {
    async getContents() { return root; },
    async createFolder(name, position) {
      assert.equal(name, folder.name);
      assert.equal(position.before, 'start');
      writes.push('folder');
      root.items.push(folder);
      return { uri: folder.uri };
    },
    async move(items, position) {
      assert.equal(position.after.uri, folder.uri);
      assert.equal(items.length, 1);
      assert.equal(items[0].uri, copyUri);
      writes.push('move');
      if (move) folder.items.unshift(...items);
    },
  };
  const registry = { resolve: key => ({ PlaylistAPI: playlists, RootlistAPI: library })[Symbol.keyFor(key)] };
  const metadata = { uri: sourceUri, formatListData: { type: format } };
  const title = {
    textContent: 'Discover Weekly',
    __reactFiber$test: {
      memoizedProps: { playlist: { metadata } },
      return: { memoizedProps: { platform: { getRegistry: () => registry } } },
    },
    addEventListener(type, fn) { listeners[type] = fn; },
    removeEventListener(type) { delete listeners[type]; },
    getAttribute: name => attributes.get(name) ?? null,
    setAttribute(name, value) { attributes.set(name, value); },
    removeAttribute(name) { attributes.delete(name); },
  };
  let sync, notice;
  const document = {
    querySelector: () => title,
    createElement: () => ({
      setAttribute() {}, append(_, link) { this.link = link; },
      remove() { if (notice === this) notice = null; },
    }),
    body: { append(element) { notice = element; } },
  };
  vm.runInNewContext(script, { document, location, URLSearchParams, setInterval(fn) { sync = fn; },
    setTimeout() {}, console: { warn() {} } });
  const activate = (type = 'click', overrides = {}) => listeners[type]?.({
    type, currentTarget: title, isTrusted: true, preventDefault() {}, stopPropagation() {}, ...overrides,
  });
  return { activate, sync, title, listeners, writes, visits, playlists, location, get notice() { return notice; } };
}

test('only the Discover Weekly format gets the action, removed on SPA navigation', async () => {
  const other = harness({ format: 'editorial' });
  assert.equal(other.listeners.click, undefined);
  const h = harness();
  assert.equal(h.title.getAttribute('role'), 'button');
  assert.equal(h.title.getAttribute('tabindex'), '0');
  await h.activate('click', { isTrusted: false });
  await h.activate('keydown', { key: 'Tab' });
  await h.activate('keydown', { key: 'Enter', repeat: true });
  h.location.pathname = '/playlist/' + copyId;
  await h.activate();
  h.sync();
  assert.equal(h.listeners.click, undefined);
  assert.equal(h.title.getAttribute('role'), null);
  assert.deepEqual(h.writes, []);
});

test('one trusted activation copies the validated snapshot, files it and opens its overlay', async () => {
  const h = harness();
  await Promise.all([h.activate(), h.activate()]);
  assert.deepEqual(h.writes, ['folder', 'copy', 'move']);
  assert.deepEqual(h.visits, [overlay]);
});

test('keyboard activation reuses the existing Spotify folder and still creates a fresh copy', async () => {
  const h = harness({ existing: true });
  await h.activate('keydown', { key: 'Enter' });
  await h.activate('keydown', { key: ' ' });
  assert.deepEqual(h.writes, ['copy', 'move', 'copy', 'move']);
  assert.deepEqual(h.visits, [overlay, overlay]);
});

test('leaving during source discovery cancels before any writes', async () => {
  const h = harness();
  const saving = h.activate();
  h.location.pathname = '/';
  await saving;
  assert.deepEqual(h.writes, []);
  assert.deepEqual(h.visits, []);
  assert.equal(h.notice, null);
});

test('a failed source read is safe to retry', async () => {
  const h = harness();
  const read = h.playlists.getCopySource;
  h.playlists.getCopySource = async () => { throw Error('incomplete playlist'); };
  await h.activate();
  assert.deepEqual(h.writes, []);
  assert.match(h.notice.textContent, /could not load/);
  h.playlists.getCopySource = read;
  await h.activate();
  assert.deepEqual(h.visits, [overlay]);
});

test('a silent move failure offers the saved copy without creating another playlist', async () => {
  const h = harness({ move: false });
  await h.activate();
  assert.deepEqual(h.visits, []);
  assert.equal(h.notice.link.href, overlay);
  assert.match(h.notice.textContent, /could not confirm the move/);
  assert.deepEqual(h.writes, ['folder', 'copy', 'move']);
});
