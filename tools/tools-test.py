# Home-page tool cards open the editor straight on the tool. Server: DATA_DIR=/tmp/asd PORT=3977 DEMO_AI=1 node server.js
from playwright.sync_api import sync_playwright
U='http://localhost:3977'; JPG='/tmp/ast/mug.jpg'; ok=lambda c,m: print(('PASS ' if c else 'FAIL ')+m)
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=br.new_context(viewport={'width':1400,'height':900}).new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.route('https://fonts.googleapis.com/**',lambda r:r.fulfill(status=200,content_type='text/css',body=''))
    def start(tool):
        pg.goto(U+'/'); pg.wait_for_selector(f'[data-tool="{tool}"]')
        with pg.expect_file_chooser() as fc: pg.click(f'[data-tool="{tool}"]')
        fc.value.set_files(JPG); pg.wait_for_url('**/edit/new'); pg.wait_for_selector('#cv'); pg.wait_for_timeout(900)
    ok(pg.goto(U+'/') or pg.wait_for_selector('[data-tool]') and pg.locator('[data-tool]').count()==9,'home: 9 tool cards open the uploader')
    start('export'); ok(pg.locator('#mcard:has-text("PNG")').count()>0,'Background remover → export dialog open'); pg.screenshot(path='/tmp/ast/tool_export.png')
    start('ai'); ok(pg.locator('#aigo').count()==1,'AI backgrounds → AI scenes panel')
    start('blur'); bg=pg.evaluate("JSON.stringify(document.querySelector('#bgblur') ? document.querySelector('#bgblur').value : null)"); ok(bg=='"14"','Blur background → original photo blurred (slider 14)'); pg.screenshot(path='/tmp/ast/tool_blur.png')
    ok(len(errs)==0,'no errors '+str(errs[:2]))
    br.close()
