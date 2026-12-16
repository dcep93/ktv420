#!/usr/bin/env python3
"""Render the editable full demo locally. Media and renders stay git-ignored."""
import json
import math
import re
import subprocess
from pathlib import Path
import numpy as np
from PIL import Image, ImageColor, ImageDraw, ImageFont, ImageOps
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


def wrapped_lines(text, font, width, bold=''):
    """Wrap by measured font runs, including punctuation beside bold phrases."""
    if bold and text.count(bold) != 1:
        raise ValueError(f'Expected one occurrence of bold phrase: {bold}')
    start = text.find(bold)
    end = start + len(bold)
    heavy = ImageFont.truetype(BOLD, font.size) if bold else font

    def runs(a, b):
        cuts = [a] + [i for i in (start, end) if a < i < b] + [b]
        return [(text[l:r], heavy if start <= l < end else font)
                for l, r in zip(cuts, cuts[1:])]

    lines = []
    offset = 0
    for paragraph in text.split('\n'):
        line = []
        left = offset
        for word in re.finditer(r'\S+', paragraph):
            right = offset + word.end()
            candidate = runs(left, right)
            if line and sum(f.getlength(s) for s,f in candidate) > width:
                lines.append(line)
                left = offset + word.start()
                line = runs(left, right)
            else:
                line = candidate
        lines.append(line)
        offset += len(paragraph) + 1
    return lines


def text_box(im, text, box, size, color='#f6f4ff', font_path=FONT, centered=False, spacing=1.3, bold=''):
    x, y, right, bottom = box
    font = ImageFont.truetype(font_path, size)
    lines = wrapped_lines(text, font, right-x, bold)
    line_h = math.ceil(size * spacing)
    if len(lines)*line_h > bottom-y:
        raise ValueError(f'Text overflows at {size}px: {text}')
    d = ImageDraw.Draw(im)
    top = y + ((bottom-y)-len(lines)*line_h)/2
    for line in lines:
        px = (x+right-sum(f.getlength(s) for s,f in line))/2 if centered else x
        baseline = top - min((f.getbbox(s, anchor='ls')[1] for s,f in line), default=0)
        for s,f in line:
            d.text((px, baseline), s, fill=color, font=f, anchor='ls')
            px += f.getlength(s)
        top += line_h


