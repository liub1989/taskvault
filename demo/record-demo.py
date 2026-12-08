#!/usr/bin/env python3
"""Record genuine live Chromium navigation and terminal cards with English voiceover.
Requires: python3 -m pip install --user playwright pillow imageio-ffmpeg
          python3 -m playwright install chromium
          MINIMAX_API_KEY and MINIMAX_GROUP_ID in environment or ~/.config/minimax.env
Run from the repository root. Raw video and TTS clips stay in ignored demo/.work/.
"""
from pathlib import Path
import hashlib, html, json, os, re, shutil, subprocess, time, urllib.request
from PIL import Image
from playwright.sync_api import sync_playwright
import imageio_ffmpeg

ROOT = Path(__file__).resolve().parent.parent
WORK = ROOT / 'demo/.work'
TTS_DIR = WORK / 'tts'
WORK.mkdir(parents=True, exist_ok=True)
TTS_DIR.mkdir(parents=True, exist_ok=True)

BASE = 'https://onyx.testnets.gno.land/r/g17c2963j3y2w0rg77wslrakf4updw6qr2paerff/taskvault'
REPO = 'https://github.com/liub1989/taskvault'
CONTRIBUTOR = 'g1wg0w2feqxas0uam0x7pdf2u2y9yvweh430j8xu'

MINIMAX_MODEL = 'speech-02-hd'
MINIMAX_VOICE_ID = 'English_Insightful_Speaker'
MINIMAX_SPEED = 1.08

CLIPS = [
    ('01-title', "TaskVault is an on-chain open-source bounty escrow and reputation realm running live on Gno.land's Onyx testnet."),
    ('02-dashboard', "Every milestone is backed by native GNOT escrow directly inside the realm. Right now, 18 GNOT is locked across two open bounties, and 10 GNOT has already been paid out."),
    ('03-bounty1', "Bounty number one proves the full lifecycle on-chain: funded with 8 GNOT, topped up by 2 more, assigned to a contributor, revised after review, and settled atomically in a single approval transaction."),
    ('04-bounty2', "Open milestones like Bounty number two display the exact locked escrow, difficulty, and specification right on the live realm."),
    ('05-txlink', "Clicking Apply opens the native txlink call form with the bounty ID prefilled, keeping wallet signing strictly in the contributor's hands."),
    ('06a-leaderboard', "Completed payouts automatically update the on-chain leaderboard with verified earnings, win streaks, and maintainer ratings."),
    ('06b-profile', "And every contributor carries a permanent public work history tied directly to settled transactions."),
    ('07-tests-cli', "Under the hood, 19 Gno realm tests and 14 live Onyx RPC tests pass with zero failures, paired with a zero-dependency Node CLI and MCP server for developers and AI agents."),
    ('08-closing', "TaskVault: fund open-source milestones, review real pull requests, and pay builders atomically on Gno.land. Explore the live realm and MIT-licensed repository today."),
]

ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()


def load_minimax_env():
    api_key = os.environ.get('MINIMAX_API_KEY', '').strip()
    group_id = os.environ.get('MINIMAX_GROUP_ID', '').strip()
    env_file = Path.home() / '.config/minimax.env'
    if (not api_key or not group_id) and env_file.is_file():
        for raw_line in env_file.read_text(encoding='utf-8').splitlines():
            line = raw_line.strip()
            if not line or line.startswith('#') or '=' not in line:
                continue
            if line.startswith('export '):
                line = line[7:].strip()
            k, v = line.split('=', 1)
            k = k.strip()
            v = v.strip().strip('"').strip("'")
            if k == 'MINIMAX_API_KEY' and not api_key:
                api_key = v
            elif k == 'MINIMAX_GROUP_ID' and not group_id:
                group_id = v
    if not api_key or not group_id:
        raise RuntimeError('Missing MINIMAX_API_KEY or MINIMAX_GROUP_ID in environment or ~/.config/minimax.env')
    return api_key, group_id


