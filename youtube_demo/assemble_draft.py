#!/usr/bin/env python3
"""Render the editable full demo locally. Media and renders stay git-ignored."""
import json
import math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageOps
from scipy.io import wavfile
import render
from full_intro import smooth, music_gain
from match_intro import decode, verify, REMIX, GAME, RATE

ROOT = Path(__file__).resolve().parent
OUT = ROOT / 'renders/full-draft'
FONT = '/System/Library/Fonts/Supplemental/Arial.ttf'
BOLD = '/System/Library/Fonts/Supplemental/Arial Bold.ttf'


def write_json(path, data):
    path.write_text(json.dumps(data, indent=2) + '\n')


def wrapped_lines(text, font, width):
    d = ImageDraw.Draw(Image.new('RGB', (1, 1)))
    lines = []
    for paragraph in text.split('\n'):
        line = ''
        for word in paragraph.split():
            candidate = (line + ' ' + word).strip()
            if d.textlength(candidate, font=font) > width and line:
                lines.append(line)
                line = word
            else:
                line = candidate
        lines.append(line)
    return lines


def text_box(im, text, box, size, color='#f6f4ff', font_path=FONT, centered=False):
    x, y, right, bottom = box
    font = ImageFont.truetype(font_path, size)
    lines = wrapped_lines(text, font, right-x)
    line_h = math.ceil(size * 1.3)
    if len(lines)*line_h > bottom-y:
        raise ValueError(f'Text overflows at {size}px: {text}')
    d = ImageDraw.Draw(im)
    top = y + ((bottom-y)-len(lines)*line_h)/2
    for line in lines:
        px = (x+right-d.textlength(line,font=font))/2 if centered else x
        d.text((px, top), line, fill=color, font=font, anchor='lt')
        top += line_h


