# DATA_DIR=/tmp/asd PORT=3977 DEMO_AI=1 node server.js   then: python3 tools/ui-test.py
from playwright.sync_api import sync_playwright
import json, time, sys
U='http://localhost:3977'; IMG='/tmp/ast/bottle.png'; JPG='/tmp/ast/mug.jpg'
ok=lambda c,m: print(('PASS ' if c else 'FAIL ')+m)
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for name,vp in [('desk',{'width':1440,'height':900}),('phone',{'width':390,'height':844})]:
        ctx=br.new_context(viewport=vp,accept_downloads=True); pg=ctx.new_page(); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' and 'fonts.g' not in m.text else None)
        pg.route('https://fonts.googleapis.com/**',lambda r:r.fulfill(status=200,content_type='text/css',body='')); 
        pg.goto(U+'/'); pg.wait_for_selector('#drop'); pg.screenshot(path=f'/tmp/ast/{name}_home.png')
        # guest: upload from the home page -> editor with the cut-out product
        with pg.expect_file_chooser() as fc: pg.click('#drop')
        fc.value.set_files(IMG); pg.wait_for_url('**/edit/new',timeout=20000); pg.wait_for_selector('[data-pv]'); pg.wait_for_timeout(1200)
        doc=pg.evaluate("JSON.parse(sessionStorage.getItem('as_new')).doc"); l=doc['layers'][0]
        ok(abs(l['w']/l['h']-240/580)<.03,name+' product trimmed to its shape (ratio %.2f)'%(l['w']/l['h']))
        pg.screenshot(path=f'/tmp/ast/{name}_editor.png')
        pg.click('[data-t="sale"]'); pg.wait_for_timeout(500); ok(pg.evaluate("document.querySelector('#dims').textContent")=='1080×1080',name+' template applied')
        if name=='desk':
            # select the product by clicking the canvas centre-ish, change shadow
            pg.click('#rail [data-tab="layers"]'); pg.click('.layers button >> nth=-1'); pg.wait_for_timeout(200)
        pg.click('#rail [data-tab="text"]'); pg.click('[data-tx="h"]'); pg.wait_for_timeout(300)
        ok(pg.evaluate("document.querySelectorAll('#panel').length")==1,name+' text added')
        pg.click('#undo'); pg.click('#redo'); pg.screenshot(path=f'/tmp/ast/{name}_tpl.png')
        pg.click('#export'); pg.wait_for_selector('#xd')
        with pg.expect_download() as d: pg.click('#xd')
        f=d.value.path(); head=open(f,'rb').read(8); ok(head[:4]==b'\x89PNG' or head[:2]==b'\xff\xd8','%s export file (%s)'%(name,d.value.suggested_filename))
        pg.click('[data-m="amazon"]'); pg.click('[data-m="igpost"]')
        with pg.expect_download() as d: pg.click('#xz')
        ok(open(d.value.path(),'rb').read(2)==b'PK',name+' multi-size ZIP')
        pg.keyboard.press('Escape')
        # sign up from the editor, design gets saved
        pg.goto(U+'/login?new=1'); uu='as'+name+str(int(time.time())%100000); pg.fill('#au',uu); pg.fill('#aem',uu+'@x.io'); pg.fill('#ap','secret123'); pg.click('#af button[type=submit]'); pg.wait_for_url('**/designs')
        with pg.expect_file_chooser() as fc: pg.click('#upl')
        fc.value.set_files(JPG); pg.wait_for_url('**/edit/*',timeout=20000); pg.wait_for_timeout(2500)
        ok('/edit/new' not in pg.url,name+' logged-in design saved: '+pg.url.split('/')[-1])
        pg.click('#rail [data-tab="ai"]'); pg.click('[data-s="marble"]'); pg.wait_for_selector('#aires button',timeout=20000)
        ok(pg.locator('#aires button').count()==4,name+' AI scene: 4 results')
        cr=pg.text_content('.cred') if pg.locator('.cred').count() else ''
        pg.click('#rail [data-tab="bg"]'); pg.click('[data-c="#ffd400"]'); pg.wait_for_timeout(1800)
        pg.goto(U+'/designs'); pg.wait_for_selector('.dcard[href^="/edit/"]'); ok(pg.locator('.dcard[href^="/edit/"]').count()>=1,name+' design listed in My designs')
        # retouch (demo)
        pg.click('.dcard[href^="/edit/"] >> nth=0'); pg.wait_for_selector('#cv'); pg.wait_for_timeout(800)
        pg.click('#rail [data-tab="retouch"]'); pg.click('#rgo'); box=pg.locator('#stage').bounding_box()
        pg.mouse.move(box['x']+box['width']*.45,box['y']+box['height']*.4); pg.mouse.down(); pg.mouse.move(box['x']+box['width']*.55,box['y']+box['height']*.45,steps=5); pg.mouse.up()
        pg.click('#rok'); pg.wait_for_timeout(2500); ok(pg.locator('#ret').count()==0,name+' retouch done')
        pg.wait_for_timeout(300); (pg.locator('#upgo').is_visible() or pg.click('#rail [data-tab="retouch"]')); pg.wait_for_selector('#upgo'); pg.click('#upgo'); pg.wait_for_timeout(4000); t=pg.text_content('#toast'); ok('Enhanced' in t,name+' enhance x2 (AI upscale): '+t)
        # batch: 2 photos -> zip
        pg.goto(U+'/batch'); pg.wait_for_selector('#bdrop')
        with pg.expect_file_chooser() as fc: pg.click('#bdrop')
        fc.value.set_files([IMG,JPG]); pg.click('#brun'); pg.wait_for_function("document.querySelectorAll('.bitem').length==2 && [...document.querySelectorAll('.bitem')].every(e=>/Done|⚠/.test(e.textContent))",timeout=40000)
        with pg.expect_download() as d: pg.click('#bzip')
        ok(open(d.value.path(),'rb').read(2)==b'PK',name+' batch ZIP'); pg.screenshot(path=f'/tmp/ast/{name}_batch.png')
        pg.goto(U+'/plans'); pg.wait_for_selector('.plan'); ok(pg.locator('.plan').count()==3,name+' pricing')
        errs=[e for e in errs if 'ERR_TUNNEL' not in e and 'ERR_NAME_NOT_RESOLVED' not in e]  # outside sites the test machine cannot reach (fonts, the apps menu)
        ok(not errs,name+' no errors '+str(errs[:3]))
    br.close()