def probe_duration(media_path):
    res = subprocess.run([ffmpeg, '-hide_banner', '-i', str(media_path)], capture_output=True, text=True)
    m = re.search(r'Duration:\s*(\d+):(\d+):(\d+\.\d+)', res.stderr)
    if not m:
        raise RuntimeError(f'Could not probe duration for {media_path}')
    return int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3))


def synthesize_tts():
    api_key, group_id = load_minimax_env()
    tts_info = {}
    url = f'https://api.minimaxi.com/v1/t2a_v2?GroupId={group_id}'
    for slug, text in CLIPS:
        out_mp3 = TTS_DIR / f'{slug}.mp3'
        meta_file = TTS_DIR / f'{slug}.sha256'
        sig = hashlib.sha256(f'{MINIMAX_MODEL}|{MINIMAX_VOICE_ID}|{MINIMAX_SPEED}|{text}'.encode('utf-8')).hexdigest()
        if not (out_mp3.is_file() and meta_file.is_file() and meta_file.read_text().strip() == sig):
            payload = {
                'model': MINIMAX_MODEL,
                'text': text,
                'stream': False,
                'voice_setting': {
                    'voice_id': MINIMAX_VOICE_ID,
                    'speed': MINIMAX_SPEED,
                    'vol': 1.0,
                    'pitch': 0,
                },
                'audio_setting': {
                    'sample_rate': 32000,
                    'bitrate': 128000,
                    'format': 'mp3',
                    'channel': 1,
                },
            }
            req = urllib.request.Request(
                url,
                data=json.dumps(payload).encode('utf-8'),
                headers={
                    'Authorization': f'Bearer {api_key}',
                    'Content-Type': 'application/json',
                },
                method='POST',
            )
            with urllib.request.urlopen(req, timeout=60) as resp:
                data = json.loads(resp.read().decode('utf-8'))
            audio_hex = (data.get('data') or {}).get('audio')
            if not audio_hex:
                base_resp = data.get('base_resp') or {}
                raise RuntimeError(f'MiniMax TTS failed for {slug}: status={base_resp.get("status_code")} msg={base_resp.get("status_msg")}')
            out_mp3.write_bytes(bytes.fromhex(audio_hex))
            meta_file.write_text(sig + '\n')
        dur = probe_duration(out_mp3)
        tts_info[slug] = {'path': out_mp3, 'duration': dur, 'text': text}
        print(f'TTS {slug}: {dur:.2f}s', flush=True)
    return tts_info


def detect_initial_trim(video_path):
    """Find first non-white frame so any initial about:blank flash is trimmed."""
    probe_dir = WORK / 'trim-probe'
    probe_dir.mkdir(parents=True, exist_ok=True)
    for old in probe_dir.glob('*.png'):
        old.unlink()
    subprocess.run(
        [ffmpeg, '-v', 'error', '-y', '-i', str(video_path), '-t', '1.5', '-vf', 'fps=25', str(probe_dir / 'f-%03d.png')],
        check=True,
    )
    frames = sorted(probe_dir.glob('f-*.png'))
    for idx, frame_path in enumerate(frames):
        im = Image.open(frame_path).convert('RGB').resize((64, 36))
        pixels = list(im.getdata())
        avg_luma = sum(0.299 * r + 0.587 * g + 0.114 * b for r, g, b in pixels) / len(pixels)
        if avg_luma < 120:
            trim_s = round(idx / 25.0, 3)
            print(f'Detected first dark title frame at index {idx} ({trim_s:.3f}s, luma={avg_luma:.1f})', flush=True)
            return trim_s
    return 0.0


