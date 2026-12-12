import { isCinema } from './cinema/render';
import { resizeVisualizer } from './canvas';
import { drawCombinedVisualizer, type CombinedVisualizerType } from './combinedVisualizers';

/** This clock belongs to one playlist view. Only a real next/previous transition
 * carries it over. Regular loads, replays and explicit seeks use song time. */
export class SceneTravel {
  private offset = 0;
  private handoff?: { time: number; wall: number; stop: () => void };
  private last?: { type: CombinedVisualizerType; canvas: HTMLCanvasElement; time: number };
  frame(type: CombinedVisualizerType, canvas: HTMLCanvasElement, position: number, playing: boolean, now: number) {
    if (this.handoff) {
      if (!playing && now - this.handoff.wall < 8000) return null;
      this.offset = this.handoff.time + (now - this.handoff.wall) / 1000 - position;
      this.handoff.stop();
      this.handoff = undefined;
    }
    const time = this.offset + position;
    this.last = { type, canvas, time };
    return time;
  }
  clear() {
    this.handoff?.stop();
    this.handoff = undefined;
    this.last = undefined;
    this.offset = 0;
  }
  bridge() {
    const current = this.last;
    if (!current?.canvas.isConnected || this.handoff) return;
    const { type, canvas, time } = current;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1 || rect.bottom < 0 || rect.top >= window.innerHeight) return;
    const wall = performance.now();
    const host = document.createElement('div');
    Object.assign(host.style, {
      position: 'fixed',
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
    host.style.margin = '0';
    const sky = document.createElement('div');
    sky.className = 'scene-world';
    const next = document.createElement('canvas');
    next.style.height = '100%';
    next.style.width = '100%';
    host.append(sky, next);
    document.body.append(host);
    const cinema = isCinema(type);
    if (cinema) next.dataset.cinema = 'true';
    resizeVisualizer(next);
    next.getContext('2d')?.drawImage(canvas, 0, 0, next.width, next.height);
    let id = 0;
    const stop = () => {
      cancelAnimationFrame(id);
      host.remove();
    };
    this.handoff = { time, wall, stop };
    const move = (now: number) => {
      if (now - wall >= 8000) {
        this.clear();
        return;
      }
      if (!document.hidden && cinema) drawCombinedVisualizer(type, next, [], time + (now - wall) / 1000, true);
      id = requestAnimationFrame(move);
    };
    move(wall);
  }
}
