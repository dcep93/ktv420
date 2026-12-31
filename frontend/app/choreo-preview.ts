import { proscenium } from './src/features/stems/player/visuals/sceneImage';
import data from './src/features/stems/player/visuals/choreo/out-of-the-woods.json';
import { compileScore, cueAt } from './src/features/stems/player/visuals/choreo/score';
import { paintChoreo } from './src/features/stems/player/visuals/choreo/render';
import { defaultSkin, drawSwatch, skins, type SkinId } from './src/features/stems/player/visuals/choreo/skins';

const score = compileScore(data);
const { figures, duration } = score;
const stage = document.querySelector<HTMLCanvasElement>('#stage')!;
const sheet = document.querySelector('#sheet')!;
const scrub = document.querySelector<HTMLInputElement>('#scrub')!;
const play = document.querySelector<HTMLButtonElement>('#play')!;
const prev = document.querySelector<HTMLButtonElement>('#prev')!;
const next = document.querySelector<HTMLButtonElement>('#next')!;
const clock = document.querySelector('#clock')!;
const title = document.querySelector('h2')!;
const number = document.querySelector('#number')!;
const vocals = document.querySelector<HTMLInputElement>('#vocals')!;
const drums = document.querySelector<HTMLInputElement>('#drums')!;
const bass = document.querySelector<HTMLInputElement>('#bass')!;
const other = document.querySelector<HTMLInputElement>('#other')!;
const selector = document.querySelector('#skins')!;
let skin: SkinId = defaultSkin;

function timestamp(t: number) {
  const hundredths = Math.round(t * 100);
  const seconds = ((hundredths % 6000) / 100).toFixed(2).padStart(5, '0');
  return Math.floor(hundredths / 6000) + ':' + seconds;
}

// Generic test signals, independent of the recording. Keep the contact sheet at full mix.
function levels(t: number, preview = false) {
  return {
    vocals: !preview || vocals.checked ? .36 + .24 * Math.sin(t * 4) : 0,
    drums: !preview || drums.checked ? .6 * Math.exp(-6 * ((((t - score.downbeat) / score.beat % 1) + 1) % 1)) : 0,
    bass: !preview || bass.checked ? .35 + .18 * Math.cos(t * 3) : 0,
    other: !preview || other.checked ? .28 + .16 * Math.cos(t * 2) : 0,
  };
}

// Render only nearby stills and reuse a single renderer for all the thumbnails.
const still = document.createElement('canvas');
still.width = 320;
still.height = 180;
const nearby = new Set<HTMLCanvasElement>();
function paintThumbnail(canvas: HTMLCanvasElement) {
  if (canvas.dataset.skin === skin) return;
  const t = Number(canvas.dataset.time);
  paintChoreo(still, score, t, levels(t), skin);
  canvas.getContext('2d')!.drawImage(still, 0, 0);
  canvas.dataset.skin = skin;
}
const thumbnails = new IntersectionObserver(entries => {
  for (const entry of entries) {
    const canvas = entry.target as HTMLCanvasElement;
    if (entry.isIntersecting) {
      nearby.add(canvas);
      paintThumbnail(canvas);
    } else nearby.delete(canvas);
  }
}, { rootMargin: '180px' });

const shots = figures.map((figure, index) => {
  const button = document.createElement('button');
  button.className = 'shot';
  const thumb = document.createElement('canvas');
  thumb.width = still.width;
  thumb.height = still.height;
  thumb.dataset.time = String(figure.start + figure.duration / 2);
  thumbnails.observe(thumb);
  const caption = document.createElement('span');
  const start = document.createElement('time');
  start.textContent = timestamp(figure.start);
  caption.append('№ ' + (index + 1), start);
  button.append(thumb, caption, figure.name);
  button.onclick = () => {
    seek(figure.start);
    if (sheet.scrollHeight === sheet.clientHeight) window.scrollTo(0, 0);
    else stage.scrollIntoView({ block: 'nearest' });
  };
  sheet.append(button);
  return button;
});

let time = 0, current = -1, playing = false, origin = 0, frame = 0, save = 0;