realm_log = (ROOT / 'evidence/realm-tests.txt').read_text()
live_log = (ROOT / 'evidence/mcp-live-tests.txt').read_text()
assert len(re.findall(r'^--- PASS:', realm_log, re.M)) == 19
assert '# pass 14' in live_log and '# fail 0' in live_log
(ROOT / 'evidence/demo-realm-tests.txt').write_text(realm_log)
(ROOT / 'evidence/demo-live-tests.txt').write_text(live_log)
stats_output = subprocess.check_output(['node', 'mcp/cli.mjs', 'stats'], cwd=ROOT, text=True)
search_output = subprocess.check_output(['node', 'mcp/cli.mjs', 'search', 'open', 'go'], cwd=ROOT, text=True)
assert json.loads(stats_output)['escrow_ugnot'] == '18000000'
assert json.loads(search_output)['items'][0]['id'] == '3'
(ROOT / 'evidence/demo-cli-stats.txt').write_text('$ node mcp/cli.mjs stats\n' + stats_output)
(ROOT / 'evidence/demo-cli-search.txt').write_text('$ node mcp/cli.mjs search open go\n' + search_output)

tts_info = synthesize_tts()

STYLE = '''
*{box-sizing:border-box}body{margin:0;background:#092e29;color:#eff6ee;font-family:Arial,sans-serif;height:720px;overflow:hidden}
.card{padding:58px 68px;height:100%;position:relative;background:radial-gradient(ellipse at 88% 12%,#195f4f 0,transparent 47%)}
.eyebrow{font-size:15px;letter-spacing:3px;text-transform:uppercase;color:#a8dba4;font-weight:700;margin-bottom:34px}
h1{font-size:65px;line-height:1.04;letter-spacing:-2.5px;margin:10px 0 22px;font-weight:750}
h2{font-size:38px;line-height:1.2;letter-spacing:-1px;margin:12px 0 22px}
.sub{font-size:25px;line-height:1.45;color:#c5dacd;max-width:1050px}
.pill{display:inline-block;border:1px solid #5c9076;border-radius:30px;padding:10px 17px;font-size:15px;margin-right:10px;margin-top:25px;color:#d9efcf}
.accent{color:#bcec9b}.footer{position:absolute;bottom:44px;left:68px;right:68px;font-size:15px;color:#9fbeab;display:flex;justify-content:space-between;border-top:1px solid #36634e;padding-top:20px}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-top:24px}.terminal{background:#071e1c;border:1px solid #426a57;border-radius:12px;overflow:hidden}.bar{padding:12px 20px;background:#193c31;color:#bad4c1;font-size:14px}.terminal pre{padding:16px 20px;margin:0;font:16px/1.55 'Liberation Mono',monospace;color:#e3efdf;white-space:pre-wrap;overflow-wrap:anywhere}.ok{font-size:18px;color:#bcec9b;margin-top:20px}.url{font:18px/1.6 'Liberation Mono',monospace;color:#e0eedb;overflow-wrap:anywhere;max-width:1130px}.metric{font-size:42px;font-weight:700;margin-top:16px}.metric small{font-size:17px;font-weight:400;color:#b9d0bf}.muted{color:#adccba}
'''


def card(body):
    return '<!doctype html><html><head><meta charset="utf-8"><style>' + STYLE + '</style></head><body><div class="card">' + body + '</div></body></html>'


scenes = []
started = None


def start_scene(name, clip_slug, url=None):
    stamp = time.monotonic()
    entry = {
        'scene': name,
        'clip': clip_slug,
        'tts_seconds': round(tts_info[clip_slug]['duration'], 3),
        'start_seconds': round(stamp - started, 3),
        'ready_seconds': round(stamp - started, 3),
        'live_url': url,
    }
    scenes.append(entry)
    print('RECORDING:', name, flush=True)
    return entry


def mark_ready(entry):
    stamp = time.monotonic()
    entry['ready_seconds'] = round(stamp - started, 3)
    return stamp


def hold_for_scene(page, ready_stamp, clip_slug, min_visual_duration):
    target_duration = max(min_visual_duration, tts_info[clip_slug]['duration'] + 0.7)
    remaining = target_duration - (time.monotonic() - ready_stamp)
    if remaining > 0:
        page.wait_for_timeout(remaining * 1000)