def canvas(c, text='', image=False, left_only=False, bold=''):
    w, h, left, margin = c['width'], c['height'], c['left_column_width'], c['text_margin']
    im = Image.new('RGB', (left if left_only else w, h), 'black')
    text_box(im, text, (margin, 64, left-margin, h-132), c['text_font_size'],
             spacing=c['text_line_spacing'], bold=bold)
    if image:
        picture = ImageOps.exif_transpose(Image.open(ROOT/c['wrapped_source'])).convert('RGB')
        picture.thumbnail((w-left-96, h-112), Image.Resampling.LANCZOS)
        im.paste(picture, (left+(w-left-picture.width)//2, (h-picture.height)//2))
    return im


def encoding(c):
    return ['-c:v','libx264','-preset','veryfast','-crf','18','-threads','4',
            '-pix_fmt','yuv420p','-r',str(c['fps']),'-video_track_timescale','90000',
            '-movflags','+faststart']


def still(c, name, duration, fade=0, fade_out=0):
    args = ['-loop','1','-framerate',str(c['fps']),'-i',OUT/f'{name}.png',
            '-t',str(duration),'-an']
    filters=[]
    if fade:
        filters.append(f'fade=t=in:st=0:d={fade}')
    if fade_out:
        filters.append(f'fade=t=out:st={duration-fade_out}:d={fade_out}')
    if filters:
        args += ['-vf', ','.join(filters)]
    render.ff([*args,*encoding(c),OUT/f'{name}.mp4'])


def reflection(c, i, row):
    name=f'reflection-{i}'
    if not row['image']:
        still(c,name,row['duration'],.25,row.get('fade_out',0))
        return
    # Crossfade the picture independently while both text paragraphs stay visible.
    canvas(c,row['text']).save(OUT/f'{name}-text.png')
    start=row['image_fade_start']
    duration=row['image_fade_duration']
    filters=(f'[0:v][1:v]blend=all_expr='
             f"'A*(1-clip((T-{start})/{duration},0,1))+B*clip((T-{start})/{duration},0,1)'[mix];"
             f'[mix]fade=t=in:st=0:d=0.25,'
             f'fade=t=out:st={row["duration"]-row["fade_out"]}:d={row["fade_out"]}[v]')
    render.ff(['-loop','1','-framerate',str(c['fps']),'-i',OUT/f'{name}-text.png',
               '-loop','1','-framerate',str(c['fps']),'-i',OUT/f'{name}.png',
               '-filter_complex_threads','2','-filter_complex',filters,'-map','[v]',
               '-t',str(row['duration']),'-an',*encoding(c),OUT/f'{name}.mp4'])


def clock_frame(c, remaining, opacity=1):
    clock=c['clock']
    size=clock['size']
    scale=3
    im=Image.new('RGB',(size*scale,size*scale),'black')
    d=ImageDraw.Draw(im)
    mid=size*scale/2
    radius=clock['radius']*scale
    box=(mid-radius,mid-radius,mid+radius,mid+radius)
    color=lambda value: tuple([round(value*opacity)]*3)
    d.ellipse(box,outline=color(38),width=clock['stroke_width']*scale)
    if remaining>0:
        d.arc(box,start=-90+360*(1-remaining),end=270,
              fill=color(155),width=clock['stroke_width']*scale)
    r=7*scale
    d.polygon([(mid,mid-r),(mid+r,mid),(mid,mid+r),(mid-r,mid)],fill=color(78))
    return im.resize((size,size),Image.Resampling.LANCZOS)


def slide_frames(slides, fps, total):
    """Use the same frame boundaries for the clock and the color reset."""
    for frame in range(round(total*fps)):
        t=frame/fps
        slide=next((s for s in slides if s['start']<=t<s['end']),None)
        if slide is None:
            yield None, 0, 0, 0
            continue
        elapsed=t-slide['start']
        span=slide['end']-slide['start']
        remaining=max(0,1-elapsed/max(1/fps,span-1/fps))
        opacity=1
        if slide.get('fade_in',0):
            opacity=min(opacity,elapsed/slide['fade_in'])
        if slide.get('fade_out',0):
            opacity=min(opacity,(slide['end']-t)/slide['fade_out'])
        yield slide, elapsed, remaining, opacity


def gradient_track(c, slides, total):
    """Briefly light the left margin, with a broad falloff into black."""
    style=c['caption_gradient']
    fps=c['fps']
    # Only the smooth background is scaled. Text and clock stay at full resolution.
    width,height=128,180
    y,x=np.mgrid[0:1:complex(height),0:1:complex(width)].astype('float32')
    pink,violet,indigo=[np.array(ImageColor.getrgb(style[k]),dtype='float32')
                        for k in ('pink','violet','indigo')]
    hue=smooth(.78*y+.42*x)[...,None]
    field=pink*(1-hue)+violet*hue
    cool=smooth(.85*x+.6*y-.35)[...,None]
    field=field*(1-cool)+indigo*cool
    distance=np.hypot(x, .7*(y-.45))
    field*=(1-smooth(distance**1.35))[...,None]
    blank=bytes(width*height*3)
    args=['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24',
          '-s',f'{width}x{height}','-r',str(fps),'-i','pipe:0','-an',
          '-c:v','ffv1','-pix_fmt','bgr0',str(OUT/'gradient.mkv')]
    with subprocess.Popen(args,stdin=subprocess.PIPE) as process:
        for slide,elapsed,_,opacity in slide_frames(slides,fps,total):
            if slide is None or slide['start']==0 or elapsed>=style['pulse_seconds']:
                process.stdin.write(blank)
                continue
            pulse=1-smooth(elapsed/style['pulse_seconds'])
            pixels=field*(pulse*opacity)
            process.stdin.write(np.rint(pixels).astype('uint8').tobytes())
    if process.returncode:
        raise RuntimeError('Caption gradient encoding failed')


def countdown_track(c, slides, total):
    """Pair the clock with the current page number on every timed text slide."""
    fps,size=c['fps'],c['clock']['size']
    font=ImageFont.truetype(FONT,28)
    labels={}
    width=size+math.ceil(font.getlength(f'{len(slides)} / {len(slides)}'))+16
    width+=width%2
    for i,slide in enumerate(slides,1):
        label=Image.new('RGB',(width,size),'black')
        ImageDraw.Draw(label).text((size+5,size/2),f'{i} / {len(slides)}',
                                   font=font,anchor='lm',fill='#bcbcbc')
        labels[slide['start']]=label
    blank=Image.new('RGB',(width,size),'black')
    args=['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24',
          '-s',f'{width}x{size}','-r',str(fps),'-i','pipe:0','-an',
          *encoding(c),str(OUT/'countdowns.mp4')]
    p=subprocess.Popen(args,stdin=subprocess.PIPE)
    try:
        for slide,_,remaining,opacity in slide_frames(slides,fps,total):
            if slide:
                label=labels[slide['start']]
                im=label.copy() if opacity==1 else Image.blend(blank,label,opacity)
                im.paste(clock_frame(c,remaining,opacity))
            else:
                im=blank
            p.stdin.write(im.tobytes())
    finally:
        p.stdin.close()
    if p.wait():
        raise RuntimeError('Countdown encoding failed')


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
    thumbnail_start = gameplay_end+reflection_duration
    demo_start = thumbnail_start+c['thumbnail_duration']
    music_end = demo_start
    total = demo_start+demo_duration
    slides=[{'start':0,'end':warn,'fade_in':c['warning']['fade_in']}]
    cursor=gameplay_end
    for row in c['reflection']:
        slides.append({'start':cursor,'end':cursor+row['duration'],
                       'fade_in':.25,'fade_out':row.get('fade_out',0)})
        cursor+=row['duration']
    for row in captions:
        slides.append({'start':demo_start+row['start'],'end':demo_start+row['end'],
                       'fade_out':c['demo_end_fade'] if row is captions[-1] else 0})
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
    bold={row['text']:row['bold'] for row in captions if row.get('bold')}
    for i,(length,text) in enumerate(intervals):
        canvas(c,text,left_only=True,bold=bold.get(text,'')).save(OUT/f'caption-{i}.png')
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
    # Match the title's linear visual fade, with music continuing through the title.
    music*=np.clip((music_end-t)/c['thumbnail_fade_out'],0,1)[:,None]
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
        reflection(c,i,row)
    still(c,'thumbnail',c['thumbnail_duration'],fade_out=c['thumbnail_fade_out'])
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
    print('Adding countdown clocks and assembling the final video.',flush=True)
    countdown_track(c,slides,total)
    gradient_track(c,slides,total)
    clock=c['clock']
    x=clock['left_margin']
    y=h-clock['bottom_margin']-clock['size']
    pages=f'gte(t,{gameplay_end})*lt(t,{thumbnail_start})+gte(t,{demo_start})'
    # Screen blend leaves white lettering bright and avoids a black box under the clock.
    # Keep absolute timestamps across concat boundaries, rounding MKV milliseconds to frames.
    graph=(f"[0:v][2:v]overlay=x={x}:y={y}:enable='lt(t,{warn})+{pages}':shortest=1,split[base][copy];"
           f"[copy]crop={left}:{h}:0:0,format=gbrp[ink];"
           f"[3:v]settb=1/{fps},scale={left}:{h}:flags=bilinear,format=gbrp[wash];"
           f"[ink][wash]blend=all_mode=screen,format=yuv420p[panel];"
           f"[base][panel]overlay=0:0:enable='{pages}'[v]")
    render.ff(['-f','concat','-safe','1','-i',OUT/'sequence.ffconcat','-i',OUT/'soundtrack.wav',
       '-i',OUT/'countdowns.mp4','-i',OUT/'gradient.mkv',
       '-filter_complex_threads','2','-filter_complex',graph,
       '-map','[v]','-map','1:a:0','-c:a','aac','-b:a','320k',
       '-t',str(total),*encoding(c),OUT/c['output_name']])
    report={'output':str((OUT/c['output_name']).relative_to(ROOT)),'duration':total,
       'demo_source_duration':duration,'demo_rendered_duration':demo_duration,
       'timeline':{'warning':0,'gameplay':warn,'reflection':gameplay_end,
                   'thumbnail':thumbnail_start,'demo':demo_start,'remix_end':music_end},
       'columns':{'left':left,'right':right},'pcm_peak':peak,
       'demo_source_peak':demo_source_peak,'demo_gain_db':20*math.log10(demo_gain),'offset_samples':offset,
       'exit_offset_samples':exit_offset,'drift_samples':exit_offset-offset,
       'entrance_gain':entrance_gain,'exit_gain':exit_gain,
       'opening_checks':opening_checks,'exit_checks':exit_checks,
       'countdown_slides':slides,
       'caption_timestamps':'Relative to demo start; initial editorial estimates.'}
    write_json(ROOT/'draft-report.json',report)
    print(json.dumps({k:v for k,v in report.items() if not k.endswith('checks')},indent=2),flush=True)


if __name__=='__main__':
    main()
