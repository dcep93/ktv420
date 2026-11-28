#!/usr/bin/env python3
"""Local video preparation; never downloads media or publishes anything."""
import argparse
import json
import math
from pathlib import Path
import subprocess
import tempfile
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
FONT = '/System/Library/Fonts/Supplemental/Arial.ttf'
BOLD = '/System/Library/Fonts/Supplemental/Arial Bold.ttf'
BG = '#090a12'
FG = '#f6f4ff'
ACCENT = '#c6a4ff'


def run(args):
    subprocess.run([str(x) for x in args], check=True)


def ff(args):
    run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', *args])


def probe(path):
    return json.loads(subprocess.check_output([
        'ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', str(path)]))


def number(value):
    result = float(value)
    if not math.isfinite(result) or result < 0:
        raise ValueError('Times must be finite and nonnegative')
    return result


def seconds(value):
    if isinstance(value, (int, float)):
        return number(value)
    fields = str(value).split(':')
    if len(fields) > 3:
        raise ValueError('Use seconds, MM:SS, or HH:MM:SS')
    total = 0
    for field in fields:
        total = total * 60 + number(field)
    return total


def clock(value):
    value = math.ceil(value)
    return f'{value // 60}:{value % 60:02}'


def timeline(c):
    w = number(c['warning']['duration_seconds'])
    fade = number(c['warning']['fade_in_seconds'])
    start = number(c['gameplay']['source_in_seconds'])
    end = number(c['gameplay']['source_out_seconds'])
    bridge = number(c['bridge']['duration_seconds'])
    if w <= 0 or fade > w or end <= start or bridge <= 0:
        raise ValueError('Check warning/fade, gameplay range and bridge duration')
    if number(c['bridge']['audio_fade_out_seconds']) > bridge:
        raise ValueError('Audio fade must fit inside bridge')
    demo = w + end - start + bridge
    return {'warning_start': 0, 'gameplay_start': w, 'gameplay_end': w + end - start,
            'skip_label': clock(w + end - start), 'demo_start': demo,
            'expected_end': demo + number(c['demo']['expected_duration_seconds'])}


def dimensions(c):
    o = c['output']
    w, h, band, fps = (o[k] for k in ('width', 'height', 'caption_band_height', 'fps'))
    if any(not isinstance(x, int) or x <= 0 for x in (w, h, band, fps)):
        raise ValueError('Output dimensions and FPS must be positive integers')
    if any(x % 2 for x in (w, h, band)) or band >= h:
        raise ValueError('Use even dimensions and a band smaller than output height')
    return w, h, band, fps


def text_block(im, text, box, size, color=FG, bold=False):
    if not text:
        return
    d = ImageDraw.Draw(im)
    x0, y0, x1, y1 = box
    for fs in range(size, 19, -2):
        font = ImageFont.truetype(BOLD if bold else FONT, fs)
        lines = []
        for paragraph in text.split('\n'):
            line = ''
            for word in paragraph.split():
                candidate = f'{line} {word}'.strip()
                if d.textlength(candidate, font=font) > x1-x0 and line:
                    lines.append(line)
                    line = word
                else:
                    line = candidate
            lines.append(line)
        line_height = math.ceil(fs * 1.3)
        if (len(lines) <= 3 and len(lines)*line_height <= y1-y0
                and all(d.textlength(line, font=font) <= x1-x0 for line in lines)):
            y = y0 + ((y1-y0)-len(lines)*line_height)/2
            for line in lines:
                d.text(((x0+x1)/2, y), line, font=font, fill=color, anchor='mt')
                y += line_height
            return
    raise ValueError('Text does not fit the card/band. Shorten it or increase available space.')


def card(c, path, heading, body, footer=''):
    w, h, _, _ = dimensions(c)
    im = Image.new('RGB', (w, h), BG)
    d = ImageDraw.Draw(im)
    d.line((w*.44, h*.27, w*.56, h*.27), fill=ACCENT, width=4)
    text_block(im, heading, (w*.08, h*.33, w*.92, h*.47), int(w*.045), bold=True)
    text_block(im, body, (w*.08, h*.49, w*.92, h*.64), int(w*.028), ACCENT)
    text_block(im, footer, (w*.08, h*.72, w*.92, h*.84), int(w*.022))
    im.save(path)


def encoding(c):
    return ['-c:v', 'libx264', '-preset', 'fast', '-crf', '18', '-pix_fmt', 'yuv420p',
            '-r', str(c['output']['fps']), '-movflags', '+faststart']


def still_video(c, png, duration, output, fade=0):
    args = ['-loop', '1', '-framerate', c['output']['fps'], '-i', png,
            '-t', str(duration), '-an']
    if fade:
        args += ['-vf', f'fade=t=in:st=0:d={fade}']
    ff([*args, *encoding(c), output])


def warning(c, out):
    t = timeline(c)
    png = out/'warning.png'
    card(c, png, c['warning']['heading'], c['warning']['text'],
         f'Skip to {t["skip_label"]} to avoid gameplay spoilers' if c['warning']['show_skip_time'] else '')
    still_video(c, png, c['warning']['duration_seconds'], out/'warning.mp4', c['warning']['fade_in_seconds'])


def caption_intervals(rows, duration):
    intervals, cursor = [], 0.0
    for row in rows:
        a, b = seconds(row['start']), seconds(row['end'])
        if a < cursor or b <= a or b > duration + .001:
            raise ValueError('Captions must be ordered, nonoverlapping and inside demo duration')
        if a > cursor:
            intervals.append((a-cursor, ''))
        intervals.append((b-a, str(row['text'])))
        cursor = b
    if duration > cursor:
        intervals.append((duration-cursor, ''))
    return intervals