def caption(page, number, title, detail):
    page.evaluate('''({number,title,detail})=>{
      document.documentElement.style.zoom='0.9';
      let el=document.getElementById('taskvault-demo-caption');
      if(!el){el=document.createElement('div');el.id='taskvault-demo-caption';document.body.appendChild(el)}
      el.style.cssText='position:fixed;bottom:0;left:0;right:0;z-index:2147483647;background:#092e29;color:#eff6ee;padding:15px 32px;box-shadow:0 -2px 20px #0002;font-family:Arial,sans-serif;zoom:1.111111;pointer-events:none';
      el.replaceChildren();
      let label=document.createElement('span');label.textContent=number+' / 6';label.style.cssText='float:left;margin:5px 24px 0 0;color:#bcec9b;font-size:17px;font-weight:bold';
      let h=document.createElement('div');h.textContent=title;h.style.cssText='font-size:22px;font-weight:700;line-height:1.25';
      let p=document.createElement('div');p.textContent=detail;p.style.cssText='font-size:14px;line-height:1.5;color:#c5dacd;margin-top:4px';
      el.append(label,h,p);
    }''', {'number': number, 'title': title, 'detail': detail})


def smooth(page, y, duration=1500):
    page.evaluate('''({y,duration})=>new Promise(resolve=>{
      const initial=scrollY, target=Math.min(y,document.documentElement.scrollHeight-innerHeight), start=performance.now();
      const step=t=>{const v=Math.min((t-start)/duration,1),e=v<0.5?4*v*v*v:1-Math.pow(-2*v+2,3)/2;scrollTo(0,initial+(target-initial)*e);if(v<1)requestAnimationFrame(step);else resolve()};requestAnimationFrame(step)
    })''', {'y': y, 'duration': duration})


