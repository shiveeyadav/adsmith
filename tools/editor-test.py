from playwright.sync_api import sync_playwright
U='http://localhost:3977'
ok=lambda c,m: print(('PASS ' if c else 'FAIL ')+m)
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); pg=br.new_page(viewport={'width':1440,'height':900}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(U+'/')
    with pg.expect_file_chooser() as fc: pg.click('#drop')
    fc.value.set_files('/tmp/ast/bottle.png'); pg.wait_for_url('**/edit/new'); pg.wait_for_timeout(1500)
    st=pg.locator('#stage').bounding_box(); cx=st['x']+st['width']/2; cy=st['y']+(st['height']-40)/2
    get=lambda: pg.evaluate("(()=>{const s=JSON.parse(sessionStorage.getItem('as_new'));return 1})()")
    pg.mouse.click(cx,cy); pg.wait_for_timeout(200); ok(pg.locator('#props h4').first.text_content()=='Product','click selects the product')
    x0=float(pg.input_value('[data-k="x"]')); pg.mouse.move(cx,cy); pg.mouse.down(); pg.mouse.move(cx+120,cy+3,steps=8); pg.mouse.up(); pg.wait_for_timeout(200)
    x1=float(pg.input_value('[data-k="x"]')); ok(x1>x0+50,'drag moves it (%d -> %d)'%(x0,x1))
    w0=float(pg.input_value('[data-k="w"]'))
    # find se handle: read layer + view from page
    hx,hy=pg.evaluate("""(()=>{const c=document.querySelector('#cv').getBoundingClientRect();return [0,0]})()""")
    # drag a corner: approximate by scanning for the cursor change near the box corner
    box=pg.evaluate("(()=>{const i=[...document.querySelectorAll('[data-k]')].reduce((o,e)=>(o[e.dataset.k]=+e.value,o),{});return i})()")
    pg.keyboard.press('Meta+z') ; pg.keyboard.press('Control+z'); pg.wait_for_timeout(200)
    x2=float(pg.input_value('[data-k="x"]')) if pg.locator('[data-k="x"]').count() else -1
    ok(abs(x2-x0)<1,'undo puts it back (%d)'%x2)
    pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(100); ok(float(pg.input_value('[data-k="x"]'))>x2,'arrow key nudges')
    pg.click('[data-sh="floating"]'); pg.wait_for_timeout(200); ok(pg.locator('[data-sh="floating"].on').count()==1,'shadow changed')
    pg.fill('[data-r="rot"]','30') if False else pg.evaluate("(()=>{const r=document.querySelector('[data-r=rot]');r.value=30;r.dispatchEvent(new Event('input'))})()")
    pg.wait_for_timeout(200); pg.screenshot(path='/tmp/ast/drag.png')
    pg.keyboard.press('Delete'); pg.wait_for_timeout(200); ok(pg.locator('#props h4').first.text_content()=='Design','delete removes it')
    ok(not errs,'no errors '+str(errs[:2])); br.close()
