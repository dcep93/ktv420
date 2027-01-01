import { isCinema, moveCinema } from './cinema/render';
import { copyVisualizerSize } from './canvas';
import { drawCombinedVisualizer, type CombinedVisualizerType } from './combinedVisualizers';

/** This clock belongs to one playlist view. Only a real next/previous transition
 * carries it over. Regular loads, replays and explicit seeks use song time. */
export class SceneTravel {
  private offset = 0;
  private handoff?: { overlay: HTMLCanvasElement; advance: (now: number) => number; stop: () => void; resume: boolean; until: number };
  private last?: { type: CombinedVisualizerType; canvas: HTMLCanvasElement; time: number; wall: number; rate: number };

  get bridging() {
    return !!this.handoff;
  }

  // While the record loads the overlay lives outside the old player. Once
  // the new panel mounts, its own bounds should govern scrolling and zoom.
  attach(canvas: HTMLCanvasElement) {
    const host = this.handoff?.overlay.parentElement;
    if (!host || canvas === this.last?.canvas) return;
    const layer = canvas.parentElement?.querySelector('.scene-world');
    if (!layer) return;
    Object.assign(host.style, { position: 'absolute', inset: '0', width: '100%', height: '100%' });
    layer.append(host);
  }

  frame(
    type: CombinedVisualizerType,
    canvas: HTMLCanvasElement,
    position: number,
    playing: boolean,
    now: number,
    rate = 1,
  ) {
    if (this.handoff) {
      // React can deliver one last frame from the old player after playback ends.
      // The new player also reports playing while audio is still scheduled at zero.
      if (canvas === this.last?.canvas) return null;
      if (this.handoff.resume && now < this.handoff.until && (!playing || position <= 0)) return null;
      this.offset = this.handoff.resume ? this.handoff.advance(now) - position : 0;
      if (this.handoff.resume) moveCinema(this.handoff.overlay, canvas);
      this.handoff.stop();
      this.handoff = undefined;
    }
    const time = this.offset + position;
    this.last = { type, canvas, time, wall: now, rate };
    return time;
  }
  clear() {
    this.handoff?.stop();
    this.handoff = undefined;
    this.last = undefined;
    this.offset = 0;
  }
  bridge(resume = true) {
    const current = this.last;
    if (!current?.canvas.isConnected || this.handoff) return;
    const { type, canvas, rate } = current;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1 || rect.bottom < 0 || rect.top >= window.innerHeight) return;
    const start = performance.now();
    let { time, wall } = current;
    // Use one clock for both callbacks. A late frame should not send the car
    // racing ahead to make up for time spent loading the song.
    const advance = (now: number) => {
      time += rate * Math.min(1 / 30, Math.max(0, now - wall) / 1000);
      wall = Math.max(now, wall);
      return time;
    };
    const host = document.createElement('div');
    Object.assign(host.style, {
      position: 'fixed',
      margin: '0',
      border: '0',
      borderRadius: getComputedStyle(canvas).borderRadius,
      left: rect.left + 'px',
      top: rect.top + 'px',
      width: rect.width + 'px',
      height: rect.height + 'px',
      isolation: 'isolate',
      overflow: 'hidden',
      pointerEvents: 'none',
      zIndex: '31',
      background: '#100e12',
    });
    host.className = 'combined-visualizer scene-bridge';
    const sky = document.createElement('div');
    sky.className = 'scene-world';
    const next = document.createElement('canvas');
    next.style.borderRadius = host.style.borderRadius;
    next.style.height = '100%';
    next.style.width = '100%';
    host.append(sky, next);
    document.body.append(host);
    const cinema = isCinema(type);
    copyVisualizerSize(canvas, next);
    if (cinema) moveCinema(canvas, next);
    else next.getContext('2d')?.drawImage(canvas, 0, 0, next.width, next.height);
    let id = 0;
    const stop = () => {
      cancelAnimationFrame(id);
      host.remove();
    };
    const until = start + 8000;
    this.handoff = { overlay: next, advance, stop, resume, until };
    const move = (now: number) => {
      // Stop animating a slow load, but never reveal an empty canvas.
      // The incoming player's first draw releases the last frame.
      if (now >= until) return;
      if (!document.hidden && cinema) drawCombinedVisualizer(type, next, [], advance(now), true);
      if (resume) id = requestAnimationFrame(move);
    };
    move(start);
  }
}
