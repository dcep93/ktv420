import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { VisualizerPicker } from '../stems/player/VisualizerPicker';
import { supportsVisualizer, visualizerForSong, visualizerGroupsFor } from '../stems/player/visualizerOptions';
import { registeredChoreo } from '../stems/player/visuals/choreo/registry';
import { isCombinedVisualizer } from '../stems/player/visuals/combinedVisualizers';

test('the demo and matching library captures share a compiled score, excluding variants and covers', () => {
  const piece = registeredChoreo('demo-v1');
  assert.ok(piece);
  assert.equal(piece.label, 'Paper Wings');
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

  const picker = (available: typeof groups) => renderToStaticMarkup(React.createElement(VisualizerPicker,
    { value: 'choreo', groups: available, onChange: () => {} }));
  assert.match(picker(groups), /aria-label="Choreo".*aria-pressed="true" aria-label="Paper Wings /);
  assert.doesNotMatch(picker(visualizerGroupsFor()), /Choreo|Paper Wings/);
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
