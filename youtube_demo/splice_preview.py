#!/usr/bin/env python3
"""Render two local listening drafts with actual gameplay and lorem ipsum cards."""
import copy
import json
import subprocess
from pathlib import Path
import numpy as np
from scipy.io import wavfile
import render

ROOT = Path(__file__).resolve().parent
RATE = 48000


def audio(path, start, duration):
    if start < 0:
        raise ValueError('Warning exceeds available song lead-in; choose an earlier musical lead-in.')
    raw = subprocess.check_output(['ffmpeg', '-v', 'error', '-ss', str(start), '-i', str(path),
        '-t', str(duration), '-vn', '-ac', '2', '-ar', str(RATE), '-f', 'f32le', '-'])
    data = np.frombuffer(raw, dtype='<f4').reshape(-1, 2).copy()
    needed = round(duration*RATE)
    if len(data) < needed-2:
        raise ValueError(f'Audio source is too short: {path}')
    return np.pad(data[:needed], ((0, max(0, needed-len(data))), (0, 0)))


def smooth(value):
    v = np.clip(value, 0, 1)
    return v*v*(3-2*v)


def main():
    c = json.loads((ROOT/'edit.json').read_text())
    p = json.loads((ROOT/'splice-preview.json').read_text())
    if p['song_at_gameplay_out_seconds'] is None:
        raise ValueError('Only the opening is verified. Run match_intro.py; establish the exit anchor before rebuilding a full draft.')
    out = ROOT/'renders'/'splice'
    out.mkdir(parents=True, exist_ok=True)
    preview = copy.deepcopy(c)
    preview['warning']['heading'] = p['warning_heading']
    preview['warning']['text'] = p['warning_text']
    t = render.timeline(c)
    w = t['gameplay_start']
    end = t['gameplay_end']
    total = t['demo_start']
    clip_in = c['gameplay']['source_in_seconds']
    clip_duration = end-w
    cross = p['audio_crossfade_seconds']
    if not 0 < cross < min(w, clip_duration/2, total-end):
        raise ValueError('Crossfade must fit inside the segments')
    gamefile = ROOT/p['gameplay_file']
    songfile = ROOT/c['music']['audio_source_file']

    render.warning(preview, out)
    picture_fade = p['picture_fade_seconds']
    filters = (f'fps=30,scale=1920:1080:force_original_aspect_ratio=decrease,'
               f'pad=1920:1080:(ow-iw)/2:(oh-ih)/2,setsar=1,'
               f'fade=t=in:st=0:d={picture_fade},'
               f'fade=t=out:st={clip_duration-picture_fade}:d={picture_fade}')
    render.ff(['-ss', str(clip_in), '-i', gamefile, '-t', str(clip_duration),
               '-vf', filters, '-an', *render.encoding(c), out/'gameplay.mp4'])
    render.card(c, out/'bridge.png', 'ktv420', p['bridge_text'], 'DEMO FOLLOWS')
    render.still_video(c, out/'bridge.png', total-end, out/'bridge.mp4', picture_fade)
    # Reuse the clearly labelled mock screen, not invented app footage.
    if not (ROOT/'renders'/'demo-placeholder.png').exists():
        render.preview(c, ROOT/'renders')
    render.still_video(c, ROOT/'renders'/'demo-placeholder.png', p['demo_placeholder_seconds'], out/'demo-source.mp4')
    render.demo(c, out/'demo-source.mp4', p['captions'], out/'demo.mp4', True)
    parts = ['warning.mp4', 'gameplay.mp4', 'bridge.mp4', 'demo.mp4']
    manifest = out/'visuals.ffconcat'
    manifest.write_text('ffconcat version 1.0\n'+''.join(f"file '{name}'\n" for name in parts))
    render.ff(['-f', 'concat', '-safe', '1', '-i', manifest, '-c', 'copy', out/'visuals.mp4'])

    # Independent song anchors let us trial the entrance and exit without assuming
    # the game soundtrack has the same processing/arrangement throughout.
    clean_a = audio(songfile, p['song_at_gameplay_in_seconds']-w, total)
    clean_b = audio(songfile, p['song_at_gameplay_out_seconds']-end, total)
    game = audio(gamefile, clip_in-w, total)
    times = np.arange(len(game))/RATE
    stats = {}
    gains = []
    for label, boundary, clean in [('entrance', w, clean_a), ('exit', end, clean_b)]:
        region = slice(round((boundary-.5)*RATE), round((boundary+.5)*RATE))
        rms_clean = float(np.sqrt(np.mean(clean[region]**2)))
        rms_game = float(np.sqrt(np.mean(game[region]**2)))
        gain = float(np.clip(rms_game/max(rms_clean, 1e-9), .1, 3))
        gains.append(gain)
        stats[label] = {'source_rms': rms_clean, 'gameplay_rms': rms_game, 'clean_gain': gain}
    # All switches are within the selected footage, preserving exact 40-73 visuals.
    enter = smooth((times-w)/cross)
    leave = smooth((times-(end-cross))/cross)
    game_weight = enter*(1-leave)
    mixed = (clean_a*gains[0]*(1-enter)[:, None] + game*game_weight[:, None]
             + clean_b*gains[1]*leave[:, None])
    continuous = clean_a * np.interp(times, [w, end], gains)[:, None]
    opening = smooth(times/p['opening_audio_fade_seconds'])
    ending = 1-smooth((times-(total-c['bridge']['audio_fade_out_seconds']))/c['bridge']['audio_fade_out_seconds'])
    envelope = (opening*ending)[:, None]
    full_duration = total+p['demo_placeholder_seconds']
    for name, data in [('gameplay-audio-splice', mixed), ('continuous-song', continuous)]:
        data *= envelope
        peak = float(np.max(np.abs(data)))
        gain = min(1, .95/max(peak, 1e-9))
        data *= gain
        stats[name] = {'peak_before_headroom': peak, 'global_gain': gain,
                       'peak_after_headroom': float(np.max(np.abs(data))),
                       'intro_duration': total, 'full_duration': full_duration}
        wav = out/(name+'.wav')
        wavfile.write(wav, RATE, data.astype(np.float32))
        render.ff(['-i', out/'visuals.mp4', '-i', wav, '-map', '0:v:0', '-map', '1:a:0',
                   '-c:v', 'copy', '-af', 'apad', '-c:a', 'aac', '-b:a', '320k', '-ar', RATE,
                   '-t', str(full_duration), '-movflags', '+faststart', out/(name+'.mp4')])
    stats['alignment_status'] = p['alignment_status']
    (out/'measurements.json').write_text(json.dumps(stats, indent=2)+'\n')
    print(json.dumps(stats, indent=2))
    print('Drafts ready:', out)


if __name__ == '__main__':
    main()