// Keep #21 links working and optionally share a specific look with #21/vesper.
function savePosition() {
  clearTimeout(save);
  save = window.setTimeout(() => {
    const suffix = skin === defaultSkin ? '' : '/' + skin;
    history.replaceState(null, '', '#' + (current + 1) + suffix);
  }, 200);
}

const choices = skins.map(({ id, label, colors, setting }) => {
  const option = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'radio';
  input.name = 'skin';
  input.value = id;
  input.setAttribute('aria-label', label);
  input.setAttribute('aria-description', setting);
  input.onchange = () => {
    skin = id;
    draw();
    nearby.forEach(paintThumbnail);
    savePosition();
  };
  const portrait = document.createElement('canvas');
  portrait.width = portrait.height = 96;
  portrait.style.background = `linear-gradient(135deg, ${colors[0]}66, ${colors[1]}33)`;
  drawSwatch(portrait, id);
  const caption = document.createElement('span');
  const scene = document.createElement('small');
  scene.textContent = setting;
  caption.append(label, scene);
  option.append(input, portrait, caption);
  selector.append(option);
  return input;
});

function draw() {
  paintChoreo(stage, score, time, levels(time, true), skin);
  scrub.value = String(time);
  clock.textContent = timestamp(time) + ' / ' + timestamp(duration);
  const { figure } = cueAt(score, time);
  if (figures[current] === figure) return;
  shots[current]?.removeAttribute('aria-current');
  current = figures.indexOf(figure);
  shots[current].setAttribute('aria-current', 'true');
  title.textContent = figure.name;
  number.textContent = '№ ' + (current + 1) + ' / ' + figures.length;
  prev.disabled = current === 0;
  next.disabled = current === figures.length - 1;
  savePosition();
  if (sheet.scrollHeight > sheet.clientHeight) {
    const frame = sheet.getBoundingClientRect(), item = shots[current].getBoundingClientRect();
    if (item.top < frame.top) sheet.scrollTop += item.top - frame.top - 5;
    else if (item.bottom > frame.bottom) sheet.scrollTop += item.bottom - frame.bottom + 5;
  }
}

function seek(t: number) {
  time = t;
  origin = performance.now() - t * 1000;
  draw();
}

function tick() {
  time = Math.min(duration, (performance.now() - origin) / 1000);
  draw();
  if (time >= duration) {
    playing = false;
    play.textContent = 'Play';
  } else frame = requestAnimationFrame(tick);
}

play.onclick = () => {
  playing = !playing;
  play.textContent = playing ? 'Pause' : 'Play';
  if (playing) {
    seek(time >= duration ? 0 : time);
    frame = requestAnimationFrame(tick);
  } else cancelAnimationFrame(frame);
};
prev.onclick = () => seek(figures[current - 1].start);
next.onclick = () => seek(figures[current + 1].start);
scrub.max = String(duration);
scrub.oninput = () => seek(scrub.valueAsNumber);
for (const input of [vocals, drums, bass, other]) input.onchange = draw;

function openPosition() {
  const [position, requested] = location.hash.slice(1).split('/');
  skin = skins.find(item => item.id === requested)?.id ?? defaultSkin;
  for (const input of choices) input.checked = input.value === skin;
  seek(figures[Number(position) - 1]?.start ?? 0);
  nearby.forEach(paintThumbnail);
}
window.addEventListener('hashchange', openPosition);
openPosition();
if (!proscenium.prepare()) {
  function refreshFox() {
    if (!proscenium.prepare()) return void requestAnimationFrame(refreshFox);
    if (skin === 'blaze') {
      draw();
      nearby.forEach(canvas => { delete canvas.dataset.skin; paintThumbnail(canvas); });
    }
  }
  requestAnimationFrame(refreshFox);
}
new ResizeObserver(() => {
  const scale = Math.min(devicePixelRatio, 1920 / stage.clientWidth);
  stage.width = Math.round(stage.clientWidth * scale);
  stage.height = Math.round(stage.clientHeight * scale);
  draw();
}).observe(stage);
