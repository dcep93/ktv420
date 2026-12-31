import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CombinedVisualizerPanel } from '../stems/player/CombinedVisualizerPanel';
import { readChoreoSkin } from '../stems/player/useChoreoSkin';
import { skins, defaultSkin, venueArt, venueThumbnail } from '../stems/player/visuals/choreo/skins';
import { VisualizerPicker } from '../stems/player/VisualizerPicker';
import { supportsVisualizer, visualizerForSong, visualizerGroupsFor } from '../stems/player/visualizerOptions';
import { registeredChoreo } from '../stems/player/visuals/choreo/registry';
import { isCombinedVisualizer } from '../stems/player/visuals/combinedVisualizers';

test('the demo and matching library captures share a compiled score, excluding variants and covers', () => {
  const piece = registeredChoreo('demo-v1');
  assert.ok(piece);
  assert.equal(piece.label, 'Afterglow');
  assert.equal(registeredChoreo('spotify-example', ' out OF  the Woods ', ' Taylor Swift '), piece);
  assert.equal(registeredChoreo('other', 'Out Of The Woods (Live)', 'Taylor Swift'), undefined);
  assert.equal(registeredChoreo('other', 'Out Of The Woods', 'Another Singer'), undefined);
  assert.equal(registeredChoreo('other', 'Out Of The Woods'), undefined);
  assert.equal(registeredChoreo('other'), undefined);
});

test('only eligible songs append Choreo after Scenes in the picker and Watch order', t => {
  // The node test runner transpiles .tsx dependencies with classic JSX.
  if (!('React' in globalThis)) {
    Object.defineProperty(globalThis, 'React', { configurable: true, value: React });
    t.after(() => { Reflect.deleteProperty(globalThis, 'React'); });
  }
  const piece = registeredChoreo('demo-v1');
  const groups = visualizerGroupsFor(piece);
  assert.deepEqual(groups.map(group => group.label), ['Signal', 'Scenes', 'Choreo']);
  const order = groups.flatMap(group => group.options.map(option => option.value));
  assert.deepEqual(order.slice(-2), ['resonance-plate', 'choreo']);
  assert.deepEqual(order.filter(isCombinedVisualizer).slice(-2), ['resonance-plate', 'choreo']);

  const picker = (available: typeof groups, current: typeof skins[number]) => renderToStaticMarkup(
    React.createElement(VisualizerPicker, {
      value: 'choreo', groups: available, onChange: () => {}, choreoSkin: { current, choose() {} },
    }),
  );
  assert.equal(skins.length, 12);
  assert.equal(new Set(skins.map(skin => skin.id)).size, skins.length);
  assert.equal(new Set(skins.map(skin => skin.label)).size, skins.length);
  for (const current of skins) {
    const html = picker(groups, current);
    assert.match(html, /aria-label="Choreo"/);
    assert.doesNotMatch(html, /Afterglow|Choose a venue|aria-description=|<small>/);
    assert.equal(html.match(/class="skin-portrait"/g)?.length, skins.length);
    assert.equal(html.match(/aria-pressed="true"/g)?.length, 1);
    for (const skin of skins) {
      assert.ok(html.includes(`aria-pressed="${skin === current}" aria-label="${skin.label}"`));
      assert.ok(html.includes(`/venues/thumbs/${skin.id}.webp`));
      assert.ok(html.includes(`<span>${skin.label}</span>`));
    }
    const watch = renderToStaticMarkup(React.createElement(CombinedVisualizerPanel, {
      type: 'choreo', canvasRef: { current: null }, expanded: true, ready: true, playing: false,
      onExpandedChange() {}, playback() {}, cycle() {}, choreoSkin: { current, choose() {} },
    }));
    assert.ok(watch.includes(`aria-label="Change skin, currently ${current.label}"`));
  }
  assert.doesNotMatch(picker(visualizerGroupsFor(), skins[0]), /Choreo|Afterglow|skin-portrait/);
});

test('venues ship matching previews and separate artwork for portrait Watch', () => {
  for (const { id } of skins) {
    const preview = new URL(venueThumbnail(id));
    const landscape = venueArt(id, 16 / 9), portrait = venueArt(id, 390 / 844);
    const files = [preview];
    if (id === 'blaze') {
      assert.equal(landscape, portrait);
      files.push(new URL('../../fox-proscenium.webp', preview));
    } else {
      assert.notEqual(landscape, portrait);
      files.push(new URL(`../${id}.webp`, preview), new URL(`../portrait/${id}.webp`, preview));
    }
    for (const file of files) assert.equal(readFileSync(file).toString('ascii', 8, 12), 'WEBP', file.href);
  }
});

test('inherited and replayed Choreo can only select an available score', () => {
  assert.ok(supportsVisualizer('choreo'));
  assert.equal(visualizerForSong('choreo', registeredChoreo('demo-v1')), 'choreo');
  const fallback = visualizerForSong('choreo');
  assert.notEqual(fallback, 'choreo');
  assert.ok(isCombinedVisualizer(fallback));
  assert.equal(visualizerForSong('time-ribbon'), 'time-ribbon');
  assert.equal(visualizerForSong('beach', registeredChoreo('demo-v1')), 'beach');
});

test('skin preferences accept only registered skins and tolerate blocked browser storage', () => {
  for (const skin of skins) {
    assert.equal(readChoreoSkin(() => ({ getItem: key => {
      assert.equal(key, 'ktv420.choreo-skin.v1');
      return skin.id;
    } })), skin.id);
  }
  for (const unknown of ['retired', '', null]) {
    assert.equal(readChoreoSkin(() => ({ getItem: () => unknown })), defaultSkin);
  }
  assert.equal(readChoreoSkin(() => { throw Error('Denied'); }), defaultSkin);
});
