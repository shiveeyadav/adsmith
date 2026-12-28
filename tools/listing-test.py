# Listing writer with a fake MiniMax. Starts its own servers.
import subprocess, time, os, re, json, http.server, threading, random, urllib.request
from playwright.sync_api import sync_playwright
SEEN = []
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        b = json.loads(self.rfile.read(int(self.headers['Content-Length']))); SEEN.append(b['messages'][0]['content'][:200])
        out = {'title': 'Lavender Soy Candle 200 g, 40 Hour Burn, Vegan, Gift Box', 'bullets': ['LONG BURN: about 40 hours', 'NATURAL: soy wax, cotton wick', 'VEGAN: no animal products', 'MADE IN LEEDS: hand-poured', 'GIFT READY: comes in a box'], 'description': 'Relax with lavender.\n\nHand-poured in Leeds.', 'tags': ['soy candle', 'lavender candle', 'gift for her'], 'caption': 'Your new evening ritual 🕯️'}
        r = json.dumps({'choices': [{'message': {'content': '<think>x</think>' + json.dumps(out)}}]}).encode()
        self.send_response(200); self.send_header('Content-Type', 'application/json'); self.end_headers(); self.wfile.write(r)
threading.Thread(target=http.server.HTTPServer(('127.0.0.1', 4471), H).serve_forever, daemon=True).start()
P = 4472; B = f'http://127.0.0.1:{P}'; R = []
srv = subprocess.Popen(['node', 'server.js'], env={**os.environ, 'PORT': str(P), 'DATA_DIR': '/tmp/as-lst', 'DEMO_AI': '1', 'MINIMAX_API_KEY': 'x', 'MINIMAX_BASE_URL': 'http://127.0.0.1:4471'}, stdout=subprocess.DEVNULL); time.sleep(1)
def ok(c, m): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + m, flush=True)
def api(p, b=None, t=''):
    r = urllib.request.Request(B + '/api/' + p, data=json.dumps(b).encode() if b is not None else None, headers={'Content-Type': 'application/json', 'Authorization': 'Bearer ' + t})
    try: return json.loads(urllib.request.urlopen(r).read())
    except urllib.error.HTTPError as e: return {'_s': e.code, **json.loads(e.read())}
ok(api('listing', {'product': 'x'}).get('_s') == 401, 'needs an account')
u = 'lw' + str(random.randint(1, 10**8)); T = api('register', {'name': u, 'password': 'goodpass123', 'email': u + '@t.dev'})['token']
ok(api('listing', {'product': ''}, T).get('_s') == 400, 'needs a product')
j = api('listing', {'product': 'Soy candle', 'details': 'lavender, 40 h', 'shop': 'etsy'}, T); ok(j.get('listing', {}).get('title') and len(j['listing']['bullets']) == 5, 'listing written'); ok('Etsy' in SEEN[-1], 'written for the marketplace picked')
ok(j['me']['credits'] == j['me']['monthly'] - 1, 'used 1 credit')
ok(len(api('listings', t=T)['listings']) == 1, 'saved to my listings')
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for tag, vp in [('desk', {'width': 1300, 'height': 900}), ('phone', {'width': 390, 'height': 844})]:
        ctx = br.new_context(viewport=vp); ctx.add_init_script(f"localStorage.setItem('as_tok','{T}')"); pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        ctx.route(re.compile(r'fonts\.|shipvolta'), lambda r: r.abort())
        pg.goto(B + '/listing'); pg.wait_for_selector('#lf'); pg.click('[data-sh=amazon]'); pg.fill('#lp', 'Hand-poured soy candle'); pg.fill('#ld', 'Lavender, 200 g, 40 hours'); pg.click('#lgo')
        pg.wait_for_selector('.lo'); ok('Lavender Soy Candle' in pg.inner_text('.lo') and pg.locator('.lo li').count() == 5, tag + ' listing shown with 5 bullets'); ok('Amazon' in SEEN[-1], tag + ' Amazon style asked')
        pg.screenshot(path=f'/tmp/as-listing-{tag}.png', full_page=True)
        pg.reload(); pg.wait_for_selector('.lo'); ok(True, tag + ' last listing still there after reload')
        ok(not errs, tag + ' no page errors ' + str(errs[:2])); ctx.close()
    br.close()
srv.kill(); print(f'\n{sum(R)} passed, {len(R) - sum(R)} failed')
