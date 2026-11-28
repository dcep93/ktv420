#!/usr/bin/env python3
"""Verify the matching remix and render only warning -> first five gameplay seconds."""
import json
import subprocess
from pathlib import Path
import numpy as np
from scipy.signal import butter, sosfilt, correlate
from scipy.io import wavfile
import render

ROOT = Path(__file__).resolve().parent
RATE = 48000
REMIX = ROOT/'media/remix-c5osebFflSw.webm'
GAME = ROOT/'media/gameplay-huf7ooB43m0-sdr.mp4'


def decode(path):
    # Decode from the beginning, then trim by integer samples. Fractional input
    # seeks into compressed Opus introduced a submillisecond shift in this source.
    raw = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', str(path), '-vn',
        '-ac', '2', '-ar', str(RATE), '-f', 'f32le', '-'])
    return np.frombuffer(raw, dtype='<f4').reshape(-1, 2)


def verify(song, game, times=None, min_correlation=.35):
    candidates = []
    filt = butter(3, [400, 8000], btype='bandpass', fs=RATE, output='sos')
    for t in (times if times is not None else [35, 37, 39, 40, 41, 43, 45]):
        for channel in [0, 1]:
            query = game[t*RATE:(t+2)*RATE, channel].astype(float)
            start = round((t+110.708375-.02)*RATE)
            reference = song[start:start+len(query)+round(.04*RATE), channel].astype(float)
            query = sosfilt(filt, query)
            reference = sosfilt(filt, reference)
            n = len(query)
            cross = correlate(reference, query, mode='valid', method='fft')
            energy = np.r_[0, np.cumsum(reference**2)]
            score = cross/np.sqrt(np.maximum(energy[n:]-energy[:-n], 1e-12)*np.sum(query**2))
            i = int(np.argmax(score))
            candidates.append({'gameplay_seconds': t, 'channel': channel,
                'offset_samples': start+i-t*RATE, 'correlation': float(score[i])})
    offsets = [c['offset_samples'] for c in candidates]
    if max(offsets)-min(offsets) > 2 or min(c['correlation'] for c in candidates) < min_correlation:
        raise ValueError('Independent windows do not support a consistent match; do not render.')
    return int(round(float(np.median(offsets)))), candidates


def main():
    config = json.loads((ROOT/'edit.json').read_text())
    out = ROOT/'renders'/'matched-intro'
    out.mkdir(parents=True, exist_ok=True)
    song, game = decode(REMIX), decode(GAME)
    offset, evidence = verify(song, game)
    warning_duration = config['warning']['duration_seconds']
    game_in = config['gameplay']['source_in_seconds']
    duration = warning_duration+5
    game_start = round((game_in-warning_duration)*RATE)
    song_start = game_start+offset
    n = round(duration*RATE)
    if min(game_start, song_start) < 0 or game_start+n > len(game) or song_start+n > len(song):
        raise ValueError('Lead-in does not fit available source material')
    clean = song[song_start:song_start+n].astype(float)
    gameplay = game[game_start:game_start+n].astype(float)
    # Estimate the correlated MUSIC component, rather than raising clean music
    # to the combined loudness of music, engine noise and dialogue.
    filt = butter(3, [80, 10000], btype='bandpass', fs=RATE, output='sos')
    x, y = sosfilt(filt, clean, axis=0), sosfilt(filt, gameplay, axis=0)
    gain = float(np.sum(x*y)/np.sum(x*x))
    if not .05 < gain < 2:
        raise ValueError('Unexpected music gain; inspect sources before rendering')
    time = np.arange(n)/RATE
    crossfade = .15
    blend = np.clip((time-warning_duration)/crossfade, 0, 1)
    blend = blend*blend*(3-2*blend)
    audio = clean*gain*(1-blend[:, None])+gameplay*blend[:, None]
    opening = np.clip(time/.12, 0, 1)
    audio *= (opening*opening*(3-2*opening))[:, None]
    if np.max(np.abs(audio)) >= .99:
        raise ValueError('Unexpected clipping; review levels')
    wavfile.write(out/'intro-audio.wav', RATE, audio.astype(np.float32))
    # Keep the real warning, not lorem ipsum: only the first 10s are under review.
    render.warning(config, out)
    w,h,_,fps = render.dimensions(config)
    vf = (f'fps={fps},scale={w}:{h}:force_original_aspect_ratio=decrease,'
          f'pad={w}:{h}:(ow-iw)/2:(oh-ih)/2,setsar=1')
    render.ff(['-ss', str(game_in), '-i', GAME, '-t', '5', '-vf', vf, '-an',
               *render.encoding(config), out/'gameplay.mp4'])
    (out/'visuals.ffconcat').write_text("ffconcat version 1.0\nfile 'warning.mp4'\nfile 'gameplay.mp4'\n")
    render.ff(['-f', 'concat', '-safe', '1', '-i', out/'visuals.ffconcat', '-i', out/'intro-audio.wav',
               '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '320k',
               '-t', str(duration), '-movflags', '+faststart', out/'intro-10s.mp4'])
    info = json.loads((ROOT/'media/remix-c5osebFflSw.info.json').read_text())
    report = {
        'scope': 'Verified opening only. The gameplay exit at 1:13 is not part of this check.',
        'matching_source_url': 'https://www.youtube.com/watch?v=c5osebFflSw',
        'matching_source_title': info['title'],
        'original_standard_song_url': 'https://www.youtube.com/watch?v=w7NVsXefLnA',
        'conclusion': 'The uploader-linked remix contains a consistent waveform match to the gameplay. Use this remix instead of the standard-song upload for the opening.',
        'sample_rate': RATE, 'remix_minus_gameplay_samples': offset,
        'remix_minus_gameplay_seconds': offset/RATE,
        'gameplay_in_seconds': game_in, 'remix_at_gameplay_in_seconds': game_in+offset/RATE,
        'clean_lead_in_start_seconds': song_start/RATE,
        'warning_duration_seconds': warning_duration,
        'music_gain': gain, 'music_gain_db': float(20*np.log10(gain)),
        'crossfade_seconds': crossfade, 'duration_seconds': duration,
        'verification': evidence,
        'limits': 'Different game sound/dialogue/mix processing remains audible; this verifies musical timing, not identical total audio. Recording attribution follows the uploader title.'
    }
    (ROOT/'opening-alignment.json').write_text(json.dumps(report, indent=2)+'\n')
    print(json.dumps({k:v for k,v in report.items() if k != 'verification'}, indent=2))


if __name__ == '__main__':
    main()
