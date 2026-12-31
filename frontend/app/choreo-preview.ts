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
const viewer = document.querySelector<HTMLElement>('#viewer')!;
const watch = document.querySelector<HTMLButtonElement>('#watch')!;
const chapter = document.querySelector<HTMLSelectElement>('#chapter')!;
const earlier = document.querySelector<HTMLButtonElement>('#earlier')!;
const later = document.querySelector<HTMLButtonElement>('#later')!;
let skin: SkinId = defaultSkin;

function timestamp(t: number) {
  const hundredths = Math.round(t * 100);
  const seconds = ((hundredths % 6000) / 100).toFixed(2).padStart(5, '0');
  return Math.floor(hundredths / 6000) + ':' + seconds;
}

// Use cue numbers so a duration edit also moves the corresponding chapter.
const chapters = [
  [1, 'First pulse'], [5, 'First verse'], [21, 'First crest'], [34, 'Low tide'],
  [51, 'Second crest'], [63, 'Crosscurrents'], [76, 'Held breath'], [81, 'Last chorus'],
  [93, 'Full span'], [98, 'Last line'],
] as const;
chapters.forEach(([cue, name], index) => {
  const start = figures[cue - 1].start;
  chapter.add(new Option(`${index + 1}. ${name}  ·  ${timestamp(start).slice(0, -3)}`, String(start)));
  if (index === 0) return;
  const marker = document.createElement('span');
  marker.className = 'marker';
  marker.style.left = `${start / duration * 100}%`;
  scrub.after(marker);
});

