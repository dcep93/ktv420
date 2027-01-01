import { isCinema } from './cinema/render';
import type { CombinedVisualizerType } from './combinedVisualizers';

/** Keep the playlist's scene clock running on its original canvas while
 * the next set of stems decodes. A seek or a paused rewind uses song time. */
export class SceneTravel {
  private offset = 0;
  private last?: { source: object; canvas: HTMLCanvasElement; time: number; wall: number; rate: number };
  private handoff?: { resume: boolean; until: number };

  get bridging() {
    return !!this.handoff;
  }

  bridge(resume = true, now = performance.now()) {
    if (!this.last?.canvas.isConnected) return;
    this.handoff = { resume, until: now + 8000 };
  }

  frame(
    type: CombinedVisualizerType,
    canvas: HTMLCanvasElement,
    position: number,
    playing: boolean,
    now: number,
    rate = 1,
    source: object = canvas,
  ) {
    const previous = this.last;
    if (this.handoff && previous) {
      const { resume, until } = this.handoff;
      // The same canvas now spans multiple songs, including repeated tracks.
      // Only a new set of stems can take over the clock.
      const waiting = previous.source === source || (resume && now < until && (!playing || position <= 0));
      if (resume && previous.wall < until) {
        const elapsed = Math.max(0, Math.min(now, until) - previous.wall);
        previous.time += previous.rate * Math.min(1 / 30, elapsed / 1000);
        previous.wall = Math.max(previous.wall, now);
      }
      if (waiting) {
        // Animated landscapes keep moving. Other scenes hold their last pixels.
        return resume && now < until && isCinema(type) ? previous.time : null;
      }
      this.offset = resume ? previous.time - position : 0;
      this.handoff = undefined;
    }
    const time = this.offset + position;
    this.last = { source, canvas, time, wall: now, rate };
    return time;
  }

  clear() {
    this.handoff = undefined;
    this.last = undefined;
    this.offset = 0;
  }
}
