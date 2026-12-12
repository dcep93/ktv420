import { analyzeMusic, type MusicSample } from './songAnalysis';

self.onmessage = ({ data }: MessageEvent<MusicSample>) => self.postMessage(analyzeMusic(data));