def goto(page, url):
    result = page.goto(url, wait_until='networkidle')
    assert result.status == 200
    page.evaluate('document.fonts.ready')


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, args=['--no-sandbox'])
    context = browser.new_context(
        viewport={'width': 1280, 'height': 720},
        device_scale_factor=1,
        record_video_dir=str(WORK),
        record_video_size={'width': 1280, 'height': 720},
        bypass_csp=True,
    )
    page = context.new_page()
    started = time.monotonic()

    # Scene 1: Title Card
    entry = start_scene('Title', '01-title')
    page.set_content(card('''<div class="eyebrow">Onyx testnet · Gnome Tavern Hackathon</div>
        <h1>TaskVault<span class="accent">.</span></h1>
        <h2>On-Chain Open-Source Bounty<br>Escrow &amp; Reputation on Onyx Testnet</h2>
        <p class="sub">Fund an outcome. Review the work.<br>Pay the builder. Keep the proof.</p>
        <span class="pill">LIVE · onyx-1</span><span class="pill">10 GNOT paid</span><span class="pill">18 GNOT in escrow</span>
        <div class="footer"><span>Real chain transactions · two project-operated testnet wallets</span><span>TaskVault / 2026</span></div>'''))
    ready = mark_ready(entry)
    page.screenshot(path=str(ROOT / 'demo/poster.png'))
    hold_for_scene(page, ready, '01-title', 5.5)

    # Scene 2: Live Dashboard (1 / 6)
    entry = start_scene('Live dashboard', '02-dashboard', BASE)
    goto(page, BASE)
    assert '18.000000 GNOT' in page.locator('md-renderer').inner_text()
    caption(page, 1, '18 GNOT locked. 10 GNOT already paid.', 'LIVE onyx-1 · Native escrow and funded milestones, read directly from the realm.')
    ready = mark_ready(entry)
    page.wait_for_timeout(2800)
    smooth(page, 310)
    page.wait_for_timeout(2400)
    smooth(page, 510)
    page.screenshot(path=str(ROOT / 'demo/live-dashboard.png'))
    hold_for_scene(page, ready, '02-dashboard', 9.0)

    # Scene 3: Paid Bounty #1 (2 / 6)
    entry = start_scene('Paid lifecycle', '03-bounty1', BASE + ':bounty/1')
    page.locator('md-renderer').get_by_role('link', name='paid', exact=True).click()
    page.wait_for_load_state('networkidle')
    page.locator('md-renderer a[href$=":bounty/1"]').click()
    page.wait_for_load_state('networkidle')
    assert page.url.endswith(':bounty/1')
    assert 'PAID' in page.locator('md-renderer').inner_text()
    caption(page, 2, 'Bounty #1 · reviewed, approved, paid 10 GNOT', '8 GNOT + 2 GNOT top-up → application → assignment → PR → revision → resubmission → payout.')
    ready = mark_ready(entry)
    page.wait_for_timeout(2400)
    smooth(page, 330)
    page.wait_for_timeout(2400)
    smooth(page, 650)
    page.wait_for_timeout(2400)
    smooth(page, 875)
    hold_for_scene(page, ready, '03-bounty1', 10.5)

    # Scene 4: Open Bounty #2 (3 / 6)
    entry = start_scene('Open funded bounty', '04-bounty2', BASE + ':bounty/2')
    goto(page, BASE)
    page.locator('md-renderer a[href$=":bounty/2"]').click()
    page.wait_for_load_state('networkidle')
    assert '12.000000 GNOT' in page.locator('md-renderer').inner_text()
    caption(page, 3, 'Bounty #2 · 12 GNOT open for the next contributor', 'Webhook & Telegram alerting · mcp, nodejs, alerts · specification in the submission roadmap.')
    ready = mark_ready(entry)
    page.wait_for_timeout(2200)
    smooth(page, 360)
    page.wait_for_timeout(2000)
    smooth(page, 610)
    hold_for_scene(page, ready, '04-bounty2', 7.0)

    # Scene 5: Live txlink Form (4 / 6)
    entry = start_scene('Live txlink form', '05-txlink', BASE + '$help&func=ApplyOrSubmit&id=2')
    apply_link = page.locator('md-renderer').get_by_role('link', name='Apply / submit PR', exact=True)
    if apply_link.count() > 0:
        apply_link.click()
        page.wait_for_load_state('networkidle')
    else:
        goto(page, BASE + '$help&func=ApplyOrSubmit&id=2')
    assert 'func=ApplyOrSubmit' in page.url
    caption(page, 4, 'The live txlink opens the chain’s call form', 'ApplyOrSubmit · bounty ID 2 prefilled · transactions require the contributor’s wallet signature.')
    ready = mark_ready(entry)
    hold_for_scene(page, ready, '05-txlink', 5.5)

    # Scene 6a: Leaderboard (5 / 6)
    entry = start_scene('Leaderboard', '06a-leaderboard', BASE + ':leaderboard')
    goto(page, BASE + ':leaderboard')
    assert '10.000000 GNOT' in page.locator('md-renderer').inner_text()
    caption(page, 5, 'Reputation backed by an actual payout', '1 completed milestone · 10 GNOT earned · win streak 1 · maintainer rating 5 / 5.')
    ready = mark_ready(entry)
    page.wait_for_timeout(2200)
    smooth(page, 180)
    hold_for_scene(page, ready, '06a-leaderboard', 6.0)

    # Scene 6b: Contributor Profile (6 / 6)
    entry = start_scene('Contributor profile', '06b-profile', BASE + ':u/' + CONTRIBUTOR)
    page.locator('md-renderer').get_by_role('link', name=CONTRIBUTOR, exact=True).click()
    page.wait_for_load_state('networkidle')
    assert page.url.endswith(':u/' + CONTRIBUTOR)
    caption(page, 6, 'Every contributor carries a public work history', 'This demo wallet received exactly 10,000,000 ugnot across the approval transaction.')
    ready = mark_ready(entry)
    page.wait_for_timeout(2400)
    smooth(page, 240)
    hold_for_scene(page, ready, '06b-profile', 5.5)

    # Scene 7: Real test and live CLI outputs
    entry = start_scene('Real test and live CLI outputs', '07-tests-cli')
    names = ['TestUnassignedRefund', 'TestUnauthorizedMutations', 'TestDoublePayoutAndClosedState', 'TestUnexpectedPaymentRejected']
    selected = '\n'.join(line for line in realm_log.splitlines() if line.startswith('--- PASS:') and any(name + ' ' in line for name in names))
    final = next(line for line in realm_log.splitlines() if line.startswith('ok '))
    left = '$ gno test -v ./r/taskvault\n\n' + selected + '\n…\n' + final + '\n\n$ npm run test:live --prefix mcp\n# tests 14\n# pass 14\n# fail 0'
    page.set_content(card('<div class="eyebrow">Verified code · live queries</div><h2 style="margin-bottom:5px">Test the rules. Query the proof.</h2><div class="grid"><div class="terminal"><div class="bar">REAL CAPTURED OUTPUT · selected lines</div><pre>' + html.escape(left) + '</pre></div><div class="terminal"><div class="bar">NODE CLI → ACTUAL LIVE ONYX-1 REALM</div><pre>' + html.escape('$ node mcp/cli.mjs stats\n\n' + stats_output) + '</pre></div></div><div class="ok">19 / 19 realm tests passed · 14 / 14 live checks passed · exact integer amounts</div><div class="footer"><span>MCP: search, inspect, render, prepare unsigned calls</span><span>Wallet signing stays with the user</span></div>'))
    ready = mark_ready(entry)
    hold_for_scene(page, ready, '07-tests-cli', 9.5)

    # Scene 8: Closing Card
    entry = start_scene('Closing links', '08-closing')
    page.set_content(card('<div class="eyebrow">TaskVault · live on Onyx testnet</div><h1>Fund the work.<br><span class="accent">Reward the builder.</span></h1><div class="metric">18 GNOT <small>locked for two open milestones</small> &nbsp; 10 GNOT <small>paid</small></div><p class="sub" style="font-size:20px;margin-top:28px;margin-bottom:12px">Explore the live realm</p><div class="url">' + BASE + '</div><p class="sub" style="font-size:20px;margin-top:20px;margin-bottom:5px">Source &amp; submission repository</p><div class="url">' + REPO + '</div><div class="footer"><span>Open-source MIT · github.com/liub1989/taskvault</span><span>Build. Review. Pay. Repeat.</span></div>'))
    ready = mark_ready(entry)
    hold_for_scene(page, ready, '08-closing', 7.0)

    video_path = Path(page.video.path())
    browser_version = browser.version
    elapsed = time.monotonic() - started
    context.close()
    browser.close()

