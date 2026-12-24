// The pinned web package only exports its AudioWorkletNode. Use the same
// embedded DSP directly in our worklet so pitch decisions never cross the
// main thread or race offline rendering. Verify the adapter on upgrades.
import { readFile, writeFile } from 'node:fs/promises';
const app = new URL('../frontend/app/', import.meta.url);
const pkg = new URL('node_modules/signalsmith-stretch/', app);
const { version, main } = JSON.parse(await readFile(new URL('package.json', pkg), 'utf8'));
const source = await readFile(new URL(main, pkg), 'utf8');
const binary = source.match(/base64,(AGFzb[A-Za-z0-9+/=]+)/)?.[1];
if (version !== '1.3.2' || !binary) throw Error('Check the Signalsmith Stretch worklet adapter.');
const bytes = Buffer.from(binary, 'base64');
const names = ['setBuffers', 'inputLatency', 'outputLatency', 'configure', 'reset',
  'setTransposeSemitones', 'setFormantSemitones', 'setFormantBase', 'process'];
const symbols = names.map(name => {
  const definition = source.split('Module["_' + name + '"]=').at(-1);
  const key = definition?.match(/^wasmExports\["(\w+)"\]/)?.[1];
  if (!key) throw Error('Missing Signalsmith export: ' + name);
  return `    ${name}: wasm.${key} as (...args: number[]) => number,`;
});
const generated = `// Generated from signalsmith-stretch ${version} (MIT) by scripts/prepare-stretch.mjs.
export const stretchModule = new WebAssembly.Module(new Uint8Array([${bytes.join(',')}]));
export function stretchExports(wasm: WebAssembly.Exports) {
  return {
${symbols.join('\n')}
  };
}
`;
await writeFile(new URL('src/features/stems/player/effects/stretch.generated.ts', app), generated);
