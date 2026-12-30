import { LeadAnalysis } from './leadAnalysis';
let analysis: LeadAnalysis;
self.onmessage = ({ data }) => {
  analysis ??= new LeadAnalysis(data.rate);
  const result = analysis.analyze(data.channels, data.start, data.first, data.count);
  self.postMessage(result, { transfer: [result.buffer] });
};
