import os,sys,json
os.makedirs("screenshots",exist_ok=True)
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',chromium_sandbox=True,args=['--enable-unsafe-swiftshader'])
 page=b.new_page(viewport={'width':1280,'height':840},accept_downloads=True);errors=[]
 page.on('pageerror',lambda e:(print(str(e),flush=True),errors.append(str(e))))
 page.on('console',lambda m:print(m.text[:200]) if m.type=='error' else None)
 page.set_default_timeout(13000);page.goto('http://127.0.0.1:18937/')
 page.locator('#loading').wait_for(state='hidden');page.wait_for_timeout(1300)
 print(page.locator('#detail').inner_text(),flush=True);page.screenshot(path='screenshots/main.png')
 page.click('#create');page.fill('#number','A10');page.fill('#name','Minha viagem');page.fill('#gap','3')
 for x,y in [(655,233),(814,391),(992,528)]:
  page.mouse.click(x,y);page.wait_for_function('document.querySelector("#summary").textContent!=="Calculando…"');print(page.inner_text('#summary'),page.inner_text('#tip'),flush=True)
 page.screenshot(path='screenshots/editor.png');page.click('#undo');page.keyboard.press('Control+y');page.click('#finish');print(page.inner_text('#detail'),flush=True)
 with page.expect_download() as download:page.click('#save')
 file=download.value.path();assert json.load(open(file))['lines'][0]['num']=='A10'
 page.set_input_files('#file',str(file))
 page.wait_for_function('document.querySelectorAll("#list button").length===2')
 page.locator('#list button').last.click()
 page.click('#deleteLine');page.click('#cancelDelete')
 assert page.locator('#list button').count()==2
 page.click('#deleteLine');page.click('#confirmDelete')
 assert page.locator('#list button').count()==1
 assert page.evaluate('JSON.parse(localStorage["pp.lines"]).length===1 && !JSON.parse(localStorage["pp.active"]).some(id=>id.startsWith("custom-"))')
 page.click('[data-filter=all]');page.fill('#query','SC02A');page.locator('#list button').first.click()
 assert page.locator('#deleteLine').count()==0
 page.reload();page.wait_for_selector('#loading',state='hidden');page.click('[data-filter=mine]');page.click('#list button');page.click('#ride');page.click('#go');page.wait_for_timeout(1200);print(page.inner_text('#status'),flush=True);page.screenshot(path='screenshots/ride.png');page.click('#exit');page.click('#ok');page.click('#drive');page.click('#go');page.keyboard.down('ArrowUp');page.wait_for_timeout(1300);page.keyboard.up('ArrowUp');print(page.inner_text('#status'));page.click('#exit');page.click('#ok');page.click('#clock');page.select_option('#mode','gtfs');page.click('#apply');page.click('[data-filter=all]');page.fill('#query','5106');page.locator('#list button').first.click();page.click('#info');page.click('#close');page.click('#iso');page.click('#iso');page.fill('#geo','Betim');page.keyboard.press('Enter');page.wait_for_timeout(400);page.screenshot(path='screenshots/betim.png');print('OK',errors);assert not errors;b.close()