trim_start = detect_initial_trim(video_path)
raw_video_duration = probe_duration(video_path)
trimmed_duration = max(1.0, raw_video_duration - trim_start)
print(f'Raw video: {raw_video_duration:.3f}s, elapsed: {elapsed:.3f}s, trim_start: {trim_start:.3f}s, trimmed: {trimmed_duration:.3f}s', flush=True)

# Time-align each TTS clip to its scene ready timestamp (adjusted for trim_start)
prev_audio_end = 0.0
audio_inputs = []
filter_parts = []
mix_labels = []

for idx, entry in enumerate(scenes):
    slug = entry['clip']
    clip_path = tts_info[slug]['path']
    clip_dur = tts_info[slug]['duration']
    desired_start = max(0.15 if idx == 0 else 0.0, entry['ready_seconds'] - trim_start + 0.15)
    audio_start = max(desired_start, prev_audio_end + 0.25 if idx > 0 else desired_start)
    entry['start_seconds'] = round(max(0.0, entry['start_seconds'] - trim_start), 3)
    entry['ready_seconds'] = round(max(0.0, entry['ready_seconds'] - trim_start), 3)
    entry['audio_start_seconds'] = round(audio_start, 3)
    entry['audio_end_seconds'] = round(audio_start + clip_dur, 3)
    prev_audio_end = audio_start + clip_dur
    delay_ms = int(round(audio_start * 1000))
    audio_inputs.extend(['-i', str(clip_path)])
    filter_parts.append(f'[{idx}:a]aresample=44100,aformat=channel_layouts=stereo,adelay={delay_ms}|{delay_ms}[a{idx}]')
    mix_labels.append(f'[a{idx}]')

