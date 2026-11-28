#!/usr/bin/env python3
"""Render the verified remix -> gameplay -> remix intro, without a mock demo."""
import json
from pathlib import Path
import numpy as np
from scipy.signal import butter, sosfilt
from scipy.io import wavfile
import render
from match_intro import decode, verify, REMIX, GAME, RATE

ROOT = Path(__file__).resolve().parent


def smooth(value):
    value = np.clip(value, 0, 1)
    return value*value*(3-2*value)


def music_gain(clean, gameplay):
    filt = butter(3, [80, 10000], btype='bandpass', fs=RATE, output='sos')
    x = sosfilt(filt, clean.astype(float), axis=0)
    y = sosfilt(filt, gameplay.astype(float), axis=0)
    gain = float(np.sum(x*y)/np.sum(x*x))
    if not .05 < gain < 2:
        raise ValueError('Unexpected correlated-music gain; inspect the audio')
    return gain


def main():
    c = json.loads((ROOT/'edit.json').read_text())
    out = ROOT/'renders/full-intro'
    out.mkdir(parents=True, exist_ok=True)
    song, game = decode(REMIX), decode(GAME)
    opening_offset, opening_checks = verify(song, game)
    exit_offset, exit_checks = verify(song, game, [65,67,69,71,72,73,74,76], .20)
    if abs(opening_offset-exit_offset) > 2:
        raise ValueError('Timing drift between opening and exit; investigate before mixing')
    timing = render.timeline(c)
    warning = timing['gameplay_start']
    exit_time = timing['gameplay_end']
    total = timing['demo_start']
    clip_in, clip_out = c['gameplay']['source_in_seconds'], c['gameplay']['source_out_seconds']
    n = round(total*RATE)
    game_start = round((clip_in-warning)*RATE)
    song_start = game_start+opening_offset
    if min(game_start,song_start) < 0 or game_start+n > len(game) or song_start+n > len(song):
        raise ValueError('Configured intro exceeds available source audio')
    clean = song[song_start:song_start+n].astype(float)
    gameplay = game[game_start:game_start+n].astype(float)
    # Use exactly the accepted opening's estimation window and envelope.
    first_n = round((warning+5)*RATE)
    entrance_gain = music_gain(clean[:first_n], gameplay[:first_n])
    # Estimate music, excluding unrelated game sounds, near the outgoing seam.
    gain_window = slice(round((exit_time-4)*RATE), round((exit_time+2)*RATE))
    exit_gain = music_gain(clean[gain_window], gameplay[gain_window])
    transitions = c['transitions']
    enter_fade = float(transitions['entrance_audio_crossfade_seconds'])
    exit_fade = float(transitions['exit_audio_crossfade_seconds'])
    ending_fade = float(c['bridge']['audio_fade_out_seconds'])
    if not 0 < enter_fade < clip_out-clip_in or not 0 < exit_fade < clip_out-clip_in:
        raise ValueError('Crossfades must fit in the gameplay segment')
    if not 0 < ending_fade <= total-exit_time:
        raise ValueError('Ending fade must fit in the clean-music tail')
    time = np.arange(n)/RATE
    entering = smooth((time-warning)/enter_fade)
    leaving = smooth((time-(exit_time-exit_fade))/exit_fade)
    audio = (clean*entrance_gain*(1-entering[:,None])
             + gameplay*(entering*(1-leaving))[:,None]
             + clean*exit_gain*leaving[:,None])
    audio *= smooth(time/.12)[:,None]
    audio *= (1-smooth((time-(total-ending_fade))/ending_fade))[:,None]
    peak = float(np.max(np.abs(audio)))
    if peak >= .99:
        raise ValueError('Clipping risk; review levels before exporting')
    wavfile.write(out/'full-intro-audio.wav', RATE, audio.astype(np.float32))
    render.warning(c,out)
    w,h,_,fps = render.dimensions(c)
    vf = (f'fps={fps},scale={w}:{h}:force_original_aspect_ratio=decrease,'
          f'pad={w}:{h}:(ow-iw)/2:(oh-ih)/2,setsar=1')
    render.ff(['-ss',str(clip_in),'-i',GAME,'-t',str(clip_out-clip_in),'-vf',vf,
               '-an',*render.encoding(c),out/'gameplay.mp4'])
    render.card(c,out/'title.png',c['bridge']['text'],'')
    bridge_duration = total-exit_time
    title_out = min(.8,bridge_duration/2)
    render.ff(['-loop','1','-framerate',fps,'-i',out/'title.png','-t',str(bridge_duration),
               '-vf',f'fade=t=in:st=0:d=0.25,fade=t=out:st={bridge_duration-title_out}:d={title_out}',
               '-an',*render.encoding(c),out/'title.mp4'])
    manifest = out/'visuals.ffconcat'
    manifest.write_text("ffconcat version 1.0\nfile 'warning.mp4'\nfile 'gameplay.mp4'\nfile 'title.mp4'\n")
    render.ff(['-f','concat','-safe','1','-i',manifest,'-i',out/'full-intro-audio.wav',
               '-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','320k',
               '-t',str(total),'-movflags','+faststart',out/'full-intro.mp4'])
    report = {
        'source_url':'https://www.youtube.com/watch?v=c5osebFflSw',
        'sample_rate':RATE,'opening_offset_samples':opening_offset,'exit_offset_samples':exit_offset,
        'drift_samples':exit_offset-opening_offset,
        'gameplay_in_seconds':clip_in,'gameplay_out_seconds':clip_out,
        'remix_at_gameplay_in_seconds':clip_in+opening_offset/RATE,
        'remix_at_gameplay_out_seconds':clip_out+exit_offset/RATE,
        'clean_tail_end_seconds':clip_out+exit_offset/RATE+c['bridge']['duration_seconds'],
        'opening_checks':opening_checks,'exit_checks':exit_checks,
        'entrance_music_gain':entrance_gain,'exit_music_gain':exit_gain,
        'entrance_crossfade_seconds':enter_fade,'exit_crossfade_seconds':exit_fade,
        'ending_fade_seconds':ending_fade,'duration_seconds':total,'pcm_peak':peak,
        'timeline':timing,
        'output':'renders/full-intro/full-intro.mp4',
        'scope':'Full intro only; awaiting real demo and captions.'
    }
    (ROOT/'full-intro-alignment.json').write_text(json.dumps(report,indent=2)+'\n')
    print(json.dumps({k:v for k,v in report.items() if not k.endswith('_checks')},indent=2))


if __name__ == '__main__':
    main()
