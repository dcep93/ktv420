// The pinned stereo Stretch configuration reports input + output latency
// equal to one analysis block. VoiceShift also stages one chunk of I/O.
export const shiftChunk = 128;
export const shiftBlock = (rate: number) => Math.round(rate * .058);
export const harmonyFrames = (rate: number) => shiftBlock(rate) + shiftChunk;
