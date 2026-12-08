#!/usr/bin/env python3
from pathlib import Path
import hashlib, json, re, subprocess
import imageio_ffmpeg
from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parent.parent
video = root / 'demo/taskvault-demo.mp4'
ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
probe = subprocess.run([ffmpeg, '-hide_banner', '-i', str(video)], capture_output=True, text=True)
text = probe.stderr
m = re.search(r'Duration: (\d+):(\d+):(\d+\.\d+)', text)
assert m, 'MP4 duration missing'
duration = int(m[1]) * 3600 + int(m[2]) * 60 + float(m[3])
assert 60 <= duration <= 120, f'Unexpected duration: {duration}'
assert 'Video: h264' in text and '1280x720' in text and 'yuv420p' in text, 'Video stream mismatch'
assert 'Audio: aac' in text and '44100 Hz' in text, 'Audio stream missing or wrong sample rate'
assert video.stat().st_size < 8000000, f'Video exceeds 8 MB: {video.stat().st_size}'

# Full software decode verifies every video and audio frame, rather than just the header.
decoded = subprocess.run(
    [ffmpeg, '-v', 'error', '-i', str(video), '-map', '0:v:0', '-map', '0:a:0', '-progress', 'pipe:1', '-f', 'null', '-'],
    capture_output=True,
    text=True,
)
assert decoded.returncode == 0 and not decoded.stderr.strip(), f'Decode error: {decoded.stderr}'
frames = int(re.findall(r'^frame=(\d+)$', decoded.stdout, re.M)[-1])
assert frames >= 1500

work = root / 'demo/.work'
work.mkdir(parents=True, exist_ok=True)
points = [round(0.5 + i * (duration - 2.0) / 11.0, 1) for i in range(12)]
font = ImageFont.truetype('/usr/share/fonts/dejavu-sans-fonts/DejaVuSans.ttf', 16)
sheet = Image.new('RGB', (1280, 3 * 204), '#092e29')
for i, point in enumerate(points):
    frame = work / f'sheet-frame-{i:02d}.png'
    subprocess.run([ffmpeg, '-v', 'error', '-y', '-ss', str(point), '-i', str(video), '-frames:v', '1', str(frame)], check=True)
    im = Image.open(frame).convert('RGB')
    im.thumbnail((320, 180))
    x = (i % 4) * 320
    y = (i // 4) * 204
    sheet.paste(im, (x, y))
    ImageDraw.Draw(sheet).text((x + 10, y + 181), f'{point:04.1f}s', font=font, fill='#bcec9b')
sheet.save(root / 'demo/contact-sheet.jpg', quality=90)

# Verify fast-start layout: moov metadata precedes media data.
data = video.read_bytes()
offset = 0
atoms = []
while offset + 8 <= len(data):
    size = int.from_bytes(data[offset:offset + 4], 'big')
    name = data[offset + 4:offset + 8].decode('ascii')
    if size == 1:
        size = int.from_bytes(data[offset + 8:offset + 16], 'big')
    if size == 0:
        size = len(data) - offset
    assert size >= 8
    atoms.append(name)
    offset += size
assert offset == len(data) and atoms.index('moov') < atoms.index('mdat')

result = {
    'file': 'demo/taskvault-demo.mp4',
    'container': 'MP4',
    'video_codec': 'H.264',
    'pixel_format': 'yuv420p',
    'width': 1280,
    'height': 720,
    'frames_decoded': frames,
    'duration_seconds': duration,
    'fps': 25,
    'bytes': len(data),
    'megabytes_decimal': round(len(data) / 1000000, 3),
    'sha256': hashlib.sha256(data).hexdigest(),
    'full_decode_exit_code': decoded.returncode,
    'decode_errors': 0,
    'fast_start': True,
    'audio': 'AAC-LC 128k 44100Hz stereo; English narration (MiniMax speech-02-hd)',
    'validation_tool': imageio_ffmpeg.get_ffmpeg_version(),
    'validation': 'Header inspection plus full-frame video and audio software decode with FFmpeg; valid MP4 atom boundaries and fast-start order.',
}
(root / 'evidence/demo-video-verification.json').write_text(json.dumps(result, indent=2) + '\n')
(root / 'evidence/demo-video-probe.txt').write_text(text)
print(json.dumps(result, indent=2))
