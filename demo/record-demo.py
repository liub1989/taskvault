#!/usr/bin/env python3
"""Record genuine live Chromium navigation and terminal cards from captured outputs.
Requires: python3 -m pip install --user playwright pillow imageio-ffmpeg
          python3 -m playwright install chromium
Run from the repository root. Raw video stays in ignored demo/.work/.
"""
from pathlib import Path
import hashlib, html, json, re, subprocess, time
from playwright.sync_api import sync_playwright
import imageio_ffmpeg

ROOT = Path(__file__).resolve().parent.parent
WORK = ROOT / 'demo/.work'
WORK.mkdir(parents=True, exist_ok=True)
BASE = 'https://onyx.testnets.gno.land/r/g17c2963j3y2w0rg77wslrakf4updw6qr2paerff/taskvault'
REPO = 'https://github.com/liub1989/taskvault'
CONTRIBUTOR = 'g1wg0w2feqxas0uam0x7pdf2u2y9yvweh430j8xu'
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

def start_scene(name, url=None):
    stamp = time.monotonic()
    scenes.append({'scene': name, 'start_seconds': round(stamp-started, 3), 'live_url': url})
    print('RECORDING:', name, flush=True)
    return stamp

def hold(page, since, duration):
    page.wait_for_timeout(max(0, duration-(time.monotonic()-since))*1000)

def caption(page, number, title, detail):
    page.evaluate('''({number,title,detail})=>{
      document.documentElement.style.zoom='0.9';
      let el=document.getElementById('taskvault-demo-caption');
      if(!el){el=document.createElement('div');el.id='taskvault-demo-caption';document.body.appendChild(el)}
      el.style.cssText='position:fixed;bottom:0;left:0;right:0;z-index:2147483647;background:#092e29;color:#eff6ee;padding:15px 32px;box-shadow:0 -2px 20px #0002;font-family:Arial,sans-serif;zoom:1.111111;pointer-events:none';
      el.replaceChildren();
      let label=document.createElement('span');label.textContent=number+' / 7';label.style.cssText='float:left;margin:5px 24px 0 0;color:#bcec9b;font-size:17px;font-weight:bold';
      let h=document.createElement('div');h.textContent=title;h.style.cssText='font-size:22px;font-weight:700;line-height:1.25';
      let p=document.createElement('div');p.textContent=detail;p.style.cssText='font-size:14px;line-height:1.5;color:#c5dacd;margin-top:4px';
      el.append(label,h,p);
    }''', {'number':number, 'title':title, 'detail':detail})

def smooth(page, y, duration=1500):
    page.evaluate('''({y,duration})=>new Promise(resolve=>{
      const initial=scrollY, target=Math.min(y,document.documentElement.scrollHeight-innerHeight), start=performance.now();
      const step=t=>{const v=Math.min((t-start)/duration,1),e=v<0.5?4*v*v*v:1-Math.pow(-2*v+2,3)/2;scrollTo(0,initial+(target-initial)*e);if(v<1)requestAnimationFrame(step);else resolve()};requestAnimationFrame(step)
    })''', {'y':y, 'duration':duration})

