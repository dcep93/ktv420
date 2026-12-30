import assert from 'node:assert/strict';
import test from 'node:test';
import { bindMediaActions } from './useMediaPlayback';

function mediaSession(unsupported?: MediaSessionAction) {
  const handlers = new Map<MediaSessionAction, MediaSessionActionHandler>();
  const session = {
    setActionHandler(action: MediaSessionAction, handler: MediaSessionActionHandler | null) {
      if (action === unsupported) throw new TypeError('Unsupported action');
      if (handler) handlers.set(action, handler);
      else handlers.delete(action);
    },
  } as MediaSession;
  return { session, handlers, send: (action: MediaSessionAction, seekTime?: number) => handlers.get(action)?.({ action, seekTime }) };
}

test('media play and pause honor the requested state and read the latest mixer controls', () => {
  const { session, send, handlers } = mediaSession();
  const changes: boolean[] = [];
  const controls = { playing: false, toggle: () => { controls.playing = !controls.playing; changes.push(controls.playing); } };
  const remove = bindMediaActions(session, () => controls);
  send('pause'); send('play'); send('play'); send('pause'); send('pause');
  assert.deepEqual(changes, [true, false]);
  assert.equal(handlers.has('nexttrack'), false);
  assert.equal(handlers.has('previoustrack'), false);
  remove();
  assert.equal(handlers.size, 0);
});

test('playlist boundaries, recording locks and cleanup apply to hardware track keys', () => {
  const { session, send, handlers } = mediaSession();
  const calls: string[] = [];
  const transport = { playing: true, toggle: () => {} };
  const first = { ...transport, next: () => calls.push('next') };
  const last = { ...transport, previous: () => calls.push('previous') };
  for (const controls of [first, last, transport]) {
    const remove = bindMediaActions(session, () => controls);
    send('nexttrack'); send('previoustrack');
    remove();
    assert.equal(handlers.size, 0);
  }
  assert.deepEqual(calls, ['next', 'previous']);
});

test('unsupported actions leave other controls usable and invalid seek requests are ignored', () => {
  const { session, send, handlers } = mediaSession('previoustrack');
  const calls: number[] = [];
  const remove = bindMediaActions(session, () => ({
    playing: true, toggle: () => {}, previous: () => calls.push(-1),
    next: () => calls.push(1), seek: seconds => calls.push(seconds),
  }));
  send('previoustrack'); send('nexttrack'); send('seekto'); send('seekto', NaN); send('seekto', 42);
  assert.deepEqual(calls, [1, 42]);
  remove();
  assert.equal(handlers.size, 0);
});
