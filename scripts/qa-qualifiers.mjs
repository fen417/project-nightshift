// Real production UI. Import synthetic saves in the supported format: game code
// stays untouched. The physically driven threshold path is qa-crown-progression.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { preview } from 'vite'
import { chromium } from 'playwright-core'
const old = JSON.parse(await readFile(new URL('../tests/fixtures/career-0234-pilot.json', import.meta.url), 'utf8')).profile
const server = await preview({configFile:false, logLevel:'error',preview:{host:'127.0.0.1',port:0}})
let browser
try {
  browser = await chromium.launch({headless:true, ...(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {channel:'chrome'}),args:process.env.NS_SOFTWARE_GL === '1' ? ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'] : []})
  for (const phase of ['five', 'ready', 'short-grid']) {
    const north = phase === 'short-grid', area = Number(north)
    const wins = north ? [0,1,3,5,13,19,29,4] : [0,1,2,12,16,...(phase==='ready'?[18]:[])]
    const pilot = {...old,wins,selected:area ? 3 : 0,crowns:north?[{area:0,after:2,best:55}]:[],legacyDistricts:[],records:{},bonuses:[],badges:[],smsRead:[],smsSeen:[],smsRoutes:[],inbox:[]}
    const p = await browser.newPage({viewport:{width:820,height:560}})
    const errors=[]
    p.setDefaultTimeout(120000)
    p.on('pageerror', e=>errors.push(e.message))
    const el = act=>p.locator('[data-act="'+act+'"]').first(), click=act=>el(act).click()
    await p.goto(server.resolvedUrls.local[0])
    assert.equal(await p.evaluate(()=>typeof window.nightTest),'undefined')
    await click('config')
    await p.selectOption('[data-opt=quality]', '0')
    await p.keyboard.press('Escape')
    await click('profiles')
    const [f]=await Promise.all([p.waitForEvent('filechooser'),click('profile.import-1')])
    await f.setFiles({name:'qualifier.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'nightshift.1',profile:pilot}))})
    await click('profile.confirm')
    await p.reload()
    await click('dossier')
    await click('dossier-rival.'+area)
    const expected=phase==='ready'?/Вызов открыт/:north?/Победы 6\/6 · с соперниками 1\/2/:/Победы 5\/6 · с соперниками 2\/2/
    assert.match(await p.locator('.fame-territory').innerText(),expected)
    await click('dossier-back')
    await click('career')
    await p.locator('.hud').waitFor()
    await p.keyboard.press('m')
    await p.locator('#street-map').waitFor()
    await click('sector.'+area)
    await click('event.'+(area?3:0))
    assert.equal(await el('crown.'+area).count(), phase==='ready'?1:0)
    const brief=await p.locator('.atlas-detail').innerText()
    assert.match(brief,phase==='ready'?/Получен личный вызов/i:new RegExp(expected.source,'i'))
    if(phase==='ready'){
      await click('crown.0')
      await p.locator('.hud').waitFor()
      await p.waitForFunction(()=>document.querySelector('#time')?.textContent?.match(/[1-9]/))
    }
    assert.deepEqual(errors,[])
    await p.close()
    console.log('PASS shipping browser: '+phase+'; dossier, district map, duel availability'+(phase==='ready'?', real launch':''))
  }
} finally { await browser?.close(); await server.httpServer.close() }