def goto(page, url):
    result = page.goto(url, wait_until='networkidle')
    assert result.status == 200
    page.evaluate('document.fonts.ready')

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, args=['--no-sandbox'])
    context = browser.new_context(viewport={'width':1280,'height':720}, device_scale_factor=1,
        record_video_dir=str(WORK), record_video_size={'width':1280,'height':720}, bypass_csp=True)
    page = context.new_page()
    started = time.monotonic()
    begin = start_scene('Title')
    page.set_content(card('''<div class="eyebrow">Onyx testnet · Gnome Tavern Hackathon</div>
        <h1>TaskVault<span class="accent">.</span></h1>
        <h2>On-Chain Open-Source Bounty<br>Escrow &amp; Reputation on Onyx Testnet</h2>
        <p class="sub">Fund an outcome. Review the work.<br>Pay the builder. Keep the proof.</p>
        <span class="pill">LIVE · onyx-1</span><span class="pill">10 GNOT paid</span><span class="pill">18 GNOT in escrow</span>
        <div class="footer"><span>Real chain transactions · two project-operated testnet wallets</span><span>TaskVault / 2026</span></div>'''))
    page.screenshot(path=str(ROOT/'demo/poster.png'))
    hold(page, begin, 6)

    begin = start_scene('Live dashboard', BASE)
    goto(page, BASE)
    assert '18.000000 GNOT' in page.locator('md-renderer').inner_text()
    caption(page, 1, '18 GNOT locked. 10 GNOT already paid.', 'LIVE onyx-1 · Native escrow and funded milestones, read directly from the realm.')
    page.wait_for_timeout(3000)
    smooth(page, 310)
    page.wait_for_timeout(2500)
    smooth(page, 510)
    page.screenshot(path=str(ROOT/'demo/live-dashboard.png'))
    hold(page, begin, 12)

    begin = start_scene('Paid lifecycle', BASE+':bounty/1')
    page.locator('md-renderer').get_by_role('link',name='paid',exact=True).click()
    page.wait_for_load_state('networkidle')
    page.locator('md-renderer a[href$=":bounty/1"]').click()
    page.wait_for_load_state('networkidle')
    assert page.url.endswith(':bounty/1')
    assert 'PAID' in page.locator('md-renderer').inner_text()
    caption(page, 2, 'Bounty #1 · reviewed, approved, paid 10 GNOT', '8 GNOT + 2 GNOT top-up → application → assignment → PR → revision → resubmission → payout.')
    page.wait_for_timeout(2500)
    smooth(page, 330)
    page.wait_for_timeout(2500)
    smooth(page, 650)
    page.wait_for_timeout(2500)
    smooth(page, 875)
    hold(page, begin, 15)

    begin = start_scene('Open funded bounty', BASE+':bounty/2')
    goto(page, BASE)
    page.locator('md-renderer a[href$=":bounty/2"]').click()
    page.wait_for_load_state('networkidle')
    assert '12.000000 GNOT' in page.locator('md-renderer').inner_text()
    caption(page, 3, 'Bounty #2 · 12 GNOT open for the next contributor', 'Webhook & Telegram alerting · mcp, nodejs, alerts · specification in the submission roadmap.')
    page.wait_for_timeout(2500)
    smooth(page, 360)
    page.wait_for_timeout(2200)
    smooth(page, 610)
    hold(page, begin, 10)

    begin = start_scene('Live txlink form', BASE+'$help&func=ApplyOrSubmit&id=2')
    page.locator('md-renderer').get_by_role('link',name='Apply / submit PR',exact=True).click()
    page.wait_for_load_state('networkidle')
    assert 'func=ApplyOrSubmit' in page.url
    caption(page, 3, 'The live txlink opens the chain’s call form', 'ApplyOrSubmit · bounty ID 2 prefilled · transactions require the contributor’s wallet signature.')
    hold(page, begin, 5)

    begin = start_scene('Leaderboard', BASE+':leaderboard')
    goto(page, BASE+':leaderboard')
    assert '10.000000 GNOT' in page.locator('md-renderer').inner_text()
    caption(page, 4, 'Reputation backed by an actual payout', '1 completed milestone · 10 GNOT earned · win streak 1 · maintainer rating 5 / 5.')
    page.wait_for_timeout(2500)
    smooth(page, 180)
    hold(page, begin, 7)

    begin = start_scene('Contributor profile', BASE+':u/'+CONTRIBUTOR)
    page.locator('md-renderer').get_by_role('link',name=CONTRIBUTOR,exact=True).click()
    page.wait_for_load_state('networkidle')
    assert page.url.endswith(':u/'+CONTRIBUTOR)
    caption(page, 5, 'Every contributor carries a public work history', 'This demo wallet received exactly 10,000,000 ugnot across the approval transaction.')
    page.wait_for_timeout(3000)
    smooth(page, 240)
    hold(page, begin, 8)

    begin = start_scene('Real test and live CLI outputs')
    names=['TestUnassignedRefund','TestUnauthorizedMutations','TestDoublePayoutAndClosedState','TestUnexpectedPaymentRejected']
    selected='\n'.join(line for line in realm_log.splitlines() if line.startswith('--- PASS:') and any(name+' ' in line for name in names))
    final=next(line for line in realm_log.splitlines() if line.startswith('ok '))
    left='$ gno test -v ./r/taskvault\n\n'+selected+'\n…\n'+final+'\n\n$ npm run test:live --prefix mcp\n# tests 14\n# pass 14\n# fail 0'
    page.set_content(card('<div class="eyebrow">Verified code · live queries</div><h2 style="margin-bottom:5px">Test the rules. Query the proof.</h2><div class="grid"><div class="terminal"><div class="bar">REAL CAPTURED OUTPUT · selected lines</div><pre>'+html.escape(left)+'</pre></div><div class="terminal"><div class="bar">NODE CLI → ACTUAL LIVE ONYX-1 REALM</div><pre>'+html.escape('$ node mcp/cli.mjs stats\n\n'+stats_output)+'</pre></div></div><div class="ok">19 / 19 realm tests passed · 14 / 14 live checks passed · exact integer amounts</div><div class="footer"><span>MCP: search, inspect, render, prepare unsigned calls</span><span>Wallet signing stays with the user</span></div>'))
    hold(page, begin, 12)

    begin = start_scene('Closing links')
    page.set_content(card('<div class="eyebrow">TaskVault · live on Onyx testnet</div><h1>Fund the work.<br><span class="accent">Reward the builder.</span></h1><div class="metric">18 GNOT <small>locked for two open milestones</small> &nbsp; 10 GNOT <small>paid</small></div><p class="sub" style="font-size:20px;margin-top:28px;margin-bottom:12px">Explore the live realm</p><div class="url">'+BASE+'</div><p class="sub" style="font-size:20px;margin-top:20px;margin-bottom:5px">Source &amp; submission repository</p><div class="url">'+REPO+'</div><div class="footer"><span>Public GitHub / PR publication pending · see submission report</span><span>Build. Review. Pay. Repeat.</span></div>'))
    hold(page, begin, 7)
    video_path = Path(page.video.path())
    browser_version = browser.version
    elapsed = time.monotonic()-started
    context.close()
    browser.close()

ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
output = ROOT/'demo/taskvault-demo.mp4'
cmd = [ffmpeg,'-y','-i',str(video_path),'-vf','fps=25,format=yuv420p,fade=t=in:st=0:d=0.3,fade=t=out:st='+str(max(0,elapsed-0.7))+':d=0.6',
    '-c:v','libx264','-preset','medium','-crf','23','-maxrate','2000k','-bufsize','4000k','-an','-movflags','+faststart',str(output)]