// Silent test signals follow the cue sheet. The mixer uses the actual stems.
function levels(t: number, preview = false) {
  const position = cueAt(score, t);
  const cue = figures.indexOf(position.figure) + 1;
  // Cue times round to milliseconds. A paused downbeat should show the attack.
  const beat = Math.max(0, position.beat + .001);
  const chorus = (cue >= 21 && cue < 31) || (cue >= 51 && cue < 61) || (cue >= 81 && cue < 99);
  const sparse = cue < 5 || (cue >= 73 && cue < 81);

  // Leave a gap at the end of each line. Short syllables ride a longer swell.
  const line = beat % 8;
  const phrase = Math.min(1, Math.max(0, (7.3 - line) * 3)) * (.68 + .32 * Math.sin(line * .44));
  const syllable = .59 + .41 * Math.cos(beat * Math.PI * 4 + Math.sin(beat * 3));
  const voice = cue === 100 ? 0 : phrase * syllable * (chorus || cue === 99 ? 1 : .77);

  // A downbeat, a softer offbeat and an occasional sixteenth pickup.
  const step = Math.floor(beat * 4) % 16;
  const accent = step % 4 === 0 ? 1 : step % 4 === 2 ? .48 : step === 7 || step === 15 ? .68 : 0;
  // Written shutter counts supply their own envelope, including the sixteenths.
  const hit = position.figure.shutters ? 1 : accent * Math.exp(-3.5 * (beat * 4 % 1));
  let band = chorus ? 1 : .74;
  if (sparse) band = cue >= 79 ? .08 : .32;
  if (cue >= 99) band = 0;
  return {
    vocals: !preview || vocals.checked ? voice : 0,
    drums: !preview || drums.checked ? band * hit : 0,
    bass: !preview || bass.checked ? band * (.26 + .56 * Math.exp(-3 * (beat % 1))) : 0,
    other: !preview || other.checked ? band * (.44 + .28 * Math.cos(beat * Math.PI / 4)) : 0,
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
  paintChoreo(still, score, t, levels(t), skin, { vocalsEnabled: true });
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
  const act = chapters.find(([cue]) => cue === index + 1);
  if (act) {
    const heading = document.createElement('div');
    heading.className = 'chapter-name';
    heading.textContent = act[1];
    sheet.append(heading);
  }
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
    viewer.scrollIntoView({ block: 'nearest' });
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
  paintChoreo(stage, score, time, levels(time, true), skin, { vocalsEnabled: vocals.checked });
  scrub.value = String(time);
  clock.textContent = timestamp(time) + ' / ' + timestamp(duration);
  const { figure } = cueAt(score, time);
  if (figures[current] === figure) return;
  shots[current]?.removeAttribute('aria-current');
  current = figures.indexOf(figure);
  const upcoming = chapters.findIndex(([cue]) => cue > current + 1);
  chapter.selectedIndex = (upcoming === -1 ? chapters.length : upcoming) - 1;
  earlier.disabled = chapter.selectedIndex === 0;
  later.disabled = chapter.selectedIndex === chapters.length - 1;
  shots[current].setAttribute('aria-current', 'true');
  title.textContent = figure.name;
  number.textContent = '№ ' + (current + 1) + ' / ' + figures.length;
  prev.disabled = current === 0;
  next.disabled = current === figures.length - 1;
  savePosition();
  followCue();
}

function followCue() {
  if (watching || sheet.scrollHeight <= sheet.clientHeight) return;
  const frame = sheet.getBoundingClientRect(), item = shots[current].getBoundingClientRect();
  const heading = shots[current].previousElementSibling;
  if (heading?.classList.contains('chapter-name')) {
    sheet.scrollTop += heading.getBoundingClientRect().top - frame.top - 10;
  } else if (item.top < frame.top || item.bottom > frame.bottom) {
    sheet.scrollTop += item.top - frame.top - 6;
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
    showControls();
  } else frame = requestAnimationFrame(tick);
}

play.onclick = () => {
  playing = !playing;
  showControls();
  play.textContent = playing ? 'Pause' : 'Play';
  if (playing) {
    seek(time >= duration ? 0 : time);
    frame = requestAnimationFrame(tick);
  } else cancelAnimationFrame(frame);
};
prev.onclick = () => seek(figures[current - 1].start);
next.onclick = () => seek(figures[current + 1].start);
function jump(index: number) {
  seek(Number(chapter.options[index].value));
  viewer.scrollIntoView({ block: 'nearest' });
}
chapter.onchange = () => jump(chapter.selectedIndex);
earlier.onclick = () => jump(chapter.selectedIndex - 1);
later.onclick = () => jump(chapter.selectedIndex + 1);
scrub.max = String(duration);
scrub.oninput = () => seek(scrub.valueAsNumber);
for (const input of [vocals, drums, bass, other]) input.onchange = draw;

let watching = false, hide = 0;
function showControls() {
  clearTimeout(hide);
  viewer.classList.remove('idle');
  if (watching && playing) hide = window.setTimeout(() => viewer.classList.add('idle'), 2000);
}
function setWatch(on: boolean) {
  watching = on;
  viewer.classList.toggle('watching', on);
  for (const element of document.querySelectorAll<HTMLElement>('header, .score, .stems, #skins')) element.inert = on;
  watch.querySelector('span')!.textContent = on ? 'Exit' : 'Watch';
  watch.title = on ? 'Exit full screen (Esc)' : 'Watch full screen (F)';
  showControls();
  if (!on) {
    watch.focus({ preventScroll: true });
    followCue();
  }
}
watch.onclick = () => {
  if (watching) {
    if (document.fullscreenElement === viewer) void document.exitFullscreen();
    else setWatch(false);
    return;
  }
  setWatch(true);
  // The fixed, viewport-sized layout also works when native fullscreen is unavailable.
  if (document.fullscreenEnabled) void viewer.requestFullscreen().catch(() => {});
};
document.addEventListener('fullscreenchange', () => {
  if (watching && !document.fullscreenElement) setWatch(false);
});
viewer.addEventListener('pointermove', showControls);
viewer.addEventListener('pointerdown', showControls);
viewer.addEventListener('focusin', showControls);
window.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
  const key = event.key.toLowerCase();
  if (key === 'escape' && watching) {
    watch.click();
    return;
  }
  const nativeControl = event.target instanceof HTMLSelectElement || event.target instanceof HTMLInputElement;
  if (nativeControl && key !== 'k' && key !== 'f') return;
  if (key === ' ' || key === 'k' || key === 'f') {
    event.preventDefault();
    if (!event.repeat) (key === 'f' ? watch : play).click();
  } else if (key === 'arrowright' || key === 'arrowleft') {
    event.preventDefault();
    const backwards = key === 'arrowleft';
    const button = event.shiftKey ? (backwards ? earlier : later) : (backwards ? prev : next);
    button.click();
    showControls();
  }
});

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
  followCue();
}).observe(stage);