def canvas(c, text='', image=False, left_only=False):
    w, h, left, margin = c['width'], c['height'], c['left_column_width'], c['text_margin']
    im = Image.new('RGB', (left if left_only else w, h), 'black')
    text_box(im, text, (margin, 80, left-margin, h-80), c['text_font_size'])
    if image:
        picture = ImageOps.exif_transpose(Image.open(ROOT/c['wrapped_source'])).convert('RGB')
        picture.thumbnail((w-left-96, h-112), Image.Resampling.LANCZOS)
        im.paste(picture, (left+(w-left-picture.width)//2, (h-picture.height)//2))
    return im


def encoding(c):
    return ['-c:v','libx264','-preset','veryfast','-crf','18','-threads','4',
            '-pix_fmt','yuv420p','-r',str(c['fps']),'-video_track_timescale','90000',
            '-movflags','+faststart']


def still(c, name, duration, fade=0):
    args = ['-loop','1','-framerate',str(c['fps']),'-i',OUT/f'{name}.png',
            '-t',str(duration),'-an']
    if fade:
        args += ['-vf',f'fade=t=in:st=0:d={fade}']
    render.ff([*args,*encoding(c),OUT/f'{name}.mp4'])


def main():
    c = json.loads((ROOT/'draft-edit.json').read_text())
    captions = json.loads((ROOT/'captions.json').read_text())
    OUT.mkdir(parents=True, exist_ok=True)
    w,h,left,fps = (c[k] for k in ['width','height','left_column_width','fps'])
    source = ROOT/c['demo_source']
    info = render.probe(source)
    if not any(s['codec_type']=='audio' for s in info['streams']):
        raise ValueError('Demo must contain recorded music audio')
    duration = float(next(s for s in info['streams'] if s['codec_type']=='video')['duration'])
    demo_duration = math.ceil(duration*fps)/fps
    intervals = render.caption_intervals(captions, demo_duration)
    warn = c['warning']['duration']
    gin,gout = c['gameplay']['in'],c['gameplay']['out']
    game_duration = gout-gin
    reflection_duration = sum(r['duration'] for r in c['reflection'])
    gameplay_end = warn+game_duration
    music_end = gameplay_end+reflection_duration
    demo_start = music_end+c['thumbnail_duration']
    total = demo_start+demo_duration
    # Build all static assets first; fail on overflowing text before encoding.
    warning = Image.new('RGB',(w,h),'black')
    text_box(warning,'SPOILER WARNING',(140,210,w-140,310),54,c['pink'],BOLD,True)
    text_box(warning,c['warning']['text'],(220,350,w-220,740),48,centered=True)
    warning.save(OUT/'warning.png')
    for i,row in enumerate(c['reflection']):
        canvas(c,row['text'],row['image']).save(OUT/f'reflection-{i}.png')
    thumbnail = Image.new('RGB',(w,h),'black')
    d=ImageDraw.Draw(thumbnail)
    f=ImageFont.truetype(c['thumbnail_font'],c['thumbnail_font_size'])
    d.text((w/2,h/2),'ktv420',font=f,fill=c['pink'],anchor='mm')
    thumbnail.save(OUT/'thumbnail.png')
    listing=['ffconcat version 1.0']
    for i,(length,text) in enumerate(intervals):
        canvas(c,text,left_only=True).save(OUT/f'caption-{i}.png')
        listing += [f"file 'caption-{i}.png'",f'duration {length:.9f}']
    listing += [f"file 'caption-{len(intervals)-1}.png'"]
    (OUT/'captions.ffconcat').write_text('\n'.join(listing)+'\n')
    print('Layout assets validated; building aligned audio.',flush=True)
    song,game=decode(REMIX),decode(GAME)
    offset,opening_checks=verify(song,game)
    exit_offset,exit_checks=verify(song,game,[65,67,69,71,72,73,74,76],.20)
    if abs(offset-exit_offset)>2:
        raise ValueError('Audio alignment drift')
    # Retain the previously accepted gain measurement, independent of warning length.
    opening_game=round((gin-5)*RATE)
    entrance_gain=music_gain(song[opening_game+offset:opening_game+offset+10*RATE],
                             game[opening_game:opening_game+10*RATE])
    exit_start,exit_end=round((gout-4)*RATE),round((gout+2)*RATE)
    exit_gain=music_gain(song[exit_start+offset:exit_end+offset],game[exit_start:exit_end])
    n=round(music_end*RATE)
    song_start=round((gin-warn)*RATE)+offset
    if song_start<0 or song_start+n>len(song):
        raise ValueError('Warning/reflection exceeds clean music source')
    clean=song[song_start:song_start+n].astype(np.float32)
    game_track=np.zeros_like(clean)
    # Only the game segment and entrance crossfade are needed from this source.
    a,b=round(warn*RATE),round(gameplay_end*RATE)
    game_track[a:b]=game[round(gin*RATE):round(gout*RATE)]
    t=np.arange(n)/RATE
    entering=smooth((t-warn)/.15)
    leaving=smooth((t-(gameplay_end-.3))/.3)
    music=(clean*entrance_gain*(1-entering[:,None])+
           game_track*(entering*(1-leaving))[:,None]+
           clean*exit_gain*leaving[:,None])
    music*=smooth(t/.12)[:,None]
    music*=(1-smooth((t-(music_end-c['music_fade_out']))/c['music_fade_out']))[:,None]
    demo_audio=decode(source)
    demo_source_peak=float(np.max(np.abs(demo_audio)))
    demo_gain=min(1.0, .85 / max(demo_source_peak, 1e-12))
    demo_audio=demo_audio*demo_gain
    audio=np.zeros((round(total*RATE),2),dtype=np.float32)
    audio[:n]=music
    start=round(demo_start*RATE)
    used=min(len(demo_audio),len(audio)-start)
    audio[start:start+used]=demo_audio[:used]
    fade_samples=min(round(c['demo_end_fade']*RATE),used)
    audio[start+used-fade_samples:start+used]*=np.linspace(1,0,fade_samples)[:,None]
    peak=float(np.max(np.abs(audio)))
    if peak>=1:
        raise ValueError(f'Audio clipping: {peak}')
    wavfile.write(OUT/'soundtrack.wav',RATE,audio)
    print('Audio aligned; rendering warning and gameplay.',flush=True)
    still(c,'warning',warn,c['warning']['fade_in'])
    render.ff(['-ss',str(gin),'-i',GAME,'-t',str(game_duration),'-vf',
        f'fps={fps},scale={w}:{h}:force_original_aspect_ratio=decrease,pad={w}:{h}:(ow-iw)/2:(oh-ih)/2,setsar=1',
        '-an',*encoding(c),OUT/'gameplay.mp4'])
    for i,row in enumerate(c['reflection']):
        still(c,f'reflection-{i}',row['duration'],.25)
    still(c,'thumbnail',c['thumbnail_duration'])
    print('Rendering full screen recording with left captions.',flush=True)
    right=w-left
    graph=(f'[0:v:0]setpts=PTS-STARTPTS,fps={fps},'
       f'scale={right-64}:{h-64}:force_original_aspect_ratio=decrease:force_divisible_by=2,'
       f'pad={right}:{h}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,'
       f'tpad=stop_mode=clone:stop_duration=0.1[picture];'
       f'[1:v]fps={fps},setsar=1[text];[text][picture]hstack=inputs=2:shortest=1,'
       f'fade=t=out:st={demo_duration-c["demo_end_fade"]}:d={c["demo_end_fade"]}[v]')
    render.ff(['-i',source,'-f','concat','-safe','1','-i',OUT/'captions.ffconcat',
        '-filter_complex_threads','2','-filter_complex',graph,'-map','[v]',
        '-t',str(demo_duration),'-an',*encoding(c),OUT/'demo.mp4'])
    segments=['warning','gameplay']+[f'reflection-{i}' for i in range(len(c['reflection']))]+['thumbnail','demo']
    (OUT/'sequence.ffconcat').write_text('ffconcat version 1.0\n'+''.join(f"file '{s}.mp4'\n" for s in segments))
    render.ff(['-f','concat','-safe','1','-i',OUT/'sequence.ffconcat','-i',OUT/'soundtrack.wav',
       '-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','320k',
       '-t',str(total),'-movflags','+faststart',OUT/'ktv420-draft-v1.mp4'])
    report={'output':'renders/full-draft/ktv420-draft-v1.mp4','duration':total,
       'demo_source_duration':duration,'demo_rendered_duration':demo_duration,
       'timeline':{'warning':0,'gameplay':warn,'reflection':gameplay_end,
                   'thumbnail':music_end,'demo':demo_start},
       'columns':{'left':left,'right':right},'pcm_peak':peak,
       'demo_source_peak':demo_source_peak,'demo_gain_db':20*math.log10(demo_gain),'offset_samples':offset,
       'exit_offset_samples':exit_offset,'drift_samples':exit_offset-offset,
       'entrance_gain':entrance_gain,'exit_gain':exit_gain,
       'opening_checks':opening_checks,'exit_checks':exit_checks,
       'caption_timestamps':'Relative to demo start; initial editorial estimates.'}
    write_json(ROOT/'draft-report.json',report)
    print(json.dumps({k:v for k,v in report.items() if not k.endswith('checks')},indent=2),flush=True)


if __name__=='__main__':
    main()
