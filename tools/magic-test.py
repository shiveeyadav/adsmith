# AI magic tab: edit with AI, recolor, virtual model, product video. Server: DATA_DIR=/tmp/asd PORT=3977 DEMO_AI=1 node server.js
from playwright.sync_api import sync_playwright
U='http://localhost:3977'; JPG='/tmp/ast/mug.jpg'; ok=lambda c,m: print(('PASS ' if c else 'FAIL ')+m)
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for name,vp in [('desk',{'width':1400,'height':900}),('phone',{'width':390,'height':844})]:
        pg=br.new_context(viewport=vp).new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.route('https://fonts.googleapis.com/**',lambda r:r.fulfill(status=200,content_type='text/css',body=''))
        import random; u='qm'+str(random.randint(1000,9999))
        pg.goto(U+'/'); pg.evaluate("fetch('/api/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'%s',password:'secret123',email:'%s@x.io'})}).then(r=>r.json()).then(j=>localStorage.setItem('as_tok',j.token))"%(u,u)); pg.wait_for_timeout(700)
        pg.goto(U+'/'); pg.wait_for_selector('[data-tool="magic"]'); ok(pg.locator('[data-tool="magic"]').count()==4,name+' home: 4 new AI magic tools')
        with pg.expect_file_chooser() as fc: pg.click('[data-tool="magic"] >> nth=0')
        fc.value.set_files(JPG); pg.wait_for_url('**/edit/new'); pg.wait_for_selector('#mego'); ok(True,name+' opens on AI magic tab')
        pg.click('.chip[data-q] >> nth=0'); ok(pg.input_value('#mep')!='',name+' quick prompt fills the box')
        pg.click('#mego'); pg.wait_for_timeout(2500); ok('Undo' in pg.text_content('#toast'),name+' edit with AI: '+pg.text_content('#toast'))
        pg.click('#undo'); pg.wait_for_timeout(500)
        if not pg.locator('#mego').is_visible(): pg.click('#rail [data-tab="magic"]')
        pg.wait_for_selector('#mego')
        if pg.locator('.swc[data-c]').count():
            pg.click('.swc[data-c] >> nth=0'); pg.wait_for_timeout(1500); ok(pg.locator('#mres:not([disabled])').count()==1,name+' recolor applied (reset available)')
        else: ok(False,name+' recolor swatches missing (no product after undo)')
        pg.click('#mmod'); pg.wait_for_timeout(2500); ok('Undo' in pg.text_content('#toast'),name+' virtual model')
        if not pg.locator('#mvid').is_visible(): pg.click('#rail [data-tab="magic"]')
        pg.wait_for_selector('#mvid'); pg.select_option('#mar',label='Story 9:16')
        pg.click('#mvid'); pg.wait_for_selector('.vcard video',timeout=20000); ok(True,name+' product video ready with download')
        import glob,os; from PIL import Image; f=max(glob.glob('/tmp/asd/img/*'),key=os.path.getmtime); w,h=Image.open(f).size; ok(abs(w/h-9/16)<0.01,name+f' photo sent to the video AI is 9:16 ({w}x{h})')
        ok(not errs,name+' no errors '+str(errs[:2]))
    br.close()