# Build clean single time-aligned WAV audio track padded to video length
final_duration = max(trimmed_duration, prev_audio_end + 0.5)
mixed_wav = WORK / 'narration-aligned.wav'
audio_filter = (
    ';'.join(filter_parts)
    + ';'
    + ''.join(mix_labels)
    + f'amix=inputs={len(scenes)}:duration=longest:dropout_transition=0:normalize=0,'
    + f'volume=4dB,apad=whole_dur={final_duration:.3f}[aout]'
)
mix_cmd = [ffmpeg, '-y', *audio_inputs, '-filter_complex', audio_filter, '-map', '[aout]', '-ar', '44100', '-ac', '2', str(mixed_wav)]
mix_res = subprocess.run(mix_cmd, capture_output=True, text=True)
assert mix_res.returncode == 0, f'Audio mix failed:\n{mix_res.stderr}'

# Encode final 1280x720 H.264 + AAC 128k 44100Hz +faststart MP4
output = ROOT / 'demo/taskvault-demo.mp4'
fade_out_start = max(0.0, trimmed_duration - 0.55)
cmd = [
    ffmpeg, '-y',
    '-ss', f'{trim_start:.3f}', '-i', str(video_path),
    '-i', str(mixed_wav),
    '-map', '0:v:0', '-map', '1:a:0',
    '-vf', f'fps=25,format=yuv420p,fade=t=out:st={fade_out_start:.3f}:d=0.5',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '23', '-maxrate', '2000k', '-bufsize', '4000k',
    '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2',
    '-shortest', '-movflags', '+faststart',
    str(output),
]
result = subprocess.run(cmd, capture_output=True, text=True)
(ROOT / 'evidence/demo-encode.txt').write_text(result.stderr)
assert result.returncode == 0, f'MP4 encoding failed; see evidence/demo-encode.txt\n{result.stderr[-1000:]}'

final_mp4_duration = probe_duration(output)
workspace_copy = ROOT.parent.parent / 'taskvault-demo.mp4'
if workspace_copy.parent.exists():
    shutil.copy2(output, workspace_copy)
    print(f'Copied final MP4 to {workspace_copy}', flush=True)

metadata = {
    'captured_at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
    'browser': 'Chromium ' + browser_version,
    'viewport': {'width': 1280, 'height': 720},
    'recorded_seconds': round(final_mp4_duration, 3),
    'initial_trim_seconds': trim_start,
    'narration': {
        'provider': 'MiniMax',
        'model': MINIMAX_MODEL,
        'voice_id': MINIMAX_VOICE_ID,
        'speed': MINIMAX_SPEED,
        'language': 'en',
        'clips': len(CLIPS),
    },
    'scenes': scenes,
    'realm_tests_passed': 19,
    'live_tests_passed': 14,
    'cli_stats': json.loads(stats_output),
    'cli_stats_sha256': hashlib.sha256(stats_output.encode()).hexdigest(),
    'realm_test_log_sha256': hashlib.sha256(realm_log.encode()).hexdigest(),
    'live_test_log_sha256': hashlib.sha256(live_log.encode()).hexdigest(),
    'video_bytes': output.stat().st_size,
    'video_sha256': hashlib.sha256(output.read_bytes()).hexdigest(),
    'editorial_notes': (
        'Title/closing and terminal cards are rendered HTML; terminal output is captured from real commands. '
        'Browser sections navigate the actual HTTPS site at 90% zoom with editorial bottom captions (1/6 to 6/6). '
        'No on-chain values are replaced. English voiceover narration is synthesized with MiniMax speech-02-hd '
        '(English_Insightful_Speaker, 1.08x) and time-aligned to each recorded scene. '
        'Both demo wallets are project-operated; source code is published MIT-licensed at https://github.com/liub1989/taskvault.'
    ),
}
(ROOT / 'evidence/demo-capture.json').write_text(json.dumps(metadata, indent=2) + '\n')
print('PASS: recorded and encoded', output.name, output.stat().st_size, 'bytes,', round(final_mp4_duration, 2), 's', flush=True)