result = subprocess.run(cmd,capture_output=True,text=True)
(ROOT/'evidence/demo-encode.txt').write_text(result.stderr)
assert result.returncode == 0, 'MP4 encoding failed; see public encode log'
metadata={'captured_at':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()),'browser':'Chromium '+browser_version,
    'viewport':{'width':1280,'height':720},'duration_target_seconds':82,'recorded_seconds':round(elapsed,3),
    'scenes':scenes,'realm_tests_passed':19,'live_tests_passed':14,'cli_stats':json.loads(stats_output),
    'cli_stats_sha256':hashlib.sha256(stats_output.encode()).hexdigest(),
    'realm_test_log_sha256':hashlib.sha256(realm_log.encode()).hexdigest(),
    'live_test_log_sha256':hashlib.sha256(live_log.encode()).hexdigest(),
    'video_bytes':output.stat().st_size,'video_sha256':hashlib.sha256(output.read_bytes()).hexdigest(),
    'editorial_notes':'Title/closing and terminal cards are rendered HTML; terminal output is captured from real commands. Browser sections navigate the actual HTTPS site at 90% zoom with editorial bottom captions. No on-chain values are replaced. No narration or soundtrack. Both demo wallets are project-operated; public GitHub publication is pending.'}
(ROOT/'evidence/demo-capture.json').write_text(json.dumps(metadata,indent=2)+'\n')
print('PASS: recorded and encoded',output.name,output.stat().st_size,'bytes',flush=True)