def demo(c, source, rows, output, allow_silent=False):
    info = probe(source)
    videos = [s for s in info['streams'] if s['codec_type'] == 'video']
    if not videos:
        raise ValueError('No video stream in demo')
    audio = any(s['codec_type'] == 'audio' for s in info['streams'])
    if not audio and not allow_silent:
        raise ValueError('Demo has no audio stream. Check system-audio capture before recording again.')
    duration = number(videos[0].get('duration', info['format']['duration']))
    w, h, band, fps = dimensions(c)
    intervals = caption_intervals(rows, duration)
    with tempfile.TemporaryDirectory(prefix='ktv-captions-') as scratch:
        scratch = Path(scratch)
        listing = []
        for i, (length, text) in enumerate(intervals):
            im = Image.new('RGB', (w, band), BG)
            ImageDraw.Draw(im).line((0, 0, w, 0), fill='#514561', width=2)
            text_block(im, text, (w*.06, 14, w*.94, band-14), int(w*.025))
            name = f'caption-{i:04}.png'
            im.save(scratch/name)
            listing += [f"file '{name}'", f'duration {length:.9f}']
        listing.append(f"file 'caption-{len(intervals)-1:04}.png'")
        manifest = scratch/'captions.ffconcat'
        manifest.write_text('ffconcat version 1.0\n' + '\n'.join(listing) + '\n')
        graph = (f'[0:v:0]setpts=PTS-STARTPTS,fps={fps},'
                 f'scale={w}:{h-band}:force_original_aspect_ratio=decrease:force_divisible_by=2,'
                 f'pad={w}:{h-band}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1[picture];'
                 f'[1:v]fps={fps},setsar=1[band];[picture][band]vstack=inputs=2:shortest=1[v]')
        args = ['-i', source, '-f', 'concat', '-safe', '1', '-i', manifest,
                '-filter_complex', graph, '-map', '[v]']
        if audio:
            # Preserve source audio/video timestamps; no loudness automation is added.
            args += ['-map', '0:a:0', '-af', 'apad', '-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-ac', '2']
        args += ['-t', str(duration), *encoding(c), output]
        ff(args)


def preview(c, out):
    warning(c, out)
    game_duration = c['gameplay']['source_out_seconds'] - c['gameplay']['source_in_seconds']
    card(c, out/'gameplay-placeholder.png', 'GAMEPLAY EXCERPT', 'Source 0:40–1:13 · 33 seconds', 'Silent layout preview · footage and music not included')
    still_video(c, out/'gameplay-placeholder.png', game_duration, out/'gameplay-placeholder.mp4')
    card(c, out/'bridge.png', c['bridge']['text'], '', 'Silent layout preview · music will continue, then fade out')
    still_video(c, out/'bridge.png', c['bridge']['duration_seconds'], out/'bridge.mp4')
    # Deliberately use a 16:10 mock screen to exercise uncropped Mac-screen fitting.
    im = Image.new('RGB', (1600, 1000), '#171c2e')
    d = ImageDraw.Draw(im)
    d.rectangle((5, 5, 1594, 994), outline=ACCENT, width=6)
    text_block(im, 'YOUR DEMO GOES HERE', (70, 350, 1530, 490), 72, bold=True)
    text_block(im, 'Full frame preserved · no captions over the picture', (70, 510, 1530, 660), 42, ACCENT)
    im.save(out/'demo-placeholder.png')
    still_video(c, out/'demo-placeholder.png', 8, out/'demo-source-placeholder.mp4')
    rows = json.loads((ROOT/'captions.example.json').read_text())
    demo(c, out/'demo-source-placeholder.mp4', rows, out/'demo-preview.mp4', True)
    parts = ['warning.mp4', 'gameplay-placeholder.mp4', 'bridge.mp4', 'demo-preview.mp4']
    manifest = out/'assembly.ffconcat'
    manifest.write_text('ffconcat version 1.0\n'+''.join(f"file '{p}'\n" for p in parts))
    ff(['-f', 'concat', '-safe', '1', '-i', manifest, '-c', 'copy', '-movflags', '+faststart', out/'layout-preview.mp4'])
    ff(['-ss', '2', '-i', out/'demo-preview.mp4', '-frames:v', '1', out/'caption-layout.png'])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--config', type=Path, default=ROOT/'edit.json')
    parser.add_argument('--out', type=Path, default=ROOT/'renders')
    parser.add_argument('command', choices=['plan', 'warning', 'preview', 'demo'])
    parser.add_argument('--input', type=Path)
    parser.add_argument('--captions', type=Path, default=ROOT/'captions.json')
    parser.add_argument('--allow-silent', action='store_true')
    args = parser.parse_args()
    c = json.loads(args.config.read_text())
    dimensions(c)
    t = timeline(c)
    args.out.mkdir(parents=True, exist_ok=True)
    (args.out/'timeline.json').write_text(json.dumps(t, indent=2)+'\n')
    if args.command == 'plan':
        print(json.dumps(t, indent=2))
    elif args.command == 'warning':
        warning(c, args.out)
    elif args.command == 'preview':
        preview(c, args.out)
    else:
        if not args.input:
            parser.error('demo requires --input')
        demo(c, args.input, json.loads(args.captions.read_text()), args.out/'demo-captioned.mp4', args.allow_silent)
    print(f'Ready: {args.out}')


if __name__ == '__main__':
    main()
